#!/usr/bin/env node
const colors = require('colors');
const vg = require('vega');
const vegalite = require('vega-lite');

const cli = require('@caporal/core').default;

cli
	.name('dernier-soufle')
	.version('0.1.0')

	// hello: example command
	.command('hello', 'Say hello to <name>')
	.argument('<name>', 'The name to greet')
	.option('-u, --upper', 'Greet in uppercase', { validator: cli.BOOLEAN, default: false })
	.action(({ args, options, logger }) => {
		let message = `Hello ${args.name}!`;
		if (options.upper) {
			message = message.toUpperCase();
		}
		logger.info(message.green);
	});

cli.run(process.argv.slice(2));
