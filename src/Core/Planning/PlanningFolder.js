const fs = require('fs');
const path = require('path');
const Planning = require('./Planning');
const PlanningError = require('./PlanningError');
const Intervention = require('./Intervention');

const SUBFOLDERS = ['planningDom', 'planningInterv'];

// Le dossier des plannings, avec ses sous-dossiers planningDom et planningInterv.
// Les fichiers conformes sont gardés. Les autres sont ignorés, et leur PlanningError
// est gardée dans warnings pour prévenir l'utilisateur (SPEC_3, SPEC_4).
class PlanningFolder {
	constructor(path, plannings, warnings) {
		this.path = path;
		this.plannings = plannings; // Planning conformes, triés par nom de fichier
		this.warnings = warnings;   // PlanningError des fichiers ignorés et des sous-dossiers absents
	}

	// Lit tous les .pla des deux sous-dossiers. Lève une PlanningError si le dossier n'existe pas.
	static load(folder) {
		if (!isFolder(folder)) {
			const reason = fs.existsSync(folder) ? 'ce chemin n\'est pas un dossier' : 'ce dossier n\'existe pas';
			throw new PlanningError(folder, 'dossier des plannings introuvable', [
				{ reason, expected: 'un dossier qui contient planningDom et planningInterv' },
			]);
		}

		const plannings = [];
		const warnings = [];
		for (const subfolder of SUBFOLDERS.map(name => path.join(folder, name))) {
			if (!isFolder(subfolder)) {
				warnings.push(new PlanningError(subfolder, 'sous-dossier absent', [
					{ reason: 'aucun planning ne sera lu ici', expected: 'un dossier planningDom et un dossier planningInterv' },
				]));
				continue;
			}

			const files = fs.readdirSync(subfolder, { withFileTypes: true })
				.filter(entry => entry.isFile() && /\.pla$/i.test(entry.name))
				.map(entry => entry.name)
				.sort();
			for (const file of files) {
				try {
					plannings.push(Planning.load(path.join(subfolder, file)));
				} catch (error) {
					if (!(error instanceof PlanningError)) {
						throw error;
					}
					warnings.push(error);
				}
			}
		}
		return new PlanningFolder(folder, plannings, warnings);
	}

	// Plannings de domicile, ceux qui couvrent la semaine si elle est donnée.
	domiciles(week) {
		return this.plannings.filter(planning => planning.isDomicile() && (week === undefined || planning.covers(week)));
	}

	// Plannings d'intervenant, ceux qui couvrent la semaine si elle est donnée.
	intervenants(week) {
		return this.plannings.filter(planning => !planning.isDomicile() && (week === undefined || planning.covers(week)));
	}

	// Noms des domiciles connus, sans doublon et triés, pour le message « domicile inconnu ».
	domicileNames() {
		const names = new Map();
		for (const planning of this.domiciles()) {
			names.set(Intervention.normalize(planning.name), planning.name);
		}
		return [...names.values()].sort((a, b) => a.localeCompare(b, 'fr'));
	}

	// Tous les plannings d'un domicile, sans tenir compte de la casse ni des espaces en trop.
	// Domicile inconnu : PlanningError qui liste les domiciles disponibles (SPEC_4, SPEC_5).
	findDomicile(name) {
		const wanted = Intervention.normalize(name);
		const plannings = this.domiciles().filter(planning => Intervention.normalize(planning.name) === wanted);
		if (plannings.length === 0) {
			const known = this.domicileNames();
			throw new PlanningError(this.path, `domicile inconnu « ${name} »`, [{
				reason: 'aucun planning de domicile à ce nom',
				expected: known.length > 0 ? `un de ces domiciles : ${known.join(', ')}` : 'un dossier planningDom qui contient des plannings',
			}]);
		}
		return plannings;
	}
}

function isFolder(folder) {
	return fs.existsSync(folder) && fs.statSync(folder).isDirectory();
}

module.exports = PlanningFolder;
