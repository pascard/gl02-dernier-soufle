const assert = require('node:assert');
const ConflictDetector = require('../../Core/ConflictDetector');
const { row, memoryPlanning } = require('../helpers');

const NURSE = 'Infirmière (C. Gross)';
const AT_ALBERTI = 'M. Alberti (55 bis, rue Pinel, 99117 Tiloint)';
const AT_DURAND = 'B. Durand (3 rue Haute, 99117 Tiloint)';

// Plannings de la semaine 20. cells : { créneau: { jour: texte } }, par exemple { 13: { 0: NURSE } } pour lundi 06h30.
function rows(cells) {
	return Object.fromEntries(Object.entries(cells).map(([slot, days]) => [slot, row(days)]));
}
const alberti = (cells = {}) => memoryPlanning('S20_Dom_Alberti.pla', '### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint', rows(cells));
const durand = (cells = {}) => memoryPlanning('S20_Dom_Durand.pla', '### B. Durand -- 3 rue Haute, 99117 Tiloint', rows(cells));
const gross = (cells = {}) => memoryPlanning('S20_Int_Gross.pla', '### C. Gross -- Infirmière', rows(cells));

// Conflits sous forme de texte, plus faciles à comparer.
function detect(domiciles, intervenants) {
	const { conflicts, unverifiable } = ConflictDetector.detect(domiciles, intervenants);
	return { conflicts: conflicts.map(ConflictDetector.describe), unverifiable };
}

module.exports = {
	'aucun conflit quand domicile et intervenant se correspondent': () => {
		const result = detect(
			[alberti({ 13: { 0: NURSE }, 14: { 0: NURSE } })],
			[gross({ 13: { 0: AT_ALBERTI }, 14: { 0: AT_ALBERTI } })]
		);
		assert.deepStrictEqual(result, { conflicts: [], unverifiable: [] });
	},

	'compare noms et adresses sans la casse ni les espaces en trop': () => {
		const result = detect(
			[alberti({ 13: { 0: 'Infirmière (c. GROSS)' } })],
			[gross({ 13: { 0: 'm. alberti (55 BIS, rue Pinel,  99117 Tiloint)' } })]
		);
		assert.deepStrictEqual(result.conflicts, []);
	},

	'trouve un intervenant prévu dans deux domiciles en même temps': () => {
		const result = detect(
			[
				alberti({ 13: { 0: NURSE }, 14: { 0: NURSE }, 15: { 0: NURSE } }),
				durand({ 14: { 0: 'Toilette (C. Gross)' }, 15: { 0: 'Toilette (C. Gross)' }, 16: { 0: 'Toilette (C. Gross)' } }),
			],
			[]
		);
		assert.deepStrictEqual(result.conflicts, [
			'lundi 07h00-08h00, affectation simultanée : S20_Dom_Alberti.pla « Infirmière (C. Gross) », S20_Dom_Durand.pla « Toilette (C. Gross) »',
		]);
	},

	'trouve une intervention absente du planning de l\'intervenant': () => {
		const domicile = alberti({ 13: { 0: NURSE }, 14: { 0: NURSE } });
		const intervenant = gross();
		const { conflicts } = ConflictDetector.detect([domicile], [intervenant]);

		assert.strictEqual(conflicts.length, 1);
		assert.strictEqual(conflicts[0].type, ConflictDetector.UNMATCHED);
		assert.strictEqual(conflicts[0].day, 0);
		assert.strictEqual(conflicts[0].firstSlot, 13);
		assert.strictEqual(conflicts[0].lastSlot, 14);
		assert.deepStrictEqual(conflicts[0].plannings, [domicile, intervenant]);
		assert.deepStrictEqual(conflicts[0].cells, [NURSE, 'vide']);
		assert.strictEqual(
			ConflictDetector.describe(conflicts[0]),
			'lundi 06h30-07h30, sans correspondance : S20_Dom_Alberti.pla « Infirmière (C. Gross) », S20_Int_Gross.pla « vide »'
		);
	},

	'trouve une intervention absente du planning du domicile': () => {
		const result = detect([alberti()], [gross({ 20: { 1: AT_ALBERTI } })]);
		assert.deepStrictEqual(result.conflicts, [
			`mardi 10h00-10h30, sans correspondance : S20_Dom_Alberti.pla « vide », S20_Int_Gross.pla « ${AT_ALBERTI} »`,
		]);
	},

	'signale les deux domiciles quand l\'intervenant est ailleurs': () => {
		const result = detect([alberti({ 13: { 0: NURSE } }), durand()], [gross({ 13: { 0: AT_DURAND } })]);
		assert.deepStrictEqual(result.conflicts, [
			`lundi 06h30-07h00, sans correspondance : S20_Dom_Alberti.pla « ${NURSE} », S20_Int_Gross.pla « ${AT_DURAND} »`,
			`lundi 06h30-07h00, sans correspondance : S20_Dom_Durand.pla « vide », S20_Int_Gross.pla « ${AT_DURAND} »`,
		]);
	},

	'ne regroupe que les créneaux qui se suivent': () => {
		const result = detect([alberti({ 13: { 0: NURSE }, 15: { 0: NURSE } })], [gross()]);
		assert.deepStrictEqual(result.conflicts.map(conflict => conflict.slice(0, 17)), ['lundi 06h30-07h00', 'lundi 07h30-08h00']);
	},

	'trie les conflits par jour puis par heure': () => {
		const result = detect([alberti({ 20: { 3: NURSE }, 13: { 1: NURSE }, 30: { 1: NURSE } })], [gross()]);
		assert.deepStrictEqual(result.conflicts.map(conflict => conflict.slice(0, 17)), ['mardi 06h30-07h00', 'mardi 15h00-15h30', 'jeudi 10h00-10h30']);
	},

	'non vérifiable si le planning de l\'intervenant manque': () => {
		const result = detect(
			[alberti({ 13: { 0: 'Kiné (P. Leroy)' }, 14: { 0: 'Kiné (P. Leroy)' } }), durand({ 30: { 2: 'Kiné (p. leroy)' } })],
			[]
		);
		assert.deepStrictEqual(result, {
			conflicts: [],
			unverifiable: ['aucun planning d\'intervenant pour « P. Leroy », cité par M. Alberti, B. Durand : non vérifiable'],
		});
	},

	'non vérifiable si le domicile cité n\'a pas de planning, même nom mais autre adresse': () => {
		const result = detect([alberti()], [gross({ 13: { 0: 'M. Alberti (12 rue Basse, 99117 Tiloint)' } })]);
		assert.deepStrictEqual(result, {
			conflicts: [],
			unverifiable: ['aucun planning de domicile pour « M. Alberti (12 rue Basse, 99117 Tiloint) », cité par C. Gross : non vérifiable'],
		});
	},

	'SPEC_7 : trouve les événements importés pendant une intervention prévue chez un domicile': () => {
		const imported = gross({ 12: { 0: 'Formation (Lyon)' }, 13: { 0: 'Formation (Lyon)' }, 30: { 1: 'Cabinet (Tiloint)' } });
		const conflicts = ConflictDetector.detectBusy([
			alberti({ 13: { 0: NURSE }, 14: { 0: NURSE } }),
			durand({ 30: { 1: 'Toilette (c. GROSS)' }, 40: { 2: NURSE } }),
		], imported);
		assert.deepStrictEqual(conflicts.map(ConflictDetector.describe), [
			'lundi 06h30-07h00, intervenant déjà prévu : S20_Dom_Alberti.pla « Infirmière (C. Gross) », S20_Int_Gross.pla « Formation (Lyon) »',
			'mardi 15h00-15h30, intervenant déjà prévu : S20_Dom_Durand.pla « Toilette (c. GROSS) », S20_Int_Gross.pla « Cabinet (Tiloint) »',
		]);
	},

	'SPEC_7 : ignore les interventions des autres intervenants': () => {
		const imported = gross({ 13: { 0: 'Formation (Lyon)' } });
		assert.deepStrictEqual(ConflictDetector.detectBusy([alberti({ 13: { 0: 'Repas (Sodoxa)' } })], imported), []);
	},
};
