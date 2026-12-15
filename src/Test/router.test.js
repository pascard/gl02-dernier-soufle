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
};
