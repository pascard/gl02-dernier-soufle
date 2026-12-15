const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const Planning = require('../../../Core/Planning/Planning');
const PlaFileName = require('../../../Core/PlaFormat/PlaFileName');
const PlaFileContent = require('../../../Core/PlaFormat/PlaFileContent');
const PlanningError = require('../../../Core/Planning/PlanningError');
const { EMPTY_ROW, plaText, row, withFiles } = require('../../helpers');

// Planning de domicile construit en mémoire, sans fichier sur le disque.
function domicile(rows) {
	const text = plaText('### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint', rows);
	return new Planning('S20_Dom_Alberti.pla', PlaFileName.parse('S20_Dom_Alberti.pla'), PlaFileContent.parse(text, 'Dom'));
}

// Écrit un seul fichier dans un dossier temporaire et donne son chemin au test.
function withFile(fileName, text, test) {
	withFiles({ [fileName]: text }, folder => test(path.join(folder, fileName), folder));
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

const ALBERTI = plaText('### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint', { 13: 'Infirmière (C. Gross);vide;Repas(Sodoxa);vide;vide;vide;vide;' });
const GROSS = plaText('### C. Gross -- Infirmière', { 13: 'M. Alberti (55 bis, rue Pinel, 99117 Tiloint);vide;vide;vide;vide;vide;vide;' });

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
		withFile('S20_Int_Gross.pla', plaText('### C. Gross -- Infirmière', { 15: EMPTY_ROW + '8h' }), file => {
			const error = refusal(file);
			assert.strictEqual(error.file, file);
			assert.strictEqual(error.summary, 'contenu invalide, fichier refusé');
			assert.strictEqual(error.problems[0].line, 18);
		});
	},

	'vérifie le contenu selon le type donné par le nom': () => {
		// "M. Alberti(55 rue Pinel)" est une prestation valide, mais un bénéficiaire exige une espace.
		const text = plaText('### C. Gross -- Infirmière', { 0: 'M. Alberti(55 rue Pinel);vide;vide;vide;vide;vide;vide;' });
		withFile('S20_Dom_Gross.pla', text, file => assert.doesNotThrow(() => Planning.load(file)));
		withFile('S20_Int_Gross.pla', text, file => assert.strictEqual(refusal(file).problems[0].line, 3));
	},

	'regroupe les cases identiques qui se suivent en une intervention': () => {
		const interventions = domicile({
			13: row({ 0: 'Infirmière (C. Gross)' }),
			14: row({ 0: 'Infirmière (C. Gross)' }),
			15: row({ 0: 'Infirmière (C. Gross)' }),
		}).interventions();

		assert.strictEqual(interventions.length, 1);
		assert.strictEqual(interventions[0].day, 0);
		assert.strictEqual(interventions[0].firstSlot, 13);
		assert.strictEqual(interventions[0].lastSlot, 15);
		assert.strictEqual(interventions[0].toString(), '06h30-08h00 Infirmière (C. Gross)');
	},

	'sépare deux contenus différents qui se suivent': () => {
		const interventions = domicile({
			13: row({ 0: 'Infirmière (C. Gross)' }),
			14: row({ 0: 'Repas(Sodoxa)' }),
		}).interventions();
		assert.deepStrictEqual(interventions.map(String), ['06h30-07h00 Infirmière (C. Gross)', '07h00-07h30 Repas(Sodoxa)']);
	},

	'sépare le même contenu s\'il y a une case vide entre les deux': () => {
		const interventions = domicile({
			13: row({ 0: 'Infirmière (C. Gross)' }),
			15: row({ 0: 'Infirmière (C. Gross)' }),
		}).interventions();
		assert.deepStrictEqual(interventions.map(String), ['06h30-07h00 Infirmière (C. Gross)', '07h30-08h00 Infirmière (C. Gross)']);
	},

	'ne regroupe pas deux jours différents': () => {
		const interventions = domicile({
			47: row({ 0: 'Garde (C. Gross)' }),
			0: row({ 1: 'Garde (C. Gross)' }),
		}).interventions();
		assert.deepStrictEqual(interventions.map(i => `${i.dayName()} ${i}`), [
			'lundi 23h30-24h00 Garde (C. Gross)',
			'mardi 00h00-00h30 Garde (C. Gross)',
		]);
	},

	'trie par jour puis par heure, et ignore les cases vides': () => {
		const interventions = domicile({
			2: row({ 0: 'VIDE', 6: 'Ménage (B. Durand)' }),
			20: row({ 3: 'Repas(Sodoxa)', 0: 'Infirmière (C. Gross)' }),
			5: row({ 3: 'Toilette (A. Martin)' }),
		}).interventions();
		assert.deepStrictEqual(interventions.map(i => `${i.dayName()} ${i}`), [
			'lundi 10h00-10h30 Infirmière (C. Gross)',
			'jeudi 02h30-03h00 Toilette (A. Martin)',
			'jeudi 10h00-10h30 Repas(Sodoxa)',
			'dimanche 01h00-01h30 Ménage (B. Durand)',
		]);
	},

	'n\'a aucune intervention si toutes les cases sont vides': () => {
		assert.deepStrictEqual(domicile({}).interventions(), []);
	},

	'écrit un planning qui se relit à l\'identique': () => {
		withFiles({}, folder => {
			const file = path.join(folder, 'S20_Dom_Alberti.pla');
			const planning = domicile({ 13: 'Infirmière (C. Gross);vide;vide;vide;vide;vide;vide;' });
			new Planning(file, planning.fileName, planning.content).save();
			assert.strictEqual(fs.readFileSync(file, 'utf8'), planning.content.toString());
			assert.deepStrictEqual(Planning.load(file).interventions().map(String), ['06h30-07h00 Infirmière (C. Gross)']);
		});
	},

	'ne remplace jamais un fichier existant, et dit pourquoi l\'écriture échoue': () => {
		withFile('S20_Dom_Alberti.pla', ALBERTI, file => {
			const planning = domicile({});
			assert.throws(() => new Planning(file, planning.fileName, planning.content).save(), error => {
				assert.ok(error instanceof PlanningError);
				assert.match(error.message, /impossible d'écrire le planning\.\n {2}ce fichier existe déjà et n'est pas remplacé\./);
				return true;
			});
			assert.strictEqual(fs.readFileSync(file, 'utf8'), ALBERTI);

			const absent = path.join(path.dirname(file), 'absent', 'S20_Dom_Alberti.pla');
			assert.throws(() => new Planning(absent, planning.fileName, planning.content).save(), /écriture refusée \(ENOENT\)/);
		});
	},

	'ne modifie pas le fichier lu (SPEC_NF_2)': () => {
		withFile('S20_Dom_Alberti.pla', ALBERTI, file => {
			const before = fs.readFileSync(file);
			Planning.load(file);
			assert.ok(fs.readFileSync(file).equals(before));
		});
	},
};
