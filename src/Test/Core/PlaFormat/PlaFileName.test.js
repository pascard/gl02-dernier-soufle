const assert = require('node:assert');
const PlaFileName = require('../../../Core/PlaFormat/PlaFileName');
const PlanningError = require('../../../Core/Planning/PlanningError');

module.exports = {
	'lit un planning de domicile sur une semaine': () => {
		const file = PlaFileName.parse('S20_Dom_Alberti.pla');
		assert.strictEqual(file.type, 'Dom');
		assert.strictEqual(file.firstWeek, 20);
		assert.strictEqual(file.lastWeek, 20);
		assert.strictEqual(file.name, 'Alberti');
		assert.ok(file.isDomicile());
	},

	'lit un planning d\'intervenant sur plusieurs semaines': () => {
		const file = PlaFileName.parse('S1_19_Int_Gross.pla');
		assert.strictEqual(file.type, 'Int');
		assert.strictEqual(file.firstWeek, 1);
		assert.strictEqual(file.lastWeek, 19);
		assert.strictEqual(file.name, 'Gross');
		assert.ok(!file.isDomicile());
	},

	'ignore le dossier du fichier': () => {
		const file = PlaFileName.parse('plannings/planningDom/S20_Dom_Alberti.pla');
		assert.strictEqual(file.name, 'Alberti');
	},

	'accepte les chiffres et les tirets dans le nom': () => {
		assert.strictEqual(PlaFileName.parse('S20_Dom_Le-Gall2.pla').name, 'Le-Gall2');
	},

	'ne tient pas compte de la casse de S, Dom, Int et .pla': () => {
		const file = PlaFileName.parse('s20_dom_Alberti.PLA');
		assert.strictEqual(file.type, 'Dom');
		assert.strictEqual(file.toString(), 'S20_Dom_Alberti.pla');
	},

	'refuse un nom qui ne respecte pas le modèle': () => {
		const invalidNames = [
			'S20_Alberti.pla',        // type manquant
			'S20_Ext_Alberti.pla',    // type inconnu
			'S20_Dom_Alberti.txt',    // mauvaise extension
			'20_Dom_Alberti.pla',     // S manquant
			'S100_Dom_Alberti.pla',   // semaine sur trois chiffres
			'S20_Dom_.pla',           // nom vide
			'S20_Dom_Lefèvre.pla',    // accent interdit dans le nom
			'S20_Dom_Le Gall.pla',    // espace interdit dans le nom
		];
		for (const name of invalidNames) {
			assert.throws(() => PlaFileName.parse(name), /Attendu : S<semaine>\[_<semaine>\]_<Dom\|Int>_<nom>\.pla/, `${name} aurait dû être refusé`);
		}
	},

	'refuse une semaine hors de 1 à 53': () => {
		assert.throws(() => PlaFileName.parse('S0_Dom_Alberti.pla'), /semaine 0 n'existe pas/);
		assert.throws(() => PlaFileName.parse('S54_Dom_Alberti.pla'), /semaine 54 n'existe pas/);
		assert.throws(() => PlaFileName.parse('S1_54_Int_Gross.pla'), /semaine 54 n'existe pas/);
	},

	'refuse une semaine de début après la semaine de fin': () => {
		assert.throws(() => PlaFileName.parse('S30_20_Int_Gross.pla'), /début \(30\) est après la semaine de fin \(20\)/);
	},

	'lève une PlanningError qui cite le fichier': () => {
		assert.throws(() => PlaFileName.parse('plannings/mauvais.pla'), error => {
			assert.ok(error instanceof PlanningError);
			assert.strictEqual(error.file, 'plannings/mauvais.pla');
			assert.match(error.message, /^plannings\/mauvais\.pla : nom de fichier invalide\.\n {2}le nom ne respecte pas le modèle\. Attendu : /);
			return true;
		});
	},

	'sait si une semaine est couverte': () => {
		const file = PlaFileName.parse('S21_52_Int_Gross.pla');
		assert.ok(file.covers(21));
		assert.ok(file.covers(30));
		assert.ok(file.covers(52));
		assert.ok(!file.covers(20));
		assert.ok(!file.covers(53));
	},

	'décrit ses semaines pour les messages': () => {
		assert.strictEqual(PlaFileName.parse('S20_Dom_Alberti.pla').describeWeeks(), 'semaine 20');
		assert.strictEqual(PlaFileName.parse('S21_52_Int_Gross.pla').describeWeeks(), 'semaines 21 à 52');
	},

	'redonne le nom du fichier': () => {
		assert.strictEqual(PlaFileName.parse('S20_Dom_Alberti.pla').toString(), 'S20_Dom_Alberti.pla');
		assert.strictEqual(PlaFileName.parse('S1_19_Int_Gross.pla').toString(), 'S1_19_Int_Gross.pla');
	},

	'nomme le planning créé à l\'import (SPEC_7)': () => {
		assert.strictEqual(PlaFileName.forIntervenant(45, 'C. Gross').toString(), 'S45_Int_Gross.pla');
		assert.strictEqual(PlaFileName.forIntervenant(45, 'Gross').toString(), 'S45_Int_Gross.pla');
		assert.strictEqual(PlaFileName.forIntervenant(3, '  Jean   Lefèvre ').toString(), 'S3_Int_Lefevre.pla');
	},

	'refuse de nommer un planning sans nom ou avec une semaine invalide': () => {
		assert.throws(() => PlaFileName.forIntervenant(45, '***'), error => {
			assert.ok(error instanceof PlanningError);
			assert.match(error.message, /^S45_Int_<nom>\.pla : impossible de nommer le planning de l'intervenant\.\n {2}le nom « \*\*\* » ne contient aucune lettre utilisable\./);
			return true;
		});
		assert.throws(() => PlaFileName.forIntervenant(45, '   '), /aucune lettre utilisable/);
		assert.throws(() => PlaFileName.forIntervenant(54, 'Gross'), /semaine 54 n'existe pas/);
	},
};
