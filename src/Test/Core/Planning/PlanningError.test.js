const assert = require('node:assert');
const PlanningError = require('../../../Core/Planning/PlanningError');

const gross = new PlanningError('S20_Int_Gross.pla', 'contenu invalide, fichier refusé', [
	{ line: 18, where: 'créneau 07h30', reason: 'texte « 8h » après la septième case', expected: 'rien après le dernier « ; »' },
	{ reason: 'le fichier compte 49 lignes au lieu de 50' },
]);

module.exports = {
	'garde le fichier, le résumé et les problèmes': () => {
		assert.ok(gross instanceof Error);
		assert.strictEqual(gross.name, 'PlanningError');
		assert.strictEqual(gross.file, 'S20_Int_Gross.pla');
		assert.strictEqual(gross.summary, 'contenu invalide, fichier refusé');
		assert.strictEqual(gross.problems.length, 2);
		assert.strictEqual(gross.problems[0].line, 18);
	},

	'le message donne le fichier, puis un problème par ligne': () => {
		assert.strictEqual(gross.message, [
			'S20_Int_Gross.pla : contenu invalide, fichier refusé.',
			'  ligne 18 (créneau 07h30) : texte « 8h » après la septième case. Attendu : rien après le dernier « ; ».',
			'  le fichier compte 49 lignes au lieu de 50.',
		].join('\n'));
	},

	'décrit un problème avec seulement ce qu\'on connaît': () => {
		assert.strictEqual(PlanningError.describe({ reason: 'le fichier est vide' }), 'le fichier est vide.');
		assert.strictEqual(PlanningError.describe({ line: 2, reason: 'jours manquants' }), 'ligne 2 : jours manquants.');
		assert.strictEqual(
			PlanningError.describe({ reason: 'le nom ne respecte pas le modèle', expected: 'S20_Dom_Alberti.pla' }),
			'le nom ne respecte pas le modèle. Attendu : S20_Dom_Alberti.pla.'
		);
	},

	'se lève et se rattrape comme une Error': () => {
		assert.throws(() => {
			throw new PlanningError('a.pla', 'nom de fichier invalide', [{ reason: 'x' }]);
		}, PlanningError);
	},
};
