// Lance les tests de src/Test. Les dossiers suivent ceux de src : le test de
// src/Core/Planning/Planning.js est src/Test/Core/Planning/Planning.test.js.
//   node src/testManager.js                 tous les fichiers *.test.js
//   node src/testManager.js Planning        seulement Planning.test.js
//   node src/testManager.js Endpoint        tous les tests du dossier Endpoint
//   node src/testManager.js Core/ICalendar  tous les tests du dossier Core/ICalendar
//
// Un fichier de test exporte un objet { 'nom du test': fonction }.
// Un test réussit s'il ne lève pas d'erreur (utiliser node:assert).
const fs = require('fs');
const path = require('path');
require('colors');

const folder = path.join(__dirname, 'Test');
const only = process.argv[2];

async function main() {
	let passed = 0;
	let failed = 0;

	// Chemins relatifs à src/Test, par exemple "Core/Planning/Planning.test.js".
	const files = fs.readdirSync(folder, { recursive: true })
		.filter(file => file.endsWith('.test.js'))
		.filter(file => !only || path.basename(file) === `${only}.test.js` || file.startsWith(`${only}${path.sep}`))
		.sort();

	for (const file of files) {
		console.log(file.bold);

		let tests;
		try {
			tests = require(path.join(folder, file));
		} catch (error) {
			failed++;
			console.log(`  ✗ impossible de charger le fichier`.red);
			console.log(`    ${error.message.split('\n')[0]}`.gray);
			continue;
		}

		for (const [name, test] of Object.entries(tests)) {
			try {
				await test();
				passed++;
				console.log(`  ✓ ${name}`.green);
			} catch (error) {
				failed++;
				console.log(`  ✗ ${name}`.red);
				console.log(`    ${error.message}`.gray);
			}
		}
	}

	console.log(`\n${passed} réussi(s), ${failed} échoué(s)`);
	process.exitCode = failed > 0 ? 1 : 0;
}

main();
