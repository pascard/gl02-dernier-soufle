const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const chartIntervenants = require('../../Endpoint/chart-intervenants');
const { plaText, row, withFiles, runEndpoint } = require('../helpers');

const TITLE = '### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint';
// Lundi : C. Gross deux fois (en majuscules la seconde) et Sodoxa, donc 2 intervenants. Mercredi : Sodoxa.
const ALBERTI = plaText(TITLE, {
	13: row({ 0: 'Infirmière (C. Gross)' }),
	24: row({ 0: 'Repas(Sodoxa)', 2: 'Repas(Sodoxa)' }),
	30: row({ 0: 'Soins (c. GROSS)' }),
});
const ALBERTI_SPRING = plaText(TITLE, { 20: row({ 1: 'Aide-soignante (A. Dupont)' }) });
const GROSS = plaText('### C. Gross -- Infirmière', { 13: row({ 0: 'M. Alberti (55 bis, rue Pinel, 99117 Tiloint)' }) });

// Lance chart-intervenants sur un dossier temporaire, le SVG étant écrit dans ce dossier.
// planningInterv est toujours présent, pour éviter l'avertissement « sous-dossier absent ».
function runOn(files, domicile, week, check) {
	return withFiles({ 'planningInterv/S20_Int_Gross.pla': GROSS, ...files }, async folder => {
		const svg = path.join(folder, 'intervenants.svg');
		check(await runEndpoint(chartIntervenants, { dir: folder, domicile, week, svg }), svg, folder);
	});
}

function firstLines(messages) {
	return messages.map(([level, text]) => [level, text.split('\n')[0]]);
}

module.exports = {
	'compte les intervenants différents de chaque jour, de lundi à dimanche': async () => {
		await runOn({ 'planningDom/S20_Dom_Alberti.pla': ALBERTI }, 'M. Alberti', 20, ({ messages, exitCode }, svg) => {
			assert.deepStrictEqual(messages, [['info', [
				'jour     → nombre d\'intervenants',
				'lundi    → 2',
				'mardi    → 0',
				'mercredi → 1',
				'jeudi    → 0',
				'vendredi → 0',
				'samedi   → 0',
				'dimanche → 0',
				`Graphique écrit dans ${svg}`,
			].join('\n')]]);
			assert.strictEqual(exitCode, undefined);
			assert.match(fs.readFileSync(svg, 'utf8'), /Intervenants par jour, M\. Alberti, semaine 20/);
		});
	},

	'prend le planning du domicile qui couvre la semaine': async () => {
		const files = { 'planningDom/S1_19_Dom_Alberti.pla': ALBERTI_SPRING, 'planningDom/S20_52_Dom_Alberti.pla': ALBERTI };
		await runOn(files, ' m.  alberti ', 5, ({ messages }) => {
			assert.deepStrictEqual(messages[0][1].split('\n').slice(1, 3), ['lundi    → 0', 'mardi    → 1']);
		});
	},

	'refuse un domicile inconnu en listant les domiciles disponibles': async () => {
		await runOn({ 'planningDom/S20_Dom_Alberti.pla': ALBERTI }, 'Mme Bernard', 20, ({ messages, exitCode }, svg, folder) => {
			assert.deepStrictEqual(messages, [['error', [
				`${folder} : domicile inconnu « Mme Bernard ».`,
				'  aucun planning de domicile à ce nom. Attendu : un de ces domiciles : M. Alberti.',
			].join('\n')]]);
			assert.strictEqual(exitCode, 1);
			assert.ok(!fs.existsSync(svg));
		});
	},

	'refuse une semaine que les plannings du domicile ne couvrent pas': async () => {
		const files = { 'planningDom/S1_19_Dom_Alberti.pla': ALBERTI_SPRING, 'planningDom/S20_Dom_Alberti.pla': ALBERTI };
		await runOn(files, 'M. Alberti', 30, ({ messages, exitCode }, svg, folder) => {
			assert.deepStrictEqual(messages, [['error', [
				`${folder} : aucun planning de « M. Alberti » pour la semaine 30.`,
				'  ses plannings couvrent : semaines 1 à 19 (S1_19_Dom_Alberti.pla), semaine 20 (S20_Dom_Alberti.pla). Attendu : une de ces semaines.',
			].join('\n')]]);
			assert.strictEqual(exitCode, 1);
			assert.ok(!fs.existsSync(svg));
		});
	},

	'affiche les erreurs SPEC_1 d\'un planning non conforme et ne trace rien': async () => {
		await runOn({ 'planningDom/S20_Dom_Alberti.pla': `${ALBERTI}8h` }, 'M. Alberti', 20, ({ messages, exitCode }, svg, folder) => {
			assert.deepStrictEqual(firstLines(messages), [
				['warn', `ignoré : ${path.join(folder, 'planningDom', 'S20_Dom_Alberti.pla')} : contenu invalide, fichier refusé.`],
				['error', `${folder} : domicile inconnu « M. Alberti ».`],
			]);
			assert.strictEqual(exitCode, 1);
			assert.ok(!fs.existsSync(svg));
		});
	},

	'prévient quand plusieurs plannings du domicile couvrent la semaine': async () => {
		const files = { 'planningDom/S20_Dom_Alberti.pla': ALBERTI, 'planningDom/S1_52_Dom_Alberti.pla': ALBERTI_SPRING };
		await runOn(files, 'M. Alberti', 20, ({ messages }) => {
			assert.deepStrictEqual(messages[0], ['warn', 'plusieurs plannings de « M. Alberti » couvrent la semaine 20 (S1_52_Dom_Alberti.pla, S20_Dom_Alberti.pla) : seul le premier est utilisé.']);
			assert.deepStrictEqual(messages[1][1].split('\n')[2], 'mardi    → 1'); // S1_52, premier par ordre de nom
		});
	},

	'dit quand le fichier SVG ne peut pas être écrit': async () => {
		await withFiles({ 'planningDom/S20_Dom_Alberti.pla': ALBERTI, 'planningInterv/S20_Int_Gross.pla': GROSS }, async folder => {
			const svg = path.join(folder, 'absent', 'intervenants.svg');
			const { messages, exitCode } = await runEndpoint(chartIntervenants, { dir: folder, domicile: 'M. Alberti', week: 20, svg });
			assert.deepStrictEqual(firstLines(messages), [['error', `${svg} : impossible d'écrire le fichier SVG.`]]);
			assert.strictEqual(exitCode, 1);
		});
	},
};
