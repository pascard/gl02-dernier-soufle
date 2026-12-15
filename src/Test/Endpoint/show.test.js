const assert = require('node:assert');
const path = require('path');
const show = require('../../Endpoint/show');
const Planning = require('../../Core/Planning/Planning');
const { plaText, row, withFiles, runEndpoint } = require('../helpers');

const ALBERTI = plaText('### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint', {
	13: row({ 0: 'Infirmière (C. Gross)', 2: 'Infirmière (C. Gross)' }),
	24: row({ 0: 'Repas(Sodoxa)' }),
	25: row({ 0: 'Repas(Sodoxa)' }),
});
const GROSS = plaText('### C. Gross -- Infirmière', {
	13: row({ 0: 'M. Alberti (55 bis, rue Pinel, 99117 Tiloint)' }),
	47: row({ 6: 'Mme Bernard (3, place du Marché, 99117 Tiloint)' }),
});

// Écrit un seul planning dans un dossier temporaire et lance show sur la semaine donnée.
function showFile(fileName, text, week, check) {
	withFiles({ [fileName]: text }, folder => {
		const file = path.join(folder, fileName);
		check(runEndpoint(show, { file, week }), file);
	});
}

module.exports = {
	'affiche le titre puis chaque jour, de lundi à dimanche': () => {
		showFile('S20_Dom_Alberti.pla', ALBERTI, 20, ({ messages, exitCode }) => {
			assert.deepStrictEqual(messages, [['info', [
				'Domicile « M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint », semaine 20',
				'  lundi       06h30-07h00 Infirmière (C. Gross)',
				'              12h00-13h00 Repas(Sodoxa)',
				'  mardi       aucune intervention',
				'  mercredi    06h30-07h00 Infirmière (C. Gross)',
				'  jeudi       aucune intervention',
				'  vendredi    aucune intervention',
				'  samedi      aucune intervention',
				'  dimanche    aucune intervention',
			].join('\n')]]);
			assert.strictEqual(exitCode, undefined);
		});
	},

	'affiche une semaine d\'un planning d\'intervenant qui en couvre plusieurs': () => {
		showFile('S21_52_Int_Gross.pla', GROSS, 30, ({ messages }) => {
			const lines = messages[0][1].split('\n');
			assert.strictEqual(lines[0], 'Intervenant « C. Gross -- Infirmière », semaine 30');
			assert.strictEqual(lines[1], '  lundi       06h30-07h00 M. Alberti (55 bis, rue Pinel, 99117 Tiloint)');
			assert.strictEqual(lines[7], '  dimanche    23h30-24h00 Mme Bernard (3, place du Marché, 99117 Tiloint)');
		});
	},

	'refuse une semaine que le fichier ne couvre pas': () => {
		showFile('S21_52_Int_Gross.pla', GROSS, 20, ({ messages, exitCode }, file) => {
			assert.deepStrictEqual(messages, [['error', `${file} : ce fichier couvre les semaines 21 à 52, pas la semaine 20.`]]);
			assert.strictEqual(exitCode, 1);
		});
		showFile('S20_Dom_Alberti.pla', ALBERTI, 21, ({ messages }, file) => {
			assert.deepStrictEqual(messages, [['error', `${file} : ce fichier couvre la semaine 20, pas la semaine 21.`]]);
		});
	},

	'reprend telles quelles les erreurs de SPEC_1': () => {
		showFile('S20_Int_Gross.pla', ALBERTI, 20, ({ messages, exitCode }, file) => {
			assert.throws(() => Planning.load(file), error => {
				assert.deepStrictEqual(messages, [['error', error.message]]);
				return true;
			});
			assert.strictEqual(exitCode, 1);
		});
	},
};
