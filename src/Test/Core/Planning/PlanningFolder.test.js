const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const PlanningFolder = require('../../../Core/Planning/PlanningFolder');
const PlanningError = require('../../../Core/Planning/PlanningError');
const { EMPTY_ROW, plaText, row, withFiles } = require('../../helpers');

const ALBERTI = plaText('### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint', { 13: row({ 0: 'Infirmière (C. Gross)' }) });
const DURAND = plaText('### B. Durand -- 3 rue Haute, 99117 Tiloint');
const MARTIN = plaText('### A. Martin -- Aide-soignante');
const GROSS_INVALID = plaText('### C. Gross -- Infirmière', { 15: EMPTY_ROW + '8h' });

// Dossier des plannings utilisé par la plupart des tests.
const FILES = {
	'planningDom/S20_Dom_Alberti.pla': ALBERTI,
	'planningDom/S21_52_Dom_Alberti.pla': ALBERTI,
	'planningDom/S20_Dom_Durand.pla': DURAND,
	'planningInterv/S1_52_Int_Martin.pla': MARTIN,
	'planningInterv/S20_Int_Gross.pla': GROSS_INVALID,
};

function names(plannings) {
	return plannings.map(planning => path.basename(planning.path));
}

module.exports = {
	'charge les plannings conformes des deux sous-dossiers': () => {
		withFiles(FILES, folder => {
			const plannings = PlanningFolder.load(folder).plannings;
			assert.deepStrictEqual(names(plannings), [
				'S20_Dom_Alberti.pla',
				'S20_Dom_Durand.pla',
				'S21_52_Dom_Alberti.pla',
				'S1_52_Int_Martin.pla',
			]);
		});
	},

	'ignore un fichier non conforme et le signale dans warnings': () => {
		withFiles(FILES, folder => {
			const { warnings } = PlanningFolder.load(folder);
			assert.strictEqual(warnings.length, 1);
			assert.ok(warnings[0] instanceof PlanningError);
			assert.strictEqual(path.basename(warnings[0].file), 'S20_Int_Gross.pla');
			assert.strictEqual(warnings[0].problems[0].line, 18);
		});
	},

	'ignore ce qui n\'est pas un fichier .pla': () => {
		withFiles({
			'planningDom/S20_Dom_Alberti.pla': ALBERTI,
			'planningDom/notes.txt': 'à lire',
			'planningDom/archives/S19_Dom_Alberti.pla': ALBERTI,
			'planningInterv/S1_52_Int_Martin.pla': MARTIN,
		}, folder => {
			const loaded = PlanningFolder.load(folder);
			assert.deepStrictEqual(names(loaded.plannings), ['S20_Dom_Alberti.pla', 'S1_52_Int_Martin.pla']);
			assert.strictEqual(loaded.warnings.length, 0);
		});
	},

	'donne les plannings de domicile ou d\'intervenant d\'une semaine': () => {
		withFiles(FILES, folder => {
			const loaded = PlanningFolder.load(folder);
			assert.deepStrictEqual(names(loaded.domiciles(20)), ['S20_Dom_Alberti.pla', 'S20_Dom_Durand.pla']);
			assert.deepStrictEqual(names(loaded.domiciles(30)), ['S21_52_Dom_Alberti.pla']);
			assert.deepStrictEqual(loaded.domiciles(53), []);
			assert.deepStrictEqual(names(loaded.intervenants(20)), ['S1_52_Int_Martin.pla']);
			assert.strictEqual(loaded.domiciles().length, 3);
			assert.strictEqual(loaded.intervenants().length, 1);
		});
	},

	'liste les noms des domiciles sans doublon': () => {
		withFiles(FILES, folder => {
			assert.deepStrictEqual(PlanningFolder.load(folder).domicileNames(), ['B. Durand', 'M. Alberti']);
		});
	},

	'retrouve un domicile sans tenir compte de la casse ni des espaces': () => {
		withFiles(FILES, folder => {
			const loaded = PlanningFolder.load(folder);
			assert.deepStrictEqual(names(loaded.findDomicile(' m.  ALBERTI ')), ['S20_Dom_Alberti.pla', 'S21_52_Dom_Alberti.pla']);
		});
	},

	'refuse un domicile inconnu en listant les domiciles disponibles': () => {
		withFiles(FILES, folder => {
			const loaded = PlanningFolder.load(folder);
			assert.throws(() => loaded.findDomicile('Inconnu'), error => {
				assert.ok(error instanceof PlanningError);
				assert.strictEqual(error.message, [
					`${folder} : domicile inconnu « Inconnu ».`,
					'  aucun planning de domicile à ce nom. Attendu : un de ces domiciles : B. Durand, M. Alberti.',
				].join('\n'));
				return true;
			});
			assert.throws(() => loaded.findDomicile('A. Martin'), /domicile inconnu « A\. Martin »/); // c'est un intervenant
		});
	},

	'signale un sous-dossier absent et lit quand même l\'autre': () => {
		withFiles({ 'planningDom/S20_Dom_Alberti.pla': ALBERTI }, folder => {
			const loaded = PlanningFolder.load(folder);
			assert.strictEqual(loaded.plannings.length, 1);
			assert.strictEqual(loaded.warnings.length, 1);
			assert.strictEqual(loaded.warnings[0].summary, 'sous-dossier absent');
			assert.strictEqual(path.basename(loaded.warnings[0].file), 'planningInterv');
		});
	},

	'refuse un dossier introuvable': () => {
		assert.throws(() => PlanningFolder.load('plannings-absents'), error => {
			assert.ok(error instanceof PlanningError);
			assert.match(error.message, /^plannings-absents : dossier des plannings introuvable\.\n {2}ce dossier n'existe pas/);
			return true;
		});
	},

	'refuse un fichier à la place du dossier': () => {
		withFiles({ 'plannings.txt': 'x' }, folder => {
			assert.throws(() => PlanningFolder.load(path.join(folder, 'plannings.txt')), /ce chemin n'est pas un dossier/);
		});
	},

	'ne modifie aucun fichier du dossier (SPEC_NF_2)': () => {
		withFiles(FILES, folder => {
			const file = path.join(folder, 'planningInterv/S20_Int_Gross.pla');
			const before = fs.readFileSync(file);
			PlanningFolder.load(folder);
			assert.ok(fs.readFileSync(file).equals(before));
		});
	},
};
