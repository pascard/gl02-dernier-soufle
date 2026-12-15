const assert = require('node:assert');
const PlaFileContent = require('../../../Core/PlaFormat/PlaFileContent');
const PlanningError = require('../../../Core/Planning/PlanningError');

const DOM_TITLE = '### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint';
const INT_TITLE = '### C. Gross -- Infirmière';
const DAYS_LINE = 'lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche';
const EMPTY_ROW = 'vide;'.repeat(7);

// Les 50 lignes d'un planning vide. lines[slot + 2] est le créneau "slot".
function planningLines(title) {
	return [title, DAYS_LINE, ...Array(48).fill(EMPTY_ROW)];
}

function crlf(lines) {
	return lines.join('\r\n');
}

// Les problèmes trouvés, écrits comme dans le message d'erreur.
function errorsOf(text, type) {
	try {
		PlaFileContent.parse(text, type);
	} catch (error) {
		assert.ok(error instanceof PlanningError);
		return error.problems.map(PlanningError.describe);
	}
	assert.fail('le contenu aurait dû être refusé');
}

module.exports = {
	'lit un planning de domicile': () => {
		const lines = planningLines(DOM_TITLE);
		lines[15] = 'Infirmière (C. Gross);vide;Repas(Sodoxa);vide;vide;vide;vide;'; // créneau 06h30

		const content = PlaFileContent.parse(crlf(lines), 'Dom');
		assert.strictEqual(content.type, 'Dom');
		assert.strictEqual(content.name, 'M. Alberti');
		assert.strictEqual(content.detail, '55 bis, rue Pinel, 99117 Tiloint');
		assert.strictEqual(content.cells.length, 48);
		assert.strictEqual(content.cells[13].length, 7);
		assert.strictEqual(content.cells[13][0], 'Infirmière (C. Gross)');
		assert.strictEqual(content.cells[13][2], 'Repas(Sodoxa)');
		assert.strictEqual(content.cells[0][0], 'vide');
	},

	'lit un planning d\'intervenant': () => {
		const lines = planningLines(INT_TITLE);
		lines[20] = 'vide;M. Alberti (55 bis, rue Pinel, 99117 Tiloint);vide;vide;vide;vide;vide;';

		const content = PlaFileContent.parse(crlf(lines), 'Int');
		assert.strictEqual(content.name, 'C. Gross');
		assert.strictEqual(content.detail, 'Infirmière');
		assert.strictEqual(content.cells[18][1], 'M. Alberti (55 bis, rue Pinel, 99117 Tiloint)');
	},

	'accepte un CRLF après la dernière ligne': () => {
		assert.doesNotThrow(() => PlaFileContent.parse(crlf(planningLines(DOM_TITLE)) + '\r\n', 'Dom'));
	},

	'accepte « vide » sans tenir compte de la casse': () => {
		const lines = planningLines(DOM_TITLE);
		lines[2] = 'Vide;VIDE;vide;vide;vide;vide;vide;';
		assert.doesNotThrow(() => PlaFileContent.parse(crlf(lines), 'Dom'));
	},

	'coupe le titre au premier « -- »': () => {
		const content = PlaFileContent.parse(crlf(planningLines('### M. Alberti -- 3 rue -- bâtiment B')), 'Dom');
		assert.strictEqual(content.name, 'M. Alberti');
		assert.strictEqual(content.detail, '3 rue -- bâtiment B');
	},

	'refuse S20_Int_Gross.pla à la ligne 18, comme le demande le sujet': () => {
		const lines = planningLines(INT_TITLE);
		lines[17] = EMPTY_ROW + '8h';
		assert.throws(
			() => PlaFileContent.parse(crlf(lines), 'Int', 'S20_Int_Gross.pla'),
			/S20_Int_Gross\.pla : contenu invalide, fichier refusé\.\n {2}ligne 18 \(créneau 07h30\) : texte « 8h » après la septième case/
		);
	},

	'refuse un fichier qui n\'a pas 50 lignes': () => {
		const missing = planningLines(DOM_TITLE).slice(0, 49);
		assert.match(errorsOf(crlf(missing), 'Dom')[0], /49 lignes au lieu de 50/);

		const extra = [...planningLines(DOM_TITLE), EMPTY_ROW];
		assert.match(errorsOf(crlf(extra), 'Dom')[0], /51 lignes au lieu de 50/);

		assert.match(errorsOf('', 'Dom')[0], /0 lignes au lieu de 50/);
	},

	'refuse un titre invalide': () => {
		const invalidTitles = [
			'## M. Alberti -- 55 rue Pinel',  // "###" manquant
			'### M. Alberti - 55 rue Pinel',  // séparateur " -- " manquant
			'### M. Alberti -- ',             // adresse vide
			'###  -- 55 rue Pinel',           // nom vide
			'### M.  Alberti -- 55 rue Pinel', // deux espaces dans le nom
			'### M. (Alberti) -- 55 rue Pinel', // parenthèses dans le nom
		];
		for (const title of invalidTitles) {
			assert.match(errorsOf(crlf(planningLines(title)), 'Dom')[0], /^ligne 1 : titre/, title);
		}
	},

	'n\'accepte deux espaces de suite que dans une adresse': () => {
		const title = '### C. Gross -- Infirmière  diplômée';
		assert.doesNotThrow(() => PlaFileContent.parse(crlf(planningLines(title)), 'Dom'));
		assert.match(errorsOf(crlf(planningLines(title)), 'Int')[0], /^ligne 1 : titre/);
	},

	'refuse une ligne des jours différente': () => {
		const lines = planningLines(DOM_TITLE);
		lines[1] = 'lundi;mardi;mercredi;jeudi;vendredi;samedi';
		assert.match(errorsOf(crlf(lines), 'Dom')[0], /^ligne 2 : /);
	},

	'refuse une ligne qui n\'a pas 7 cases': () => {
		const lines = planningLines(DOM_TITLE);
		lines[2] = 'vide;'.repeat(6);
		lines[3] = 'vide;'.repeat(8);
		const errors = errorsOf(crlf(lines), 'Dom');
		assert.match(errors[0], /^ligne 3 \(créneau 00h00\) : 6 case\(s\)/);
		assert.match(errors[1], /^ligne 4 \(créneau 00h30\) : 8 case\(s\)/);
	},

	'refuse une case de domicile invalide': () => {
		const invalidCells = ['Infirmière', '', 'Infirmière (C. Gross', 'Infirmière (C. Gross) ', '(C. Gross)'];
		for (const cell of invalidCells) {
			const lines = planningLines(DOM_TITLE);
			lines[4] = `vide;${cell};vide;vide;vide;vide;vide;`;
			assert.match(errorsOf(crlf(lines), 'Dom')[0], /^ligne 5 \(créneau 01h00, mardi\) : case « .* » invalide/, cell);
		}
	},

	'exige un espace avant la parenthèse dans un planning d\'intervenant': () => {
		const lines = planningLines(INT_TITLE);
		lines[2] = 'M. Alberti(55 rue Pinel);vide;vide;vide;vide;vide;vide;';
		assert.match(errorsOf(crlf(lines), 'Int')[0], /lundi\) : case « M\. Alberti\(55 rue Pinel\) » invalide/);
	},

	'refuse les fins de ligne LF': () => {
		assert.match(errorsOf(planningLines(DOM_TITLE).join('\n'), 'Dom')[0], /^ligne 1 : la ligne se termine par LF seul/);
	},

	'donne toutes les erreurs du fichier d\'un coup': () => {
		const lines = planningLines(DOM_TITLE);
		lines[1] = 'lundi';
		lines[10] = EMPTY_ROW + 'x';
		lines[30] = 'vide;vide;vide;vide;vide;vide;Repas;';
		assert.strictEqual(errorsOf(crlf(lines), 'Dom').length, 3);
	},

	'réécrit le fichier à l\'identique': () => {
		const lines = planningLines(DOM_TITLE);
		lines[15] = 'Infirmière (C. Gross);vide;Repas(Sodoxa);vide;vide;vide;vide;';
		const text = crlf(lines);
		assert.strictEqual(PlaFileContent.parse(text, 'Dom').toString(), text);
	},

	'crée un planning vide pour l\'import (SPEC_7)': () => {
		const content = PlaFileContent.empty('Int', 'C. Gross', 'Infirmière');
		assert.strictEqual(content.toString(), crlf(planningLines(INT_TITLE)));
		assert.doesNotThrow(() => PlaFileContent.parse(content.toString(), 'Int'));
	},
};
