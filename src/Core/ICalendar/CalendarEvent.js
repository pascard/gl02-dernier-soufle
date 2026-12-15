const path = require('path');
const IsoWeek = require('./IsoWeek');

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const WEEK = 7 * DAY;

// Un événement iCalendar (VEVENT), et le passage dans les deux sens avec une intervention.
// Les heures sont locales, sans fuseau (5.8.3) : start et end sont des Date dont les champs UTC
// donnent l'heure affichée, comme les dates de IsoWeek. 06h30 s'écrit donc 06:30 UTC.
class CalendarEvent {
	constructor({ uid, start, end, summary, location = '', count = 1, until = null }) {
		this.uid = uid;
		this.start = start;
		this.end = end;
		this.summary = summary;   // titre
		this.location = location; // lieu, '' s'il n'est pas précisé
		this.count = count;       // nombre de semaines où il se répète, Infinity si sans fin
		this.until = until;       // Date de la dernière répétition possible, ou null
	}

	// SPEC_6 : une intervention devient un événement, répété chaque semaine que couvre le fichier.
	//   domicile     titre "Infirmière (C. Gross)", lieu = adresse du domicile
	//   intervenant  titre "M. Alberti", lieu = adresse entre parenthèses
	static fromIntervention(planning, intervention, year) {
		const monday = IsoWeek.dateOf(year, planning.fileName.firstWeek).getTime();
		const dayStart = monday + intervention.day * DAY;
		const file = path.basename(planning.path, '.pla');
		return new CalendarEvent({
			uid: `${year}-${file}-${intervention.day}-${intervention.firstSlot}@dernier-souffle`,
			start: new Date(dayStart + intervention.firstSlot * 30 * MINUTE),
			end: new Date(dayStart + (intervention.lastSlot + 1) * 30 * MINUTE),
			summary: planning.isDomicile() ? intervention.text : intervention.label(),
			location: planning.isDomicile() ? planning.detail : intervention.inside(),
			count: planning.fileName.lastWeek - planning.fileName.firstWeek + 1,
		});
	}

	// SPEC_7 : l'événement a-t-il lieu dans cette semaine, en comptant ses répétitions ?
	occursIn(year, week) {
		if (IsoWeek.problem(year, week)) {
			return false;
		}
		const repetition = Math.round((IsoWeek.dateOf(year, week).getTime() - mondayOf(this.start)) / WEEK);
		if (repetition < 0 || repetition >= this.count) {
			return false;
		}
		return !this.until || this.start.getTime() + repetition * WEEK <= this.until.getTime();
	}

	// SPEC_7 : cases occupées dans un planning. Le début est arrondi à la demi-heure inférieure,
	// la fin à la demi-heure supérieure, et un événement qui dépasse minuit s'arrête à 24h00.
	// adjusted dit si les horaires ont été modifiés pour tenir dans les cases.
	toSlots() {
		const midnight = Date.UTC(this.start.getUTCFullYear(), this.start.getUTCMonth(), this.start.getUTCDate());
		const startMinutes = (this.start.getTime() - midnight) / MINUTE;
		const endMinutes = Math.min(this.end.getTime() - midnight, DAY) / MINUTE;
		const firstSlot = Math.floor(startMinutes / 30);
		const lastSlot = Math.max(firstSlot, Math.ceil(endMinutes / 30) - 1);
		const adjusted = startMinutes !== firstSlot * 30
			|| endMinutes !== (lastSlot + 1) * 30
			|| this.end.getTime() - midnight > DAY;
		return { day: weekday(this.start), firstSlot, lastSlot, adjusted };
	}

	// SPEC_7 : texte de la case, « titre (lieu) ». Les ";" deviennent des virgules,
	// les parenthèses des crochets, et les espaces en trop disparaissent pour respecter le format .pla.
	toCellText() {
		const title = clean(this.summary) || 'sans titre';
		const place = clean(this.location) || 'lieu non précisé';
		return `${title} (${place})`;
	}
}

function clean(text) {
	return text
		.replace(/;/g, ',')
		.replace(/\(/g, '[')
		.replace(/\)/g, ']')
		.replace(/[\x00-\x20\x7F]+/g, ' ')
		.trim();
}

// 0 pour lundi à 6 pour dimanche.
function weekday(date) {
	return (date.getUTCDay() + 6) % 7;
}

// Lundi 00h00 de la semaine de la date.
function mondayOf(date) {
	return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - weekday(date) * DAY;
}

module.exports = CalendarEvent;
