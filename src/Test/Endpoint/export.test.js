const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const exportPlanning = require('../../Endpoint/export');
const IcsParser = require('../../Core/ICalendar/IcsParser');
const { plaText, row, withFiles, runEndpoint } = require('../helpers');

const ALBERTI = plaText('### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint', {
	13: row({ 0: 'Infirmière (C. Gross)' }),
	24: row({ 2: 'Repas(Sodoxa)' }),
	25: row({ 2: 'Repas(Sodoxa)' }),
});
const GROSS = plaText('### C. Gross -- Infirmière', { 13: row({ 0: 'M. Alberti (55 bis, rue Pinel, 99117 Tiloint)' }) });

// Écrit un planning dans un dossier temporaire et lance export dessus.
// options.out est un nom de fichier dans ce dossier.
function exportFile(fileName, text, options, check) {
	withFiles({ [fileName]: text }, folder => {
		const file = path.join(folder, fileName);
		const out = options.out && path.join(folder, options.out);
		check(runEndpoint(exportPlanning, { file }, { ...options, out }), file, folder);
	});
}

// Événements relus dans le .ics écrit : [début, fin, titre, lieu, répétitions], heures locales.
function readEvents(ics) {
	const local = date => date.toISOString().slice(0, 16).replace('T', ' ');
	const { events, warnings } = IcsParser.parse(fs.readFileSync(ics, 'utf8'), ics);
	assert.deepStrictEqual(warnings, []);
	return events.map(event => [local(event.start), local(event.end), event.summary, event.location, event.count]);
}

module.exports = {
	'exporte chaque intervention d\'un domicile en événement, à côté du planning par défaut': () => {
		exportFile('S20_Dom_Alberti.pla', ALBERTI, { year: 2026 }, ({ messages, exitCode }, file, folder) => {
			const ics = path.join(folder, 'S20_Dom_Alberti.ics');
			assert.deepStrictEqual(messages, [['info', `${file} : 2 événement(s) écrit(s) dans ${ics}, semaine 20 de 2026.`]]);
			assert.strictEqual(exitCode, undefined);
			assert.deepStrictEqual(readEvents(ics), [
				['2026-05-11 06:30', '2026-05-11 07:00', 'Infirmière (C. Gross)', '55 bis, rue Pinel, 99117 Tiloint', 1],
				['2026-05-13 12:00', '2026-05-13 13:00', 'Repas(Sodoxa)', '55 bis, rue Pinel, 99117 Tiloint', 1],
			]);
		});
	},

	'répète chaque semaine les événements d\'un planning sur plusieurs semaines': () => {
		exportFile('S21_52_Int_Gross.pla', GROSS, { year: 2027, out: 'gross.ics' }, ({ messages }, file, folder) => {
			const ics = path.join(folder, 'gross.ics');
			assert.deepStrictEqual(messages, [['info', `${file} : 1 événement(s) écrit(s) dans ${ics}, semaines 21 à 52 de 2027.`]]);
			assert.deepStrictEqual(readEvents(ics), [
				['2027-05-24 06:30', '2027-05-24 07:00', 'M. Alberti', '55 bis, rue Pinel, 99117 Tiloint', 32],
			]);
		});
	},

	'prend l\'année en cours par défaut': () => {
		exportFile('S20_Dom_Alberti.pla', ALBERTI, {}, ({ messages }) => {
			assert.match(messages[0][1], new RegExp(`semaine 20 de ${new Date().getFullYear()}\\.$`));
		});
	},

	'refuse une année où une semaine du fichier n\'existe pas, ou une année invalide': () => {
		exportFile('S53_Dom_Alberti.pla', ALBERTI, { year: 2027 }, ({ messages, exitCode }, file, folder) => {
			assert.deepStrictEqual(messages, [['error', [
				`${file} : export impossible en 2027.`,
				'  la semaine 53 n\'existe pas en 2027, qui ne compte que 52 semaines. Attendu : une année sur quatre chiffres où toutes les semaines du fichier existent (option -y).',
			].join('\n')]]);
			assert.strictEqual(exitCode, 1);
			assert.ok(!fs.existsSync(path.join(folder, 'S53_Dom_Alberti.ics')));
		});
		exportFile('S53_Dom_Alberti.pla', ALBERTI, { year: 2026 }, ({ exitCode }) => assert.strictEqual(exitCode, undefined));
		exportFile('S20_Dom_Alberti.pla', ALBERTI, { year: 'abc' }, ({ messages }) => {
			assert.match(messages[0][1], /\n {2}l'année abc doit être un nombre à quatre chiffres\./);
		});
	},

	'n\'écrit rien pour un planning sans intervention': () => {
		exportFile('S20_Dom_Durand.pla', plaText('### B. Durand -- 3 rue Haute, 99117 Tiloint'), { year: 2026 }, ({ messages, exitCode }, file, folder) => {
			assert.deepStrictEqual(messages, [['error', `${file} : planning sans intervention, aucun fichier .ics écrit.`]]);
			assert.strictEqual(exitCode, 1);
			assert.deepStrictEqual(fs.readdirSync(folder), ['S20_Dom_Durand.pla']);
		});
	},

	'affiche les erreurs SPEC_1 d\'un planning invalide et n\'écrit rien': () => {
		exportFile('S20_Dom_Alberti.pla', `${ALBERTI}8h`, { year: 2026 }, ({ messages, exitCode }, file, folder) => {
			assert.strictEqual(messages[0][1].split('\n')[0], `${file} : contenu invalide, fichier refusé.`);
			assert.strictEqual(exitCode, 1);
			assert.deepStrictEqual(fs.readdirSync(folder), ['S20_Dom_Alberti.pla']);
		});
	},

	'refuse d\'écrire le .ics à la place du planning lu (SPEC_NF_2)': () => {
		exportFile('S20_Dom_Alberti.pla', ALBERTI, { year: 2026, out: 'S20_Dom_Alberti.pla' }, ({ messages, exitCode }, file) => {
			assert.strictEqual(messages[0][1].split('\n')[0], `${file} : le fichier .ics ne peut pas remplacer le planning lu.`);
			assert.strictEqual(exitCode, 1);
			assert.strictEqual(fs.readFileSync(file, 'utf8'), ALBERTI);
		});
	},

	'dit quand le fichier .ics ne peut pas être écrit': () => {
		exportFile('S20_Dom_Alberti.pla', ALBERTI, { year: 2026, out: 'absent/alberti.ics' }, ({ messages, exitCode }, file, folder) => {
			assert.strictEqual(messages[0][1].split('\n')[0], `${path.join(folder, 'absent', 'alberti.ics')} : impossible d'écrire le fichier iCalendar.`);
			assert.strictEqual(exitCode, 1);
		});
	},
};
