// Outils partagés par les tests. Ce fichier n'est pas lancé par testManager (pas de .test.js).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { stripVTControlCharacters } = require('node:util');
const PlaFileName = require('../Core/PlaFormat/PlaFileName');
const PlaFileContent = require('../Core/PlaFormat/PlaFileContent');
const Planning = require('../Core/Planning/Planning');

const DAYS_LINE = 'lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche';
const EMPTY_ROW = 'vide;'.repeat(7);

// Texte d'un .pla vide, avec les lignes de créneaux données : { 13: row({ 0: 'Infirmière (C. Gross)' }) }.
function plaText(title, rows = {}) {
	const lines = [title, DAYS_LINE, ...Array(48).fill(EMPTY_ROW)];
	for (const [slot, line] of Object.entries(rows)) {
		lines[Number(slot) + 2] = line;
	}
	return lines.join('\r\n');
}

// Une ligne de créneau : un texte par jour (0 pour lundi), "vide" pour les jours non donnés.
function row(cells) {
	return Array.from({ length: 7 }, (_, day) => `${cells[day] ?? 'vide'};`).join('');
}

// Planning construit en mémoire, sans fichier sur le disque. Le type vient du nom du fichier.
//   memoryPlanning('S20_Dom_Alberti.pla', '### M. Alberti -- 55 bis, rue Pinel', { 13: row({ 0: 'Infirmière (C. Gross)' }) })
function memoryPlanning(fileName, title, rows) {
	const name = PlaFileName.parse(fileName);
	return new Planning(fileName, name, PlaFileContent.parse(plaText(title, rows), name.type, fileName));
}

// Écrit les fichiers dans un dossier temporaire, lance le test, puis supprime le dossier.
// Un test async est attendu avant la suppression : il faut alors faire await withFiles(...).
//   withFiles({ 'planningDom/S20_Dom_Alberti.pla': texte }, folder => { ... })
function withFiles(files, test) {
	const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dernier-soufle-'));
	const cleanUp = () => fs.rmSync(folder, { recursive: true, force: true });
	let result;
	try {
		for (const [name, text] of Object.entries(files)) {
			const file = path.join(folder, name);
			fs.mkdirSync(path.dirname(file), { recursive: true });
			fs.writeFileSync(file, text, 'utf8');
		}
		result = test(folder);
	} catch (error) {
		cleanUp();
		throw error;
	}
	if (result instanceof Promise) {
		return result.finally(cleanUp);
	}
	cleanUp();
}

// Lance un endpoint comme Caporal le ferait, avec un faux logger.
// Rend les messages sans couleurs, [niveau, texte], et le code de sortie demandé par l'endpoint,
// puis remet le code de sortie du gestionnaire de tests. Pour un endpoint async, rend une promesse.
//   runEndpoint(check, { files: ['S20_Dom_Alberti.pla'] })
function runEndpoint(endpoint, args, options = {}) {
	const messages = [];
	const log = level => text => messages.push([level, stripVTControlCharacters(text)]);
	const logger = { info: log('info'), warn: log('warn'), error: log('error') };
	const before = process.exitCode;
	const finish = () => {
		const exitCode = process.exitCode;
		process.exitCode = before;
		return { messages, exitCode };
	};

	process.exitCode = undefined;
	let result;
	try {
		result = endpoint({ args, options, logger });
	} catch (error) {
		finish();
		throw error;
	}
	if (result instanceof Promise) {
		return result.then(finish, error => {
			finish();
			throw error;
		});
	}
	return finish();
}

module.exports = { EMPTY_ROW, plaText, row, memoryPlanning, withFiles, runEndpoint };
