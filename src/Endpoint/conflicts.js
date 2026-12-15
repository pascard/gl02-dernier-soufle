const PlanningFolder = require('../Core/Planning/PlanningFolder');
const PlanningError = require('../Core/Planning/PlanningError');
const ConflictDetector = require('../Core/ConflictDetector');

// SPEC_3 : liste les conflits entre les plannings d'un dossier pour une semaine.
//   Semaine 20 : 2 conflit(s) entre 3 domicile(s) et 2 intervenant(s).
//     lundi 07h00-08h00, sans correspondance : S20_Dom_Alberti.pla « Infirmière (C. Gross) », S20_Int_Gross.pla « vide »
//     ...
//   Total : affectation simultanée 0, sans correspondance 2.
// Les fichiers invalides sont ignorés avec un avertissement. La semaine est déjà vérifiée par le routeur.
module.exports = ({ args, logger }) => {
	const week = args.week;
	try {
		const folder = PlanningFolder.load(String(args.dir));
		folder.warnings.forEach(warning => logger.warn(`ignoré : ${warning.message}`));

		const domiciles = folder.domiciles(week);
		const intervenants = folder.intervenants(week);
		if (domiciles.length === 0) {
			throw new PlanningError(folder.path, `aucun planning de domicile pour la semaine ${week}`, [
				{ reason: 'rien à comparer', expected: `un fichier .pla de domicile qui couvre la semaine ${week}, dans planningDom` },
			]);
		}

		const { conflicts, unverifiable } = ConflictDetector.detect(domiciles, intervenants);
		unverifiable.forEach(warning => logger.warn(warning));
		logger.info(report(week, conflicts, domiciles, intervenants));
	} catch (error) {
		if (!(error instanceof PlanningError)) throw error;
		logger.error(error.message);
		process.exitCode = 1;
	}
};

function report(week, conflicts, domiciles, intervenants) {
	if (conflicts.length === 0) {
		return `Semaine ${week} : aucun conflit entre ${domiciles.length} domicile(s) et ${intervenants.length} intervenant(s).`;
	}
	const count = type => conflicts.filter(conflict => conflict.type === type).length;
	return [
		`Semaine ${week} : ${conflicts.length} conflit(s) entre ${domiciles.length} domicile(s) et ${intervenants.length} intervenant(s).`,
		...conflicts.map(conflict => `  ${ConflictDetector.describe(conflict)}`),
		`Total : ${ConflictDetector.SIMULTANEOUS} ${count(ConflictDetector.SIMULTANEOUS)}, ${ConflictDetector.UNMATCHED} ${count(ConflictDetector.UNMATCHED)}.`,
	].join('\n');
}
