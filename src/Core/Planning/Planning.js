const fs = require('fs');
const PlaFileName = require('../PlaFormat/PlaFileName');
const PlaFileContent = require('../PlaFormat/PlaFileContent');
const PlanningError = require('./PlanningError');
const Intervention = require('./Intervention');

// Un planning PlanInfo chargé en mémoire : ce que dit le nom du fichier (type, semaines)
// et ce que dit son contenu (titre, 48 créneaux × 7 jours).
// Le fichier d'origine n'est jamais modifié (SPEC_NF_2).
class Planning {
	constructor(path, fileName, content) {
		this.path = path;
		this.fileName = fileName; // PlaFileName
		this.content = content;   // PlaFileContent
	}

	// SPEC_1 : lit un fichier .pla (UTF-8), puis vérifie son nom et son contenu.
	// Lève une PlanningError si le fichier est introuvable, illisible ou non conforme.
	static load(path) {
		let text;
		try {
			text = fs.readFileSync(path, 'utf8');
		} catch (error) {
			const reason = error.code === 'ENOENT' ? 'ce fichier n\'existe pas' : `lecture impossible (${error.code})`;
			throw new PlanningError(path, 'fichier introuvable ou illisible', [
				{ reason, expected: 'le chemin d\'un fichier .pla existant et lisible' },
			]);
		}

		const fileName = PlaFileName.parse(path);
		return new Planning(path, fileName, PlaFileContent.parse(text, fileName.type, path));
	}

	// 'Dom' ou 'Int'
	get type() {
		return this.fileName.type;
	}

	// Nom du titre : "M. Alberti", "C. Gross"
	get name() {
		return this.content.name;
	}

	// Adresse du domicile ou fonction de l'intervenant
	get detail() {
		return this.content.detail;
	}

	isDomicile() {
		return this.fileName.isDomicile();
	}

	covers(week) {
		return this.fileName.covers(week);
	}

	// SPEC_7 : écrit le planning dans un nouveau fichier .pla, au format PlanInfo.
	// Un fichier qui existe déjà n'est jamais remplacé (SPEC_NF_2).
	save() {
		try {
			fs.writeFileSync(this.path, this.content.toString(), { encoding: 'utf8', flag: 'wx' });
		} catch (error) {
			const reason = error.code === 'EEXIST' ? 'ce fichier existe déjà et n\'est pas remplacé' : `écriture refusée (${error.code})`;
			throw new PlanningError(this.path, 'impossible d\'écrire le planning', [
				{ reason, expected: 'un nouveau fichier, dans un dossier existant où l\'on a le droit d\'écrire' },
			]);
		}
	}

	// day : 0 pour lundi à 6 pour dimanche. slot : 0 pour 00h00 à 47 pour 23h30.
	cell(day, slot) {
		return this.content.cells[slot][day];
	}

	// Seule fonction qui regroupe les cases en interventions (conseil 6.1 du sujet) :
	// les cases identiques qui se suivent le même jour forment une intervention, les cases "vide" sont ignorées.
	// Le résultat est trié par jour, de lundi à dimanche, puis par heure.
	interventions() {
		const interventions = [];
		for (let day = 0; day < PlaFileContent.DAYS.length; day++) {
			let current = null;
			for (let slot = 0; slot < PlaFileContent.SLOTS; slot++) {
				const text = this.cell(day, slot);
				if (current && text === current.text) {
					current.lastSlot = slot;
				} else if (/^vide$/i.test(text)) {
					current = null;
				} else {
					current = new Intervention(day, slot, slot, text);
					interventions.push(current);
				}
			}
		}
		return interventions;
	}
}

module.exports = Planning;
