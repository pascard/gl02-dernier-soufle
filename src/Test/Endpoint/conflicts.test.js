const assert = require('node:assert');
const path = require('path');
const conflicts = require('../../Endpoint/conflicts');
const { plaText, row, withFiles, runEndpoint } = require('../helpers');

const GROSS_AT_ALBERTI = row({ 0: 'M. Alberti (55 bis, rue Pinel, 99117 Tiloint)' });
const ALBERTI = plaText('### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint', { 13: row({ 0: 'Infirmière (C. Gross)' }), 14: row({ 0: 'Infirmière (C. Gross)' }) });
const BERNARD = plaText('### Mme Bernard -- 3, place du Marché, 99117 Tiloint', { 13: row({ 0: 'Infirmière (C. Gross)' }), 14: row({ 0: 'Infirmière (C. Gross)' }) });
const GROSS = plaText('### C. Gross -- Infirmière', { 13: GROSS_AT_ALBERTI, 14: GROSS_AT_ALBERTI });

// Lance conflicts sur un dossier temporaire : { 'planningDom/S20_Dom_Alberti.pla': texte, ... }
function runOn(files, week, check) {
	withFiles(files, folder => check(runEndpoint(conflicts, { dir: folder, week }), folder));
}

module.exports = {
	'liste chaque conflit avec son type, son jour, ses horaires et ses plannings, puis le total par type': () => {
		const files = {
			'planningDom/S20_Dom_Alberti.pla': ALBERTI,
			'planningDom/S20_Dom_Bernard.pla': BERNARD,
			'planningInterv/S20_Int_Gross.pla': GROSS,
		};
		runOn(files, 20, ({ messages, exitCode }) => {
			assert.deepStrictEqual(messages, [['info', [
				'Semaine 20 : 2 conflit(s) entre 2 domicile(s) et 1 intervenant(s).',
				'  lundi 06h30-07h30, sans correspondance : S20_Dom_Bernard.pla « Infirmière (C. Gross) », S20_Int_Gross.pla « M. Alberti (55 bis, rue Pinel, 99117 Tiloint) »',
				'  lundi 06h30-07h30, affectation simultanée : S20_Dom_Alberti.pla « Infirmière (C. Gross) », S20_Dom_Bernard.pla « Infirmière (C. Gross) »',
				'Total : affectation simultanée 1, sans correspondance 1.',
			].join('\n')]]);
			assert.strictEqual(exitCode, undefined);
		});
	},

	'dit « aucun conflit » quand les plannings concordent': () => {
		runOn({ 'planningDom/S20_Dom_Alberti.pla': ALBERTI, 'planningInterv/S20_Int_Gross.pla': GROSS }, 20, ({ messages }) => {
			assert.deepStrictEqual(messages, [['info', 'Semaine 20 : aucun conflit entre 1 domicile(s) et 1 intervenant(s).']]);
		});
	},

	'ignore les fichiers invalides et signale les plannings manquants, avec un avertissement': () => {
		const files = {
			'planningDom/S20_Dom_Alberti.pla': plaText('### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint', { 24: row({ 2: 'Repas(Sodoxa)' }) }),
			'planningInterv/S20_Int_Gross.pla': `${GROSS}8h`,
		};
		runOn(files, 20, ({ messages, exitCode }, folder) => {
			assert.deepStrictEqual(messages.map(([level, text]) => [level, text.split('\n')[0]]), [
				['warn', `ignoré : ${path.join(folder, 'planningInterv', 'S20_Int_Gross.pla')} : contenu invalide, fichier refusé.`],
				['warn', 'aucun planning d\'intervenant pour « Sodoxa », cité par M. Alberti : non vérifiable'],
				['info', 'Semaine 20 : aucun conflit entre 1 domicile(s) et 0 intervenant(s).'],
			]);
			assert.strictEqual(exitCode, undefined);
		});
	},

	'ne compare que les plannings de la semaine demandée': () => {
		const files = {
			'planningDom/S1_19_Dom_Alberti.pla': ALBERTI,
			'planningDom/S20_Dom_Bernard.pla': BERNARD,
			'planningInterv/S20_Int_Gross.pla': GROSS,
		};
		runOn(files, 20, ({ messages }) => {
			// Gross cite Alberti, dont le planning ne couvre pas la semaine 20.
			assert.deepStrictEqual(messages[0], ['warn', 'aucun planning de domicile pour « M. Alberti (55 bis, rue Pinel, 99117 Tiloint) », cité par C. Gross : non vérifiable']);
			assert.match(messages[1][1], /^Semaine 20 : 1 conflit\(s\) entre 1 domicile\(s\) et 1 intervenant\(s\)\.\n {2}lundi 06h30-07h30, sans correspondance : S20_Dom_Bernard\.pla/);
		});
	},

	'refuse une semaine sans planning de domicile': () => {
		runOn({ 'planningDom/S1_19_Dom_Alberti.pla': ALBERTI, 'planningInterv/S20_Int_Gross.pla': GROSS }, 20, ({ messages, exitCode }, folder) => {
			assert.deepStrictEqual(messages, [['error', [
				`${folder} : aucun planning de domicile pour la semaine 20.`,
				'  rien à comparer. Attendu : un fichier .pla de domicile qui couvre la semaine 20, dans planningDom.',
			].join('\n')]]);
			assert.strictEqual(exitCode, 1);
		});
	},

	'refuse un dossier introuvable': () => {
		const { messages, exitCode } = runEndpoint(conflicts, { dir: 'dossier/qui/nexiste/pas', week: 20 });
		assert.deepStrictEqual(messages.map(([level, text]) => [level, text.split('\n')[0]]), [
			['error', 'dossier/qui/nexiste/pas : dossier des plannings introuvable.'],
		]);
		assert.strictEqual(exitCode, 1);
	},
};
