const assert = require('node:assert');
const path = require('path');
const IcsParser = require('../../../Core/ICalendar/IcsParser');
const IcsWriter = require('../../../Core/ICalendar/IcsWriter');
const CalendarEvent = require('../../../Core/ICalendar/CalendarEvent');
const PlanningError = require('../../../Core/Planning/PlanningError');
const { withFiles } = require('../../helpers');

// Un calendrier qui contient les lignes données, avec des CRLF.
function calendar(...lines) {
	return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Test//FR', ...lines, 'END:VCALENDAR', ''].join('\r\n');
}

// Un VEVENT complet : propriétés par défaut, remplacées ou complétées par celles données.
function vevent(properties = {}) {
	const all = { UID: 'a@test', DTSTART: '20260511T063000', DTEND: '20260511T073000', SUMMARY: 'M. Alberti', ...properties };
	return ['BEGIN:VEVENT', ...Object.entries(all).filter(([, value]) => value !== null).map(([key, value]) => `${key}:${value}`), 'END:VEVENT'];
}

// Heure locale lue dans les champs UTC : "2026-05-11 06:30".
function local(date) {
	return date.toISOString().slice(0, 16).replace('T', ' ');
}

function only(text) {
	const { events, warnings } = IcsParser.parse(text);
	assert.deepStrictEqual(warnings, []);
	assert.strictEqual(events.length, 1);
	return events[0];
}

function refusal(text) {
	try {
		IcsParser.parse(text, 'agenda.ics');
	} catch (error) {
		assert.ok(error instanceof PlanningError);
		return error;
	}
	assert.fail('le fichier aurait dû être refusé');
}

module.exports = {
	'relit ce qu\'écrit IcsWriter': () => {
		const written = new CalendarEvent({
			uid: '2026-S1_19_Int_Gross-0-13@dernier-souffle',
			start: new Date('2025-12-29T06:30:00Z'),
			end: new Date('2025-12-29T07:30:00Z'),
			summary: 'M. Alberti',
			location: '55 bis, rue Pinel; 99117 Tiloint',
			count: 19,
		});
		const read = only(IcsWriter.write([written]));
		assert.deepStrictEqual({ ...read }, { ...written, until: null });
	},

	'accepte les propriétés dans n\'importe quel ordre et ignore les inconnues': () => {
		const read = only(calendar(
			'BEGIN:VEVENT', 'SUMMARY:Soins', 'X-GOOGLE-CONFERENCE:https://exemple', 'DTEND:20260511T073000',
			'DESCRIPTION:Apporter les pansements', 'SEQUENCE:2', 'DTSTART:20260511T063000', 'UID:b@test', 'END:VEVENT'
		));
		assert.strictEqual(read.summary, 'Soins');
		assert.strictEqual(local(read.start), '2026-05-11 06:30');
	},

	'ignore les propriétés des sous-composants (VALARM, VTIMEZONE)': () => {
		const { events } = IcsParser.parse(calendar(
			'BEGIN:VTIMEZONE', 'TZID:Europe/Paris', 'BEGIN:STANDARD', 'DTSTART:19701025T030000', 'END:STANDARD', 'END:VTIMEZONE',
			'BEGIN:VEVENT', 'UID:d@test', 'DTSTART:20260511T063000', 'DTEND:20260511T073000', 'SUMMARY:Soins',
			'BEGIN:VALARM', 'TRIGGER:-PT15M', 'SUMMARY:Rappel', 'DTSTART:20260511T061500', 'END:VALARM',
			'END:VEVENT'
		));
		assert.strictEqual(events.length, 1);
		assert.strictEqual(events[0].summary, 'Soins');
		assert.strictEqual(local(events[0].start), '2026-05-11 06:30');
	},

	'déplie les lignes repliées et accepte les fins de ligne LF': () => {
		const text = calendar(...vevent({ SUMMARY: 'Soins infirmiers chez M. Alb\r\n erti', LOCATION: '3 rue\r\n\t Haute' })).replace(/\r\n(?![ \t])/g, '\n');
		const read = only(text);
		assert.strictEqual(read.summary, 'Soins infirmiers chez M. Alberti');
		assert.strictEqual(read.location, '3 rue Haute'); // repli par tabulation
	},

	'convertit les heures en Z en heure de Paris, été comme hiver': () => {
		const summer = only(calendar(...vevent({ DTSTART: '20260511T043000Z', DTEND: '20260511T053000Z' })));
		assert.strictEqual(local(summer.start), '2026-05-11 06:30'); // UTC+2
		const winter = only(calendar(...vevent({ DTSTART: '20260112T053000Z', DTEND: '20260112T063000Z' })));
		assert.strictEqual(local(winter.start), '2026-01-12 06:30'); // UTC+1
	},

	'lit les paramètres TZID et VALUE=DATE': () => {
		const withZone = only(calendar('BEGIN:VEVENT', 'UID:c@test', 'SUMMARY:Soins',
			'DTSTART;TZID=Europe/Paris:20260511T063000', 'DTEND;TZID="Europe/Paris":20260511T073000', 'END:VEVENT'));
		assert.strictEqual(local(withZone.start), '2026-05-11 06:30');

		const allDay = only(calendar(...vevent({ DTSTART: null, DTEND: null }).slice(0, -1), 'DTSTART;VALUE=DATE:20260511', 'DTEND;VALUE=DATE:20260512', 'END:VEVENT'));
		assert.strictEqual(local(allDay.start), '2026-05-11 00:00');
		assert.strictEqual(local(allDay.end), '2026-05-12 00:00');
	},

	'enlève les échappements du texte': () => {
		const read = only(calendar(...vevent({ SUMMARY: 'Soins\\; pansement\\, \\\\ bilan\\nsuite\\Nfin', LOCATION: '3 rue Haute\\, Tiloint' })));
		assert.strictEqual(read.summary, 'Soins; pansement, \\ bilan\nsuite\nfin');
		assert.strictEqual(read.location, '3 rue Haute, Tiloint');
	},

	'lit les répétitions chaque semaine : COUNT, UNTIL ou sans fin': () => {
		assert.strictEqual(only(calendar(...vevent({ RRULE: 'FREQ=WEEKLY;COUNT=3' }))).count, 3);
		assert.strictEqual(only(calendar(...vevent({ RRULE: 'FREQ=WEEKLY' }))).count, Infinity);
		assert.strictEqual(only(calendar(...vevent({ RRULE: 'FREQ=WEEKLY;BYDAY=MO;INTERVAL=1;WKST=MO' }))).count, Infinity); // style Google

		const untilTime = only(calendar(...vevent({ RRULE: 'FREQ=WEEKLY;UNTIL=20260525T043000Z' })));
		assert.strictEqual(local(untilTime.until), '2026-05-25 06:30');
		const untilDate = only(calendar(...vevent({ RRULE: 'FREQ=WEEKLY;UNTIL=20260525' })));
		assert.ok(untilDate.occursIn(2026, 22)); // le lundi 25 mai compte
		assert.ok(!untilDate.occursIn(2026, 23));
	},

	'ignore avec un avertissement ce qui ne se répète pas chaque semaine': () => {
		const rules = ['FREQ=DAILY;COUNT=5', 'FREQ=WEEKLY;INTERVAL=2', 'FREQ=WEEKLY;BYDAY=MO,WE', 'FREQ=WEEKLY;BYDAY=TU', 'FREQ=WEEKLY;BYMONTH=5'];
		for (const rule of rules) {
			const { events, warnings } = IcsParser.parse(calendar(...vevent({ RRULE: rule })));
			assert.strictEqual(events.length, 0, rule);
			assert.match(warnings[0], /^événement « M\. Alberti » \(ligne 4\) ignoré : il se répète autrement que chaque semaine/, rule);
		}
	},

	'ignore avec un avertissement un événement sans début ou sans fin': () => {
		const { events, warnings } = IcsParser.parse(calendar(
			...vevent({ DTSTART: null }),
			...vevent({ DTEND: null, SUMMARY: null }),
			...vevent({ DTEND: '20260511T060000' }),
			...vevent({ DTSTART: '20260231T063000' }),
			...vevent({ SUMMARY: 'Gardé' })
		));
		assert.deepStrictEqual(events.map(event => event.summary), ['Gardé']);
		assert.deepStrictEqual(warnings, [
			'événement « M. Alberti » (ligne 4) ignoré : pas de début (DTSTART)',
			'événement sans titre (ligne 9) ignoré : pas de fin (DTEND)',
			'événement « M. Alberti » (ligne 13) ignoré : la fin est avant le début',
			'événement « M. Alberti » (ligne 19) ignoré : début illisible (20260231T063000)',
		]);
	},

	'refuse un fichier dont la structure est invalide': () => {
		assert.match(refusal('BEGIN:VEVENT\r\nEND:VEVENT\r\n').message, /^agenda\.ics : fichier iCalendar invalide\.\n {2}ligne 1 : BEGIN:VEVENT hors d'un calendrier/);
		assert.match(refusal('bonjour').message, /ligne 1 : « bonjour » n'est pas une propriété iCalendar/);
		assert.match(refusal(calendar('BEGIN:VEVENT', 'END:VALARM')).message, /ligne 5 : END:VALARM ne ferme pas BEGIN:VEVENT/);
		assert.match(refusal(calendar('BEGIN:VEVENT').replace('END:VCALENDAR\r\n', '')).message, /BEGIN:VEVENT n'est jamais fermé/);
		assert.match(refusal('').message, /le fichier ne contient aucun calendrier/);
	},

	'lit un fichier sur le disque, avec ou sans BOM': () => {
		withFiles({ 'agenda.ics': `﻿${calendar(...vevent())}` }, folder => {
			const { events } = IcsParser.load(path.join(folder, 'agenda.ics'));
			assert.strictEqual(events[0].summary, 'M. Alberti');
		});
	},

	'refuse un fichier introuvable': () => {
		assert.throws(() => IcsParser.load('absent.ics'), /^PlanningError: absent\.ics : fichier iCalendar illisible\.\n {2}ce fichier n'existe pas/);
	},
};
