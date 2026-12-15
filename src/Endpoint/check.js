const colors = require('colors/safe');
const Planning = require('../Core/Planning/Planning');
const PlanningError = require('../Core/Planning/PlanningError');

// SPEC_1 : lit un ou plusieurs plannings .pla et dit pour chacun s'il respecte le format PlanInfo.
// Un fichier refusé n'arrête pas la vérification des suivants. Les fichiers ne sont jamais modifiés.
module.exports = ({ args, logger }) => {
	const files = args.files.map(String); // Caporal convertit "20" en nombre
	let refused = 0;

	for (const file of files) {
		try {
			const planning = Planning.load(file);
			logger.info(`${file} : ${colors.green('conforme')}. ${describe(planning)}`);
		} catch (error) {
			if (!(error instanceof PlanningError)) throw error;
			refused++;
			logger.error(error.message);
		}
	}

	if (files.length > 1) {
		logger.info(`${files.length} fichiers vérifiés : ${files.length - refused} conforme(s), ${refused} refusé(s).`);
	}
	if (refused > 0) {
		process.exitCode = 1;
	}
};

// "Domicile « M. Alberti -- 55 bis, rue Pinel », semaine 20, 3 intervention(s) par semaine."
function describe(planning) {
	const type = planning.isDomicile() ? 'Domicile' : 'Intervenant';
	const count = planning.interventions().length;
	return `${type} « ${planning.name} -- ${planning.detail} », ${planning.fileName.describeWeeks()}, ${count} intervention(s) par semaine.`;
}
