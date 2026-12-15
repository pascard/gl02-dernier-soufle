const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const IcsWriter = require('../../../Core/ICalendar/IcsWriter');
const CalendarEvent = require('../../../Core/ICalendar/CalendarEvent');
const PlanningError = require('../../../Core/Planning/PlanningError');
const { row, memoryPlanning, withFiles } = require('../../helpers');

const NOW = new Date('2026-12-15T12:00:00Z');

function event(fields = {}) {
	return new CalendarEvent({
		uid: '2026-S20_Dom_Alberti-0-13@dernier-souffle',
		start: new Date('2026-05-11T06:30:00Z'),
		end: new Date('2026-05-11T07:30:00Z'),
		summary: 'Infirmière (C. Gross)',
		location: '55 bis, rue Pinel, 99117 Tiloint',
		...fields,
	});
}

// Les lignes d'un fichier .ics, sans les CRLF.
function lines(text) {
	return text.split('\r\n');
}

module.exports = {
	'écrit un événement dans l\'ordre du sujet': () => {
		assert.strictEqual(IcsWriter.write([event()], NOW), [
			'BEGIN:VCALENDAR',
			'VERSION:2.0',
			'PRODID:-//Dernier Souffle//Plannings Adom//FR',
			'BEGIN:VEVENT',
			'UID:2026-S20_Dom_Alberti-0-13@dernier-souffle',
			'DTSTAMP:20261215T120000Z',
			'DTSTART:20260511T063000',
			'DTEND:20260511T073000',
			'SUMMARY:Infirmière (C. Gross)',
			'LOCATION:55 bis\\, rue Pinel\\, 99117 Tiloint',
			'END:VEVENT',
			'END:VCALENDAR',
			'',
		].join('\r\n'));
	},

	'répète l\'événement chaque semaine avec RRULE': () => {
		const text = IcsWriter.write([event({ count: 19 })], NOW);
		assert.ok(lines(text).includes('RRULE:FREQ=WEEKLY;COUNT=19'));
		assert.ok(!IcsWriter.write([event()], NOW).includes('RRULE'));
	},

	'n\'écrit pas LOCATION sans lieu': () => {
		assert.ok(!IcsWriter.write([event({ location: '' })], NOW).includes('LOCATION'));
	},

	'échappe \\ ; , et les retours à la ligne': () => {
		const text = IcsWriter.write([event({ summary: 'Soins; pansement, \\ bilan\nsuite\r\nfin\u0007' })], NOW);
		assert.ok(lines(text).includes('SUMMARY:Soins\\; pansement\\, \\\\ bilan\\nsuite\\nfin'));
	},

	'écrit tous les événements d\'un planning': () => {
		const gross = memoryPlanning('S1_19_Int_Gross.pla', '### C. Gross -- Infirmière', {
			13: row({ 0: 'M. Alberti (55 bis, rue Pinel, 99117 Tiloint)' }),
			14: row({ 0: 'M. Alberti (55 bis, rue Pinel, 99117 Tiloint)', 3: 'B. Durand (3 rue Haute, 99117 Tiloint)' }),
		});
		const events = gross.interventions().map(intervention => CalendarEvent.fromIntervention(gross, intervention, 2026));
		const text = IcsWriter.write(events, NOW);

		assert.strictEqual(lines(text).filter(line => line === 'BEGIN:VEVENT').length, 2);
		assert.strictEqual(lines(text).filter(line => line === 'RRULE:FREQ=WEEKLY;COUNT=19').length, 2);
		assert.ok(lines(text).includes('DTSTART:20251229T063000')); // lundi de la semaine 1 de 2026
		assert.ok(lines(text).includes('DTSTART:20260101T070000')); // jeudi
	},

	'écrit vite un planning plein (336 événements)': () => {
		const events = Array.from({ length: 336 }, (_, i) => event({ uid: `e${i}@dernier-souffle`, count: 2 }));
		const started = Date.now();
		IcsWriter.write(events, NOW);
		assert.ok(Date.now() - started < 1000, 'plus d\'une seconde');
	},

	'refuse d\'écrire un fichier sans événement': () => {
		assert.throws(() => IcsWriter.write([], NOW), /Aucun événement à écrire/);
	},

	'refuse ce que la grammaire du sujet ne permet pas': () => {
		assert.throws(() => IcsWriter.write([event({ count: Infinity })], NOW), /ne respecte pas la grammaire du sujet/);
	},

	'enregistre le fichier': () => {
		withFiles({}, folder => {
			const file = path.join(folder, 'S20_Dom_Alberti.ics');
			IcsWriter.save(file, [event()], NOW);
			assert.strictEqual(fs.readFileSync(file, 'utf8'), IcsWriter.write([event()], NOW));
		});
	},

	'refuse d\'écrire dans un dossier absent, sans rien créer': () => {
		withFiles({}, folder => {
			const file = path.join(folder, 'absent', 'S20_Dom_Alberti.ics');
			assert.throws(() => IcsWriter.save(file, [event()], NOW), error => {
				assert.ok(error instanceof PlanningError);
				assert.match(error.message, /impossible d'écrire le fichier iCalendar\.\n {2}écriture refusée \(ENOENT\)/);
				return true;
			});
			assert.ok(!fs.existsSync(path.join(folder, 'absent')));
		});
	},
};
