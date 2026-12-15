const path = require('path');
const Planning = require('../Core/Planning/Planning');
const PlanningError = require('../Core/Planning/PlanningError');
const IsoWeek = require('../Core/ICalendar/IsoWeek');
const CalendarEvent = require('../Core/ICalendar/CalendarEvent');
const IcsWriter = require('../Core/ICalendar/IcsWriter');

// SPEC_6 : exporte un planning .pla en fichier iCalendar, une intervention par événement,
// répété chaque semaine si le fichier en couvre plusieurs.
//   S20_Dom_Alberti.pla : 3 événement(s) écrit(s) dans S20_Dom_Alberti.ics, semaine 20 de 2026.
// En cas d'erreur, aucun .ics n'est écrit.
module.exports = ({ args, options, logger }) => {
	const file = String(args.file);
	const year = options.year ?? new Date().getFullYear();
	const out = options.out ? String(options.out) : file.replace(/\.pla$/i, '') + '.ics';
	try {
		const planning = Planning.load(file);
		const problem = IsoWeek.problem(year, planning.fileName.lastWeek);
		if (problem) {
			throw new PlanningError(file, `export impossible en ${year}`, [
				{ reason: problem, expected: 'une année sur quatre chiffres où toutes les semaines du fichier existent (option -y)' },
			]);
		}
		if (path.resolve(out) === path.resolve(file)) {
			throw new PlanningError(out, 'le fichier .ics ne peut pas remplacer le planning lu', [
				{ reason: 'le fichier .pla n\'est jamais modifié', expected: 'un autre chemin pour l\'option -o' },
			]);
		}

		const interventions = planning.interventions();
		if (interventions.length === 0) {
			throw new PlanningError(file, 'planning sans intervention, aucun fichier .ics écrit', []);
		}

		const events = interventions.map(intervention => CalendarEvent.fromIntervention(planning, intervention, year));
		IcsWriter.save(out, events);
		logger.info(`${file} : ${events.length} événement(s) écrit(s) dans ${out}, ${planning.fileName.describeWeeks()} de ${year}.`);
	} catch (error) {
		if (!(error instanceof PlanningError)) throw error;
		logger.error(error.message);
		process.exitCode = 1;
	}
};
