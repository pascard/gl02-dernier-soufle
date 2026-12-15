const assert = require('node:assert');
const CalendarEvent = require('../../../Core/ICalendar/CalendarEvent');
const PlaFileContent = require('../../../Core/PlaFormat/PlaFileContent');
const { plaText, row, memoryPlanning } = require('../../helpers');

const ALBERTI_ADDRESS = '55 bis, rue Pinel, 99117 Tiloint';

// Heure locale lue dans les champs UTC : "2026-05-11 06:30".
function local(date) {
	return date.toISOString().slice(0, 16).replace('T', ' ');
}

// Événement de test, avec des heures locales écrites "2026-05-11 06:30".
function event(start, end, fields = {}) {
	return new CalendarEvent({
		uid: 'test@dernier-souffle',
		start: new Date(`${start.replace(' ', 'T')}:00Z`),
		end: new Date(`${end.replace(' ', 'T')}:00Z`),
		summary: 'Soins',
		...fields,
	});
}

module.exports = {
	'transforme une intervention de domicile en événement': () => {
		const alberti = memoryPlanning('S20_Dom_Alberti.pla', `### M. Alberti -- ${ALBERTI_ADDRESS}`, {
			13: row({ 0: 'Infirmière (C. Gross)' }),
			14: row({ 0: 'Infirmière (C. Gross)' }),
		});
		const calendarEvent = CalendarEvent.fromIntervention(alberti, alberti.interventions()[0], 2026);

		assert.strictEqual(local(calendarEvent.start), '2026-05-11 06:30'); // lundi de la semaine 20
		assert.strictEqual(local(calendarEvent.end), '2026-05-11 07:30');
		assert.strictEqual(calendarEvent.summary, 'Infirmière (C. Gross)');
		assert.strictEqual(calendarEvent.location, ALBERTI_ADDRESS);
		assert.strictEqual(calendarEvent.count, 1);
		assert.strictEqual(calendarEvent.uid, '2026-S20_Dom_Alberti-0-13@dernier-souffle');
	},

	'transforme une intervention d\'intervenant, répétée chaque semaine du fichier': () => {
		const gross = memoryPlanning('S1_19_Int_Gross.pla', '### C. Gross -- Infirmière', {
			47: row({ 6: `M. Alberti (${ALBERTI_ADDRESS})` }),
		});
		const calendarEvent = CalendarEvent.fromIntervention(gross, gross.interventions()[0], 2026);

		assert.strictEqual(local(calendarEvent.start), '2026-01-04 23:30'); // dimanche de la semaine 1
		assert.strictEqual(local(calendarEvent.end), '2026-01-05 00:00');   // 24h00
		assert.strictEqual(calendarEvent.summary, 'M. Alberti');
		assert.strictEqual(calendarEvent.location, ALBERTI_ADDRESS);
		assert.strictEqual(calendarEvent.count, 19);
	},

	'sait dans quelles semaines il a lieu': () => {
		const weekly = event('2026-05-13 10:00', '2026-05-13 11:00', { count: 3 }); // mercredi, semaine 20
		assert.deepStrictEqual([19, 20, 21, 22, 23].map(week => weekly.occursIn(2026, week)), [false, true, true, true, false]);
		assert.ok(!weekly.occursIn(2027, 20));
		assert.ok(!weekly.occursIn(2025, 53)); // semaine qui n'existe pas

		const endless = event('2026-05-13 10:00', '2026-05-13 11:00', { count: Infinity });
		assert.ok(endless.occursIn(2027, 10));

		const untilWeek21 = event('2026-05-13 10:00', '2026-05-13 11:00', { count: Infinity, until: new Date('2026-05-20T10:00:00Z') });
		assert.ok(untilWeek21.occursIn(2026, 21));
		assert.ok(!untilWeek21.occursIn(2026, 22));
	},

	'occupe les cases de ses horaires': () => {
		assert.deepStrictEqual(event('2026-05-13 06:30', '2026-05-13 07:30').toSlots(), { day: 2, firstSlot: 13, lastSlot: 14, adjusted: false });
		assert.deepStrictEqual(event('2026-05-17 23:30', '2026-05-18 00:00').toSlots(), { day: 6, firstSlot: 47, lastSlot: 47, adjusted: false });
	},

	'arrondit le début vers le bas et la fin vers le haut': () => {
		assert.deepStrictEqual(event('2026-05-13 06:40', '2026-05-13 07:10').toSlots(), { day: 2, firstSlot: 13, lastSlot: 14, adjusted: true });
		assert.deepStrictEqual(event('2026-05-13 06:50', '2026-05-13 07:05').toSlots(), { day: 2, firstSlot: 13, lastSlot: 14, adjusted: true });
		assert.deepStrictEqual(event('2026-05-13 06:30', '2026-05-13 06:31').toSlots(), { day: 2, firstSlot: 13, lastSlot: 13, adjusted: true });
	},

	's\'arrête à minuit s\'il continue le lendemain': () => {
		assert.deepStrictEqual(event('2026-05-13 23:00', '2026-05-14 01:00').toSlots(), { day: 2, firstSlot: 46, lastSlot: 47, adjusted: true });
	},

	'écrit le texte de la case « titre (lieu) »': () => {
		assert.strictEqual(event('2026-05-13 10:00', '2026-05-13 11:00', { summary: 'M. Alberti', location: ALBERTI_ADDRESS }).toCellText(), `M. Alberti (${ALBERTI_ADDRESS})`);
		assert.strictEqual(event('2026-05-13 10:00', '2026-05-13 11:00', { summary: 'Cabinet' }).toCellText(), 'Cabinet (lieu non précisé)');
		assert.strictEqual(event('2026-05-13 10:00', '2026-05-13 11:00', { summary: '' }).toCellText(), 'sans titre (lieu non précisé)');
	},

	'remplace « ; » et les parenthèses, et enlève les espaces en trop': () => {
		const text = event('2026-05-13 10:00', '2026-05-13 11:00', {
			summary: '  Réunion (équipe);\nbilan ',
			location: 'Salle (2); étage\t1',
		}).toCellText();
		assert.strictEqual(text, 'Réunion [équipe], bilan (Salle [2], étage 1)');
	},

	'donne toujours une case valide pour un planning d\'intervenant': () => {
		const texts = [
			event('2026-05-13 10:00', '2026-05-13 11:00', { summary: '  Réunion (équipe);\nbilan ', location: 'Salle (2)' }).toCellText(),
			event('2026-05-13 10:00', '2026-05-13 11:00', { summary: '' }).toCellText(),
		];
		const text = plaText('### C. Gross -- Infirmière', { 20: row({ 0: texts[0], 1: texts[1] }) });
		assert.doesNotThrow(() => PlaFileContent.parse(text, 'Int'));
	},
};
