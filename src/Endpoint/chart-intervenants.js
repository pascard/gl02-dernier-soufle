const path = require('path');
const PlanningFolder = require('../Core/Planning/PlanningFolder');
const PlanningError = require('../Core/Planning/PlanningError');
const PlaFileContent = require('../Core/PlaFormat/PlaFileContent');
const Intervention = require('../Core/Planning/Intervention');
const BarChart = require('../Core/BarChart');

// SPEC_5 : diagramme en barres du nombre d'intervenants différents par jour, pour un domicile et une semaine,
// écrit en SVG, et le tableau « jour → nombre d'intervenants » dans le terminal.
// Un planning non conforme n'est pas chargé : ses erreurs SPEC_1 sont affichées et rien n'est tracé.
// La semaine est déjà vérifiée par le routeur (1 à 53).
module.exports = async ({ args, logger }) => {
	const week = args.week;
	const svg = String(args.svg);
	try {
		const folder = PlanningFolder.load(String(args.dir));
		folder.warnings.forEach(warning => logger.warn(`ignoré : ${warning.message}`));

		const planning = planningOfTheWeek(folder, String(args.domicile), week, logger);
		const bars = PlaFileContent.DAYS.map((day, index) => ({ label: day, value: countIntervenants(planning, index) }));

		const chart = new BarChart(`Intervenants par jour, ${planning.name}, semaine ${week}`, 'jour', 'nombre d\'intervenants', bars);
		await chart.save(svg);
		logger.info(`${chart.toTable()}\nGraphique écrit dans ${svg}`);
	} catch (error) {
		if (!(error instanceof PlanningError)) throw error;
		logger.error(error.message);
		process.exitCode = 1;
	}
};

// Le planning du domicile qui couvre la semaine, d'après les semaines du nom de fichier.
function planningOfTheWeek(folder, name, week, logger) {
	const plannings = folder.findDomicile(name);
	const ofTheWeek = plannings.filter(planning => planning.covers(week));
	if (ofTheWeek.length === 0) {
		const covered = plannings.map(planning => `${planning.fileName.describeWeeks()} (${path.basename(planning.path)})`);
		throw new PlanningError(folder.path, `aucun planning de « ${plannings[0].name} » pour la semaine ${week}`, [
			{ reason: `ses plannings couvrent : ${covered.join(', ')}`, expected: 'une de ces semaines' },
		]);
	}
	if (ofTheWeek.length > 1) {
		const files = ofTheWeek.map(planning => path.basename(planning.path)).join(', ');
		logger.warn(`plusieurs plannings de « ${ofTheWeek[0].name} » couvrent la semaine ${week} (${files}) : seul le premier est utilisé.`);
	}
	return ofTheWeek[0];
}

// Noms distincts entre parenthèses dans les cases du jour, sans tenir compte de la casse ni des espaces en trop.
function countIntervenants(planning, day) {
	const names = planning.interventions()
		.filter(intervention => intervention.day === day)
		.map(intervention => Intervention.normalize(intervention.inside()));
	return new Set(names).size;
}
