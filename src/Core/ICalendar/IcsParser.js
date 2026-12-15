const fs = require('fs');
const CalendarEvent = require('./CalendarEvent');
const PlanningError = require('../Planning/PlanningError');

const DAY = 24 * 60 * 60 * 1000;
const DAY_CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const RULE_KEYS = ['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'WKST'];

// Heure de Paris d'un instant UTC, pour les heures suivies de Z.
const PARIS = new Intl.DateTimeFormat('en-US', {
	timeZone: 'Europe/Paris', hourCycle: 'h23',
	year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

// Lit un fichier iCalendar venu d'un agenda (SPEC_7). Comme le demande le sujet (5.8.3),
// les propriétés peuvent être dans n'importe quel ordre et celles qu'on ne connaît pas sont ignorées.
// On accepte aussi ce que produisent les vrais agendas : lignes repliées, fins de ligne LF,
// paramètres (TZID, VALUE=DATE), sous-composants (VALARM, VTIMEZONE).
//
// Limites : TZID est ignoré (l'heure est prise comme heure de Paris), et EXDATE n'est pas lu.
class IcsParser {
	// Lève une PlanningError si le fichier est absent ou illisible.
	static load(path) {
		let text;
		try {
			text = fs.readFileSync(path, 'utf8');
		} catch (error) {
			const reason = error.code === 'ENOENT' ? 'ce fichier n\'existe pas' : `lecture impossible (${error.code})`;
			throw new PlanningError(path, 'fichier iCalendar illisible', [
				{ reason, expected: 'le chemin d\'un fichier .ics existant et lisible' },
			]);
		}
		return IcsParser.parse(text, path);
	}

	// Renvoie { events, warnings } : les CalendarEvent lus, et un avertissement par événement ignoré.
	// Lève une PlanningError si la structure du fichier (BEGIN / END) n'est pas valide.
	static parse(text, file = 'fichier') {
		const invalid = (line, reason, expected) => new PlanningError(file, 'fichier iCalendar invalide', [{ line, reason, expected }]);
		const events = [];
		const warnings = [];
		const components = []; // composants ouverts, du plus large au plus proche
		let current = null;     // événement en cours de lecture : { line, properties }
		let calendars = 0;

		for (const { line, content } of unfold(text)) {
			const property = readProperty(content);
			if (!property) {
				throw invalid(line, `« ${content} » n'est pas une propriété iCalendar`, 'NOM:valeur, par exemple SUMMARY:Soins');
			}
			const { name, value } = property;
			const inside = components[components.length - 1];

			if (name === 'BEGIN') {
				const component = value.toUpperCase();
				if (!inside && component !== 'VCALENDAR') {
					throw invalid(line, `BEGIN:${component} hors d'un calendrier`, 'BEGIN:VCALENDAR au début du fichier');
				}
				components.push(component);
				calendars += component === 'VCALENDAR' ? 1 : 0;
				if (component === 'VEVENT' && inside === 'VCALENDAR') {
					current = { line, properties: {} };
				}
			} else if (name === 'END') {
				if (inside !== value.toUpperCase()) {
					throw invalid(line, `END:${value} ne ferme pas ${inside ? `BEGIN:${inside}` : 'un composant ouvert'}`, inside ? `END:${inside}` : 'un BEGIN avant ce END');
				}
				components.pop();
				if (inside === 'VEVENT' && current) {
					const result = readEvent(current);
					if (result.event) {
						events.push(result.event);
					} else {
						warnings.push(result.warning);
					}
					current = null;
				}
			} else if (!inside) {
				throw invalid(line, `${name} hors d'un calendrier`, 'les propriétés entre BEGIN:VCALENDAR et END:VCALENDAR');
			} else if (inside === 'VEVENT' && current) {
				current.properties[name] = value;
			}
		}

		if (components.length > 0) {
			throw invalid(undefined, `BEGIN:${components[components.length - 1]} n'est jamais fermé`, `END:${components[components.length - 1]} avant la fin du fichier`);
		}
		if (calendars === 0) {
			throw invalid(undefined, 'le fichier ne contient aucun calendrier', 'BEGIN:VCALENDAR ... END:VCALENDAR');
		}
		return { events, warnings };
	}
}

// Lignes logiques du fichier : une ligne qui commence par une espace ou une tabulation
// continue la précédente (RFC 5545, 3.1). line garde le numéro de la première ligne.
function unfold(text) {
	const lines = [];
	text.replace(/^﻿/, '').split(/\r\n|\r|\n/).forEach((content, index) => {
		if (/^[ \t]/.test(content) && lines.length > 0) {
			lines[lines.length - 1].content += content.slice(1);
		} else if (content !== '') {
			lines.push({ line: index + 1, content });
		}
	});
	return lines;
}

// "DTSTART;TZID=Europe/Paris:20260511T063000" donne { name: 'DTSTART', value: '20260511T063000' }.
// Les paramètres sont ignorés. Un ":" entre guillemets fait partie d'un paramètre.
function readProperty(content) {
	let inQuotes = false;
	for (let i = 0; i < content.length; i++) {
		if (content[i] === '"') {
			inQuotes = !inQuotes;
		} else if (content[i] === ':' && !inQuotes) {
			const name = content.slice(0, i).split(';')[0].toUpperCase();
			return /^[A-Z0-9-]+$/.test(name) ? { name, value: content.slice(i + 1) } : null;
		}
	}
	return null;
}

// Transforme les propriétés lues en CalendarEvent, ou explique pourquoi l'événement est ignoré.
function readEvent({ line, properties }) {
	const summary = unescape(properties.SUMMARY ?? '');
	const ignored = reason => ({ warning: `événement ${summary ? `« ${summary} »` : 'sans titre'} (ligne ${line}) ignoré : ${reason}` });

	const start = readDate(properties.DTSTART);
	const end = readDate(properties.DTEND);
	if (!start) {
		return ignored(properties.DTSTART ? `début illisible (${properties.DTSTART})` : 'pas de début (DTSTART)');
	}
	if (!end) {
		return ignored(properties.DTEND ? `fin illisible (${properties.DTEND})` : 'pas de fin (DTEND)');
	}
	if (end <= start) {
		return ignored('la fin est avant le début');
	}

	let repeat = { count: 1, until: null };
	if (properties.RRULE) {
		repeat = readRule(properties.RRULE, start);
		if (repeat.problem) {
			return ignored(repeat.problem);
		}
	}

	return {
		event: new CalendarEvent({
			uid: properties.UID ? unescape(properties.UID) : `ligne-${line}@import`,
			start,
			end,
			summary,
			location: unescape(properties.LOCATION ?? ''),
			count: repeat.count,
			until: repeat.until,
		}),
	};
}

// Seule la répétition chaque semaine est gérée : FREQ=WEEKLY, avec COUNT ou UNTIL, ou sans fin.
// BYDAY est accepté s'il désigne seulement le jour de l'événement (Google l'écrit toujours).
function readRule(value, start) {
	const rule = Object.fromEntries(value.split(';').map(part => {
		const [key, ...rest] = part.split('=');
		return [key.toUpperCase(), rest.join('=').toUpperCase()];
	}));
	const sameDay = DAY_CODES[(start.getUTCDay() + 6) % 7];
	const weekly = rule.FREQ === 'WEEKLY'
		&& (rule.INTERVAL === undefined || rule.INTERVAL === '1')
		&& (rule.BYDAY === undefined || rule.BYDAY === sameDay)
		&& Object.keys(rule).every(key => RULE_KEYS.includes(key));
	if (!weekly) {
		return { problem: `il se répète autrement que chaque semaine (${value})` };
	}

	let until = null;
	if (rule.UNTIL) {
		until = readDate(rule.UNTIL);
		if (!until) {
			return { problem: `fin de répétition illisible (UNTIL=${rule.UNTIL})` };
		}
		if (rule.UNTIL.length === 8) {
			until = new Date(until.getTime() + DAY - 1); // une date seule compte jusqu'au soir
		}
	}
	return { count: rule.COUNT ? Number(rule.COUNT) : Infinity, until };
}

// "20260511T063000" (heure locale), "20260511T043000Z" (UTC, convertie en heure de Paris)
// ou "20260511" (journée entière, à partir de minuit). Renvoie null si la date est illisible.
function readDate(value) {
	const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/.exec(value ?? '');
	if (!match) {
		return null;
	}
	const [year, month, day, hour = 0, minute = 0, second = 0] = match.slice(1, 7).map(part => (part === undefined ? undefined : Number(part)));
	const utc = match[7] === 'Z';
	const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
	if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || date.getUTCHours() !== hour || date.getUTCMinutes() !== minute) {
		return null; // 31 février, 25h00...
	}
	return utc ? toParis(date) : date;
}

function toParis(instant) {
	const parts = Object.fromEntries(PARIS.formatToParts(instant).map(part => [part.type, Number(part.value)]));
	return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second));
}

// \\ \; \, \n et \N (5.8.3).
function unescape(text) {
	return text.replace(/\\([\\;,nN])/g, (_, char) => (char === 'n' || char === 'N' ? '\n' : char));
}

module.exports = IcsParser;
