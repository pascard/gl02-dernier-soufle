const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { stripVTControlCharacters } = require('node:util');
const check = require('../Endpoint/check');
const { plaText, withFiles } = require('./helpers');

const ALBERTI = plaText('### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint', { 13: 'Infirmière (C. Gross);vide;Repas(Sodoxa);vide;vide;vide;vide;' });
const GROSS = plaText('### C. Gross -- Infirmière', { 13: 'M. Alberti (55 bis, rue Pinel, 99117 Tiloint);vide;vide;vide;vide;vide;vide;' });
// Même erreur que le fichier de référence refusé : « 8h » après la septième case, ligne 18.
const GROSS_8H = plaText('### C. Gross -- Infirmière', { 15: 'vide;vide;M. Alberti (55 bis, rue Pinel, 99117 Tiloint);vide;vide;vide;vide;8h' });

// Lance l'endpoint comme Caporal le ferait. Rend les messages sans couleurs, ["info", texte],
// et le code de sortie demandé, puis remet celui du gestionnaire de tests.
function run(files) {
	const messages = [];
	const log = level => text => messages.push([level, stripVTControlCharacters(text)]);
	const before = process.exitCode;
	process.exitCode = undefined;
	check({ args: { files }, logger: { info: log('info'), error: log('error') } });
	const exitCode = process.exitCode;
	process.exitCode = before;
	return { messages, exitCode };
}

module.exports = {
	'un planning conforme donne son type, son titre, ses semaines et ses interventions': () => {
		withFiles({ 'S20_Dom_Alberti.pla': ALBERTI }, folder => {
			const file = path.join(folder, 'S20_Dom_Alberti.pla');
			const { messages, exitCode } = run([file]);
			assert.deepStrictEqual(messages, [
				['info', `${file} : conforme. Domicile « M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint », semaine 20, 2 intervention(s) par semaine.`],
			]);
			assert.strictEqual(exitCode, undefined);
		});
	},

	'un planning d\'intervenant sur plusieurs semaines': () => {
		withFiles({ 'S21_52_Int_Gross.pla': GROSS }, folder => {
			const file = path.join(folder, 'S21_52_Int_Gross.pla');
			assert.deepStrictEqual(run([file]).messages, [
				['info', `${file} : conforme. Intervenant « C. Gross -- Infirmière », semaines 21 à 52, 1 intervention(s) par semaine.`],
			]);
		});
	},

	'un planning refusé donne la ligne et la cause, avec le code de sortie 1': () => {
		withFiles({ 'S20_Int_Gross.pla': GROSS_8H }, folder => {
			const file = path.join(folder, 'S20_Int_Gross.pla');
			const { messages, exitCode } = run([file]);
			assert.deepStrictEqual(messages, [['error', [
				`${file} : contenu invalide, fichier refusé.`,
				'  ligne 18 (créneau 07h30) : texte « 8h » après la septième case. Attendu : rien après le dernier « ; ».',
			].join('\n')]]);
			assert.strictEqual(exitCode, 1);
		});
	},

	'vérifie tous les fichiers même après un refus, puis fait le bilan': () => {
		withFiles({ 'S20_Dom_Alberti.pla': ALBERTI, 'notes.txt': ALBERTI }, folder => {
			const files = ['absent.pla', 'S20_Dom_Alberti.pla', 'notes.txt'].map(name => path.join(folder, name));
			const { messages, exitCode } = run(files);
			assert.deepStrictEqual(messages.map(([level, text]) => [level, text.split('\n')[0]]), [
				['error', `${files[0]} : fichier introuvable ou illisible.`],
				['info', `${files[1]} : conforme. Domicile « M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint », semaine 20, 2 intervention(s) par semaine.`],
				['error', `${files[2]} : nom de fichier invalide.`],
				['info', '3 fichiers vérifiés : 1 conforme(s), 2 refusé(s).'],
			]);
			assert.strictEqual(exitCode, 1);
		});
	},

	'ne modifie aucun fichier (SPEC_NF_2)': () => {
		withFiles({ 'S20_Dom_Alberti.pla': ALBERTI, 'S20_Int_Gross.pla': GROSS_8H }, folder => {
			const files = fs.readdirSync(folder).map(name => path.join(folder, name));
			const before = files.map(file => fs.readFileSync(file));
			run(files);
			files.forEach((file, index) => assert.ok(fs.readFileSync(file).equals(before[index]), `${file} a été modifié`));
		});
	},
};
