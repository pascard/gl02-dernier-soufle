// Outils partagés par les tests. Ce fichier n'est pas lancé par testManager (pas de .test.js).
const fs = require('fs');
const os = require('os');
const path = require('path');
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
//   withFiles({ 'planningDom/S20_Dom_Alberti.pla': texte }, folder => { ... })
function withFiles(files, test) {
	const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dernier-soufle-'));
	try {
		for (const [name, text] of Object.entries(files)) {
			const file = path.join(folder, name);
			fs.mkdirSync(path.dirname(file), { recursive: true });
			fs.writeFileSync(file, text, 'utf8');
		}
		test(folder);
	} finally {
		fs.rmSync(folder, { recursive: true, force: true });
	}
}

module.exports = { EMPTY_ROW, plaText, row, memoryPlanning, withFiles };
