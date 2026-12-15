const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Planning = require('../Core/Planning/Planning');
const PlanningError = require('../Core/Planning/PlanningError');

const DAYS_LINE = 'lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche';
const EMPTY_ROW = 'vide;'.repeat(7);

// Texte d'un .pla vide, avec une ligne remplie si besoin. lines[slot + 2] est le créneau "slot".
function plaText(title, slot, row) {
	const lines = [title, DAYS_LINE, ...Array(48).fill(EMPTY_ROW)];
	if (slot !== undefined) {
		lines[slot + 2] = row;
	}
	return lines.join('\r\n');
}

// Écrit le fichier dans un dossier temporaire, lance le test, puis supprime le dossier.
function withFile(fileName, text, test) {
	const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dernier-soufle-'));
	try {
		const file = path.join(folder, fileName);
		fs.writeFileSync(file, text, 'utf8');
		test(file, folder);
	} finally {
		fs.rmSync(folder, { recursive: true, force: true });
	}
}

function refusal(file) {
	try {
		Planning.load(file);
	} catch (error) {
		assert.ok(error instanceof PlanningError);
		return error;
	}
	assert.fail(`${file} aurait dû être refusé`);
}

const ALBERTI = plaText('### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint', 13, 'Infirmière (C. Gross);vide;Repas(Sodoxa);vide;vide;vide;vide;');
const GROSS = plaText('### C. Gross -- Infirmière', 13, 'M. Alberti (55 bis, rue Pinel, 99117 Tiloint);vide;vide;vide;vide;vide;vide;');

module.exports = {
	'charge un planning de domicile': () => {
		withFile('S20_Dom_Alberti.pla', ALBERTI, file => {
			const planning = Planning.load(file);
			assert.strictEqual(planning.path, file);
			assert.strictEqual(planning.type, 'Dom');
			assert.ok(planning.isDomicile());
			assert.strictEqual(planning.name, 'M. Alberti');
			assert.strictEqual(planning.detail, '55 bis, rue Pinel, 99117 Tiloint');
			assert.ok(planning.covers(20));
			assert.ok(!planning.covers(21));
		});
	},

	'charge un planning d\'intervenant sur plusieurs semaines': () => {
		withFile('S1_19_Int_Gross.pla', GROSS, file => {
			const planning = Planning.load(file);
			assert.strictEqual(planning.type, 'Int');
			assert.ok(!planning.isDomicile());
			assert.strictEqual(planning.name, 'C. Gross');
			assert.strictEqual(planning.detail, 'Infirmière');
			assert.ok(planning.covers(1) && planning.covers(19));
		});
	},

	'donne une case par jour et par créneau': () => {
		withFile('S20_Dom_Alberti.pla', ALBERTI, file => {
			const planning = Planning.load(file);
			assert.strictEqual(planning.cell(0, 13), 'Infirmière (C. Gross)'); // lundi 06h30
			assert.strictEqual(planning.cell(2, 13), 'Repas(Sodoxa)');         // mercredi 06h30
			assert.strictEqual(planning.cell(1, 13), 'vide');
			assert.strictEqual(planning.cell(6, 47), 'vide');                  // dimanche 23h30
		});
	},

	'refuse un fichier introuvable en donnant le chemin': () => {
		const error = refusal('plannings/S20_Dom_Absent.pla');
		assert.strictEqual(error.file, 'plannings/S20_Dom_Absent.pla');
		assert.match(error.message, /^plannings\/S20_Dom_Absent\.pla : fichier introuvable ou illisible\.\n {2}ce fichier n'existe pas/);
	},

	'refuse un dossier à la place d\'un fichier': () => {
		withFile('S20_Dom_Alberti.pla', ALBERTI, (file, folder) => {
			assert.match(refusal(folder).message, /fichier introuvable ou illisible\.\n {2}lecture impossible \(EISDIR\)/);
		});
	},

	'refuse un nom invalide, même si le contenu est bon': () => {
		withFile('Alberti.pla', ALBERTI, file => {
			assert.strictEqual(refusal(file).summary, 'nom de fichier invalide');
		});
	},

	'refuse un contenu invalide en donnant le chemin': () => {
		withFile('S20_Int_Gross.pla', plaText('### C. Gross -- Infirmière', 15, EMPTY_ROW + '8h'), file => {
			const error = refusal(file);
			assert.strictEqual(error.file, file);
			assert.strictEqual(error.summary, 'contenu invalide, fichier refusé');
			assert.strictEqual(error.problems[0].line, 18);
		});
	},

	'vérifie le contenu selon le type donné par le nom': () => {
		// "M. Alberti(55 rue Pinel)" est une prestation valide, mais un bénéficiaire exige une espace.
		const text = plaText('### C. Gross -- Infirmière', 0, 'M. Alberti(55 rue Pinel);vide;vide;vide;vide;vide;vide;');
		withFile('S20_Dom_Gross.pla', text, file => assert.doesNotThrow(() => Planning.load(file)));
		withFile('S20_Int_Gross.pla', text, file => assert.strictEqual(refusal(file).problems[0].line, 3));
	},

	'ne modifie pas le fichier lu (SPEC_NF_2)': () => {
		withFile('S20_Dom_Alberti.pla', ALBERTI, file => {
			const before = fs.readFileSync(file);
			Planning.load(file);
			assert.ok(fs.readFileSync(file).equals(before));
		});
	},
};
