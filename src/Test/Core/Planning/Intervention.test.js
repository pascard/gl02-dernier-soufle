const assert = require('node:assert');
const Intervention = require('../../../Core/Planning/Intervention');

const nurse = new Intervention(0, 13, 13, 'Infirmière (C. Gross)');          // lundi 06h30-07h00
const meal = new Intervention(2, 24, 26, 'Repas(Sodoxa)');                   // mercredi 12h00-13h30
const visit = new Intervention(6, 46, 47, 'M. Alberti (55 bis, rue Pinel, 99117 Tiloint)'); // dimanche 23h00-24h00

module.exports = {
	'donne le nom du jour': () => {
		assert.strictEqual(nurse.dayName(), 'lundi');
		assert.strictEqual(meal.dayName(), 'mercredi');
		assert.strictEqual(visit.dayName(), 'dimanche');
	},

	'donne l\'heure de début et de fin': () => {
		assert.strictEqual(nurse.start(), '06h30');
		assert.strictEqual(nurse.end(), '07h00');
		assert.strictEqual(meal.start(), '12h00');
		assert.strictEqual(meal.end(), '13h30');
		assert.strictEqual(new Intervention(0, 0, 0, 'x (y)').start(), '00h00');
	},

	'finit à 24h00 si elle occupe le dernier créneau': () => {
		assert.strictEqual(visit.start(), '23h00');
		assert.strictEqual(visit.end(), '24h00');
	},

	'sépare le texte avant et entre les parenthèses': () => {
		assert.strictEqual(nurse.label(), 'Infirmière');
		assert.strictEqual(nurse.inside(), 'C. Gross');
		assert.strictEqual(meal.label(), 'Repas');
		assert.strictEqual(meal.inside(), 'Sodoxa');
		assert.strictEqual(visit.label(), 'M. Alberti');
		assert.strictEqual(visit.inside(), '55 bis, rue Pinel, 99117 Tiloint');
	},

	's\'affiche comme dans SPEC_2': () => {
		assert.strictEqual(nurse.toString(), '06h30-07h00 Infirmière (C. Gross)');
		assert.strictEqual(String(meal), '12h00-13h30 Repas(Sodoxa)');
	},

	'compare les noms sans la casse ni les espaces en trop': () => {
		assert.strictEqual(Intervention.normalize('C. Gross'), 'c. gross');
		assert.strictEqual(Intervention.normalize('  c.   GROSS '), 'c. gross');
		assert.notStrictEqual(Intervention.normalize('C. Gross'), Intervention.normalize('C. Grosse'));
	},
};
