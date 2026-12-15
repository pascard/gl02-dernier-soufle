const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const cli = require('../routerManager');

const endpointFolder = path.join(__dirname, '..', 'Endpoint');

async function commandNames() {
	const commands = await cli.getAllCommands();
	return commands.filter(command => !command.isHelpCommand()).map(command => command.name);
}

module.exports = {
	'chaque commande a un endpoint du même nom': async () => {
		for (const name of await commandNames()) {
			assert.ok(fs.existsSync(path.join(endpointFolder, `${name}.js`)), `src/Endpoint/${name}.js manquant`);
		}
	},

	'chaque endpoint exporte une fonction': async () => {
		for (const name of await commandNames()) {
			assert.strictEqual(typeof require(path.join(endpointFolder, name)), 'function', `${name}.js n'exporte pas une fonction`);
		}
	},

	'refuse une semaine hors de 1 à 53, avant de lancer l\'endpoint': async () => {
		for (const week of ['abc', '0', '54', '2.5', '-3']) {
			await assert.rejects(cli.exec(['show', 'S20_Dom_Alberti.pla', week]), { message: `semaine « ${week} » invalide : un numéro de 1 à 53 est attendu` });
			await assert.rejects(cli.exec(['chart-interventions', 'plannings', '1', week, 'out.svg']), /invalide : un numéro de 1 à 53/);
		}
	},
};
