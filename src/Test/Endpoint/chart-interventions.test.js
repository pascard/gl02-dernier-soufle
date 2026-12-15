const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const chartInterventions = require('../../Endpoint/chart-interventions');
const { plaText, row, withFiles, runEndpoint } = require('../helpers');

// 2 interventions par semaine chez Alberti, 1 chez Carpentier.
const ALBERTI = plaText('### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint', { 13: row({ 0: 'Infirmière (C. Gross)' }), 24: row({ 2: 'Repas(Sodoxa)' }) });
const CARPENTIER = plaText('### M. Carpentier -- 12, avenue des Tilleuls, 99117 Tiloint', { 20: row({ 4: 'Aide-soignante (A. Dupont)' }) });
const GROSS = plaText('### C. Gross -- Infirmière', { 13: row({ 0: 'M. Alberti (55 bis, rue Pinel, 99117 Tiloint)' }) });

const FOLDER = {
	'planningDom/S20_Dom_Alberti.pla': ALBERTI,
	'planningDom/S1_19_Dom_Carpentier.pla': CARPENTIER,
	'planningInterv/S20_Int_Gross.pla': GROSS,
};

// Lance chart-interventions sur un dossier temporaire, le SVG étant écrit dans ce dossier.
function runOn(files, args, options, check) {
	return withFiles(files, async folder => {
		const svg = path.join(folder, 'interventions.svg');
		check(await runEndpoint(chartInterventions, { dir: folder, svg, ...args }, options), svg, folder);
	});
}

function firstLines(messages) {
	return messages.map(([level, text]) => [level, text.split('\n')[0]]);
}

module.exports = {
	'compte les interventions des plannings de domicile, semaine par semaine': async () => {
		await runOn(FOLDER, { from: 19, to: 21 }, {}, ({ messages, exitCode }, svg) => {
			assert.deepStrictEqual(messages, [
				['warn', 'semaine 21 : aucun planning de domicile, la barre est à zéro.'],
				['info', [
					'semaine → nombre d\'interventions',
					'19      → 1',
					'20      → 2',
					'21      → 0',
					`Graphique écrit dans ${svg}`,
				].join('\n')],
			]);
			assert.strictEqual(exitCode, undefined);
			const written = fs.readFileSync(svg, 'utf8');
			assert.match(written, /^<svg /);
			assert.match(written, /Interventions par semaine, tous les domiciles/);
		});
	},

	'se limite au domicile demandé, sans tenir compte de la casse ni des espaces': async () => {
		await runOn(FOLDER, { from: 19, to: 20 }, { domicile: '  m.  ALBERTI ' }, ({ messages }, svg) => {
			assert.deepStrictEqual(messages.map(([, text]) => text.split('\n').slice(1, 3)), [[], ['19      → 0', '20      → 2']]);
			assert.match(fs.readFileSync(svg, 'utf8'), /Interventions par semaine, M\. Alberti/);
		});
	},

	'refuse un domicile inconnu en listant les domiciles disponibles': async () => {
		await runOn(FOLDER, { from: 19, to: 20 }, { domicile: 'Mme Bernard' }, ({ messages, exitCode }, svg, folder) => {
			assert.deepStrictEqual(messages, [['error', [
				`${folder} : domicile inconnu « Mme Bernard ».`,
				'  aucun planning de domicile à ce nom. Attendu : un de ces domiciles : M. Alberti, M. Carpentier.',
			].join('\n')]]);
			assert.strictEqual(exitCode, 1);
			assert.ok(!fs.existsSync(svg));
		});
	},

	'ignore les plannings non conformes et prévient que les totaux sont partiels': async () => {
		const files = { ...FOLDER, 'planningDom/S20_Dom_Bernard.pla': `${ALBERTI}8h` };
		await runOn(files, { from: 20, to: 20 }, {}, ({ messages, exitCode }, svg, folder) => {
			assert.deepStrictEqual(firstLines(messages), [
				['warn', `ignoré : ${path.join(folder, 'planningDom', 'S20_Dom_Bernard.pla')} : contenu invalide, fichier refusé.`],
				['warn', 'des plannings de domicile sont ignorés : les totaux sont partiels.'],
				['info', 'semaine → nombre d\'interventions'],
			]);
			assert.strictEqual(exitCode, undefined);
		});
	},

	'un planning d\'intervenant ignoré ne rend pas les totaux partiels': async () => {
		const files = { ...FOLDER, 'planningInterv/S20_Int_Gross.pla': `${GROSS}8h` };
		await runOn(files, { from: 20, to: 20 }, {}, ({ messages }) => {
			assert.deepStrictEqual(firstLines(messages).map(([level]) => level), ['warn', 'info']);
		});
	},

	'refuse une période dont le début est après la fin': async () => {
		await runOn(FOLDER, { from: 21, to: 20 }, {}, ({ messages, exitCode }, svg) => {
			assert.deepStrictEqual(messages, [['error', 'période invalide : la semaine de début (21) est après la semaine de fin (20).']]);
			assert.strictEqual(exitCode, 1);
			assert.ok(!fs.existsSync(svg));
		});
	},

	'dit quand le fichier SVG ne peut pas être écrit': async () => {
		await withFiles(FOLDER, async folder => {
			const svg = path.join(folder, 'absent', 'interventions.svg');
			const { messages, exitCode } = await runEndpoint(chartInterventions, { dir: folder, from: 20, to: 20, svg });
			assert.deepStrictEqual(firstLines(messages), [['error', `${svg} : impossible d'écrire le fichier SVG.`]]);
			assert.strictEqual(exitCode, 1);
		});
	},
};
