const fs = require('fs');
const Abnf = require('../Abnf');
const PlanningError = require('../Planning/PlanningError');

// Sous-ensemble iCalendar produit par le logiciel, recopié du cahier des charges (5.8.3).
// Chaque fichier écrit est vérifié avec cette grammaire avant d'être rendu (postcondition de SPEC_6).
const GRAMMAR = new Abnf(`
icalobject     = "BEGIN:VCALENDAR" CRLF
                 "VERSION:2.0" CRLF
                 "PRODID:" texte CRLF
                 1*vevent
                 "END:VCALENDAR" CRLF
vevent         = "BEGIN:VEVENT" CRLF
                 "UID:" texte CRLF
                 "DTSTAMP:" date-heure-utc CRLF
                 "DTSTART:" date-heure CRLF
                 "DTEND:" date-heure CRLF
                 "SUMMARY:" texte CRLF
                 [ "LOCATION:" texte CRLF ]
                 [ rrule ]
                 "END:VEVENT" CRLF
rrule          = "RRULE:FREQ=WEEKLY;COUNT=" 1*DIGIT CRLF
date-heure     = date "T" heure
date-heure-utc = date-heure "Z"
date           = 4DIGIT 2DIGIT 2DIGIT       ; AAAAMMJJ
heure          = 2DIGIT 2DIGIT 2DIGIT       ; hhmmss
texte          = *( car-texte / ":" / DQUOTE / echappe )
car-texte      = WSP / %x21 / %x23-2B / %x2D-39 / %x3C-5B / %x5D-7E / %x80-10FFFF
echappe        = %x5C ( %x5C / ";" / "," / "N" / "n" )
`);

const PRODID = '-//Dernier Souffle//Plannings Adom//FR';

// Écrit des CalendarEvent au format iCalendar (SPEC_6).
// Les lignes ne sont pas repliées à 75 octets : la grammaire du sujet ne le prévoit pas,
// et la RFC 5545 le conseille sans l'imposer.
class IcsWriter {
	// Texte du fichier .ics, lignes terminées par CRLF. now donne le DTSTAMP (heure UTC de création).
	static write(events, now = new Date()) {
		if (events.length === 0) {
			throw new Error('Aucun événement à écrire : un fichier iCalendar en contient au moins un.');
		}

		const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:${escape(PRODID)}`];
		for (const event of events) {
			lines.push(
				'BEGIN:VEVENT',
				`UID:${escape(event.uid)}`,
				`DTSTAMP:${dateTime(now)}Z`,
				`DTSTART:${dateTime(event.start)}`,
				`DTEND:${dateTime(event.end)}`,
				`SUMMARY:${escape(event.summary)}`
			);
			if (event.location) {
				lines.push(`LOCATION:${escape(event.location)}`);
			}
			if (event.count > 1) {
				lines.push(`RRULE:FREQ=WEEKLY;COUNT=${event.count}`);
			}
			lines.push('END:VEVENT');
		}
		lines.push('END:VCALENDAR');

		const text = lines.map(line => `${line}\r\n`).join('');
		if (!GRAMMAR.test('icalobject', text)) {
			throw new Error('Le fichier iCalendar produit ne respecte pas la grammaire du sujet (5.8.3).');
		}
		return text;
	}

	// Écrit le fichier. S'il ne peut pas être écrit, lève une PlanningError avec le chemin et rien n'est écrit.
	static save(path, events, now = new Date()) {
		const text = IcsWriter.write(events, now);
		try {
			fs.writeFileSync(path, text, 'utf8');
		} catch (error) {
			throw new PlanningError(path, 'impossible d\'écrire le fichier iCalendar', [
				{ reason: `écriture refusée (${error.code})`, expected: 'un chemin dans un dossier existant, où l\'on a le droit d\'écrire' },
			]);
		}
	}
}

// Échappe le texte comme le demande la règle "echappe" : \\ \; \, et \n pour un retour à la ligne.
function escape(text) {
	return text
		.replace(/\\/g, '\\\\')
		.replace(/;/g, '\\;')
		.replace(/,/g, '\\,')
		.replace(/\r\n|\r|\n/g, '\\n')
		.replace(/[\x00-\x08\x0B-\x1F\x7F]/g, ''); // caractères de contrôle interdits, sauf la tabulation
}

// "20260511T063000" : les champs UTC de la date, sans fuseau.
function dateTime(date) {
	return date.toISOString().replace(/[-:]/g, '').slice(0, 15);
}

module.exports = IcsWriter;
