const path = require('path');
const PlanningFolder = require('../Core/Planning/PlanningFolder');
const PlanningError = require('../Core/Planning/PlanningError');
const BarChart = require('../Core/BarChart');

// SPEC_4 : diagramme en barres du nombre d'interventions par semaine, écrit en SVG,
// et le tableau « semaine → nombre d'interventions » dans le terminal.
// Seuls les plannings de domicile sont comptés : chaque intervention figure aussi chez l'intervenant.
// Les semaines sont déjà vérifiées par le routeur (1 à 53).
module.exports = async ({ args, options, logger }) => {
	const { from, to } = args;
	const svg = String(args.svg);
	if (from > to) {
		logger.error(`période invalide : la semaine de début (${from}) est après la semaine de fin (${to}).`);
		process.exitCode = 1;
		return;
	}

	try {
		const folder = PlanningFolder.load(String(args.dir));
		folder.warnings.forEach(warning => logger.warn(`ignoré : ${warning.message}`));
		if (folder.warnings.some(warning => warning.file.startsWith(path.join(folder.path, 'planningDom')))) {
			logger.warn('des plannings de domicile sont ignorés : les totaux sont partiels.');
		}

		const domiciles = options.domicile ? findDomicile(folder, String(options.domicile)) : folder.domiciles();
		const bars = [];
		for (let week = from; week <= to; week++) {
			const plannings = domiciles.filter(planning => planning.covers(week));
			if (plannings.length === 0) {
				logger.warn(`semaine ${week} : aucun planning de domicile, la barre est à zéro.`);
			}
			const value = plannings.reduce((total, planning) => total + planning.interventions().length, 0);
			bars.push({ label: week, value });
		}

		const who = options.domicile ? domiciles[0].name : 'tous les domiciles';
		const chart = new BarChart(`Interventions par semaine, ${who}`, 'semaine', 'nombre d\'interventions', bars);
		await chart.save(svg);
		logger.info(`${chart.toTable()}\nGraphique écrit dans ${svg}`);
	} catch (error) {
		if (!(error instanceof PlanningError)) throw error;
		logger.error(error.message);
		process.exitCode = 1;
	}
};

// Plannings du domicile demandé. Domicile inconnu : la liste des domiciles disponibles.
function findDomicile(folder, name) {
	const plannings = folder.findDomicile(name);
	if (plannings.length === 0) {
		const known = folder.domicileNames();
		throw new PlanningError(folder.path, `domicile inconnu « ${name} »`, [{
			reason: 'aucun planning de domicile à ce nom',
			expected: known.length > 0 ? `un de ces domiciles : ${known.join(', ')}` : 'un dossier planningDom qui contient des plannings',
		}]);
	}
	return plannings;
}
