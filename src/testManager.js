// Lance les tests de src/Test.
//   node src/testManager.js         tous les fichiers *.test.js
//   node src/testManager.js router  seulement router.test.js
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

	const files = fs.readdirSync(folder)
		.filter(file => file.endsWith('.test.js'))
		.filter(file => !only || file === `${only}.test.js`)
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
