const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const importIcs = require('../../Endpoint/import');
const Planning = require('../../Core/Planning/Planning');
const { plaText, row, withFiles, runEndpoint } = require('../helpers');

function calendar(...events) {
	return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Test//FR', ...events.flat(), 'END:VCALENDAR', ''].join('\r\n');
}

function vevent(properties) {
	return ['BEGIN:VEVENT', ...Object.entries(properties).map(([name, value]) => `${name}:${value}`), 'END:VEVENT'];
}

// Semaine 20 de 2026 : du lundi 11 au dimanche 17 mai.
const AGENDA = calendar(
	vevent({ UID: 'a@test', DTSTART: '20260511T045000Z', DTEND: '20260511T054000Z', SUMMARY: 'Formation\\; sécurité (module 2)', LOCATION: 'Lyon' }),
	vevent({ UID: 'b@test', DTSTART: '20260504T150000', DTEND: '20260504T160000', SUMMARY: 'Cabinet', RRULE: 'FREQ=WEEKLY;COUNT=4' }),
	vevent({ UID: 'c@test', DTSTART: '20260513T233000', DTEND: '20260514T010000', SUMMARY: 'Garde', LOCATION: 'Hôpital' }),
	vevent({ UID: 'd@test', DTSTART: '20260601T090000', DTEND: '20260601T100000', SUMMARY: 'Plus tard' })
);
const FORMATION = calendar(vevent({ UID: 'a@test', DTSTART: '20260511T063000', DTEND: '20260511T070000', SUMMARY: 'Formation', LOCATION: 'Lyon' }));
const FOLDER = {
	'planningDom/S20_Dom_Alberti.pla': plaText('### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint', { 13: row({ 0: 'Infirmière (C. Gross)' }) }),
	'planningInterv/S20_Int_Dupont.pla': plaText('### A. Dupont -- Aide-soignante'),
};

// Lance import sur un agenda écrit dans un dossier temporaire, avec les autres fichiers donnés.
// args complète « C. Gross, Infirmière, semaine 20 de 2026 ». Le .pla est écrit dans ce dossier,
// sous le nom donné par options.out, S20_Int_Gross.pla par défaut. options.dir : true pour ce dossier.
function runImport(ics, args, options, check, files = {}) {
	withFiles({ 'agenda.ics': ics, ...files }, folder => {
		const all = { ics: path.join(folder, 'agenda.ics'), year: 2026, week: 20, name: 'C. Gross', job: 'Infirmière', ...args };
		const out = path.join(folder, options.out ?? 'S20_Int_Gross.pla');
		const result = runEndpoint(importIcs, all, { out, dir: options.dir ? folder : undefined });
		check({ ...result, out, ics: all.ics, folder });
	});
}

function interventions(file) {
	return Planning.load(file).interventions().map(String);
}

module.exports = {
	'garde les événements de la semaine, arrondis à la demi-heure, et écrit un .pla conforme': () => {
		runImport(AGENDA, {}, {}, ({ messages, exitCode, out, ics }) => {
			assert.deepStrictEqual(messages, [
				['info', `${ics} : semaine 20 de 2026, 3 événement(s) importé(s), 0 ignoré(s), 2 ajusté(s). Planning écrit dans ${out}.`],
			]);
			assert.strictEqual(exitCode, undefined);
			const planning = Planning.load(out);
			assert.strictEqual(`${planning.name} -- ${planning.detail}`, 'C. Gross -- Infirmière');
			assert.deepStrictEqual(planning.interventions().map(String), [
				'06h30-08h00 Formation, sécurité [module 2] (Lyon)', // 06h50-07h40 à Paris (UTC+2), arrondi
				'15h00-16h00 Cabinet (lieu non précisé)',              // répété chaque semaine depuis le 4 mai
				'23h30-24h00 Garde (Hôpital)',                         // coupé à minuit
			]);
		});
	},

	'nomme le planning S<semaine>_Int_<Nom>.pla par défaut, dans le dossier courant': () => {
		withFiles({ 'agenda.ics': FORMATION }, folder => {
			const before = process.cwd();
			process.chdir(folder);
			try {
				const { messages } = runEndpoint(importIcs, { ics: 'agenda.ics', year: 2026, week: 20, name: ' Jean  Lefèvre ', job: 'Kiné' }, {});
				assert.match(messages[0][1], /Planning écrit dans S20_Int_Lefevre\.pla\.$/);
				assert.strictEqual(fs.readFileSync('S20_Int_Lefevre.pla', 'utf8').split('\r\n')[0], '### Jean Lefèvre -- Kiné');
			} finally {
				process.chdir(before);
			}
		});
	},

	'ignore avec un avertissement les événements sans fin ou répétés autrement que chaque semaine': () => {
		const agenda = calendar(
			vevent({ UID: 'a@test', DTSTART: '20260511T090000', SUMMARY: 'Sans fin' }),
			vevent({ UID: 'b@test', DTSTART: '20260511T100000', DTEND: '20260511T110000', SUMMARY: 'Chaque jour', RRULE: 'FREQ=DAILY' }),
			vevent({ UID: 'c@test', DTSTART: '20260512T100000', DTEND: '20260512T110000', SUMMARY: 'Visite' })
		);
		runImport(agenda, {}, {}, ({ messages, exitCode, out }) => {
			assert.deepStrictEqual(messages.map(([level, text]) => [level, text.replace(/ \(ligne \d+\)/, '')]), [
				['warn', 'événement « Sans fin » ignoré : pas de fin (DTEND)'],
				['warn', 'événement « Chaque jour » ignoré : il se répète autrement que chaque semaine (FREQ=DAILY)'],
				['info', messages[2][1]],
			]);
			assert.match(messages[2][1], /, 1 événement\(s\) importé\(s\), 2 ignoré\(s\), 0 ajusté\(s\)\./);
			assert.strictEqual(exitCode, undefined);
			assert.deepStrictEqual(interventions(out), ['10h00-11h00 Visite (lieu non précisé)']);
		});
	},

	'crée un planning vide, avec un avertissement, si aucun événement n\'est dans la semaine': () => {
		runImport(AGENDA, { week: 30 }, { out: 'S30_Int_Gross.pla' }, ({ messages, out }) => {
			assert.deepStrictEqual(messages[0], ['warn', 'aucun événement dans la semaine 30 de 2026 : le planning créé est vide.']);
			assert.deepStrictEqual(interventions(out), []);
		});
	},

	'garde le premier de deux événements qui se chevauchent, avec un avertissement': () => {
		const agenda = calendar(
			vevent({ UID: 'b@test', DTSTART: '20260511T093000', DTEND: '20260511T103000', SUMMARY: 'Second' }),
			vevent({ UID: 'a@test', DTSTART: '20260511T090000', DTEND: '20260511T100000', SUMMARY: 'Premier' })
		);
		runImport(agenda, {}, {}, ({ messages, out }) => {
			assert.deepStrictEqual(messages[0], ['warn', 'événement « Second (lieu non précisé) » (lundi 09h30-10h30) : il chevauche un autre événement, seules les cases libres sont remplies.']);
			assert.match(messages[1][1], /, 2 événement\(s\) importé\(s\), 0 ignoré\(s\), 1 ajusté\(s\)\./);
			assert.deepStrictEqual(interventions(out), ['09h00-10h00 Premier (lieu non précisé)', '10h00-10h30 Second (lieu non précisé)']);
		});
	},

	'avec le dossier des plannings, signale les moments où l\'intervenant est prévu chez un domicile': () => {
		runImport(FORMATION, {}, { dir: true }, ({ messages, exitCode }) => {
			assert.deepStrictEqual(messages[1], ['warn', [
				'1 conflit(s) avec les plannings de domicile :',
				'  lundi 06h30-07h00, intervenant déjà prévu : S20_Dom_Alberti.pla « Infirmière (C. Gross) », S20_Int_Gross.pla « Formation (Lyon) »',
			].join('\n')]);
			assert.strictEqual(exitCode, undefined);
		}, FOLDER);
		runImport(FORMATION, { name: 'A. Martin' }, { dir: true, out: 'S20_Int_Martin.pla' }, ({ messages }) => {
			assert.deepStrictEqual(messages[1], ['info', 'aucun conflit avec les plannings de domicile de la semaine 20.']);
		}, FOLDER);
	},

	'ne remplace jamais un .pla existant': () => {
		const existing = plaText('### C. Gross -- Infirmière');
		runImport(FORMATION, {}, {}, ({ messages, exitCode, out }) => {
			assert.strictEqual(messages[0][1].split('\n')[0], `${out} : impossible d'écrire le planning.`);
			assert.strictEqual(exitCode, 1);
			assert.strictEqual(fs.readFileSync(out, 'utf8'), existing);
		}, { 'S20_Int_Gross.pla': existing });
	},

	'refuse une semaine qui n\'existe pas cette année-là, sans rien écrire': () => {
		runImport(AGENDA, { year: 2027, week: 53 }, { out: 'S53_Int_Gross.pla' }, ({ messages, exitCode, ics, folder }) => {
			assert.deepStrictEqual(messages, [['error', [
				`${ics} : import impossible en semaine 53 de 2027.`,
				'  la semaine 53 n\'existe pas en 2027, qui ne compte que 52 semaines. Attendu : une année sur quatre chiffres où cette semaine existe.',
			].join('\n')]]);
			assert.strictEqual(exitCode, 1);
			assert.deepStrictEqual(fs.readdirSync(folder), ['agenda.ics']);
		});
	},

	'refuse un nom ou une fonction qui ne respecte pas le format .pla, sans rien écrire': () => {
		runImport(FORMATION, { job: 'Kiné;' }, {}, ({ messages, exitCode, out, folder }) => {
			assert.strictEqual(messages[0][1].split('\n')[0], `${out} : contenu invalide, fichier refusé.`);
			assert.strictEqual(exitCode, 1);
			assert.deepStrictEqual(fs.readdirSync(folder), ['agenda.ics']);
		});
		runImport(FORMATION, { name: '***' }, {}, ({ messages }) => {
			assert.match(messages[0][1], /impossible de nommer le planning de l'intervenant/);
		});
	},

	'dit quand le fichier .ics est illisible ou le dossier des plannings introuvable': () => {
		const { messages, exitCode } = runEndpoint(importIcs, { ics: 'absent.ics', year: 2026, week: 20, name: 'C. Gross', job: 'Infirmière' }, {});
		assert.strictEqual(messages[0][1].split('\n')[0], 'absent.ics : fichier iCalendar illisible.');
		assert.strictEqual(exitCode, 1);

		withFiles({ 'agenda.ics': FORMATION }, folder => {
			const result = runEndpoint(importIcs, { ics: path.join(folder, 'agenda.ics'), year: 2026, week: 20, name: 'C. Gross', job: 'Infirmière' },
				{ out: path.join(folder, 'S20_Int_Gross.pla'), dir: path.join(folder, 'absent') });
			assert.strictEqual(result.messages[0][1].split('\n')[0], `${path.join(folder, 'absent')} : dossier des plannings introuvable.`);
			assert.deepStrictEqual(fs.readdirSync(folder), ['agenda.ics']);
		});
	},

	'ne modifie pas le fichier .ics (SPEC_NF_2)': () => {
		runImport(AGENDA, {}, {}, ({ ics }) => {
			assert.strictEqual(fs.readFileSync(ics, 'utf8'), AGENDA);
		});
	},
};
