const Planning = require('../Core/Planning/Planning');
const PlaFileContent = require('../Core/PlaFormat/PlaFileContent');
const PlanningError = require('../Core/Planning/PlanningError');

// SPEC_2 : affiche le planning d'un domicile ou d'un intervenant pour une semaine.
//   Domicile « M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint », semaine 20
//     lundi       06h30-07h00 Infirmière (C. Gross)
//                 12h00-13h00 Repas(Sodoxa)
//     mardi       aucune intervention
// La semaine est déjà vérifiée par le routeur (1 à 53).
module.exports = ({ args, logger }) => {
	const file = String(args.file);
	try {
		const planning = Planning.load(file);
		if (!planning.covers(args.week)) {
			throw new PlanningError(file, `ce fichier couvre ${coveredWeeks(planning)}, pas la semaine ${args.week}`, []);
		}
		logger.info(display(planning, args.week));
	} catch (error) {
		if (!(error instanceof PlanningError)) throw error;
		logger.error(error.message);
		process.exitCode = 1;
	}
};

function display(planning, week) {
	const type = planning.isDomicile() ? 'Domicile' : 'Intervenant';
	const lines = [`${type} « ${planning.name} -- ${planning.detail} », semaine ${week}`];
	const interventions = planning.interventions();

	PlaFileContent.DAYS.forEach((dayName, day) => {
		const ofTheDay = interventions.filter(intervention => intervention.day === day);
		const texts = ofTheDay.length > 0 ? ofTheDay.map(String) : ['aucune intervention'];
		texts.forEach((text, index) => lines.push(`  ${(index === 0 ? dayName : '').padEnd(10)}  ${text}`));
	});
	return lines.join('\n');
}

// "la semaine 20" ou "les semaines 21 à 52"
function coveredWeeks(planning) {
	const { firstWeek, lastWeek } = planning.fileName;
	return firstWeek === lastWeek ? `la semaine ${firstWeek}` : `les semaines ${firstWeek} à ${lastWeek}`;
}
