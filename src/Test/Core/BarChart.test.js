const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const BarChart = require('../../Core/BarChart');
const PlanningError = require('../../Core/Planning/PlanningError');

const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const perDay = new BarChart('Intervenants par jour', 'jour', 'nombre d\'intervenants',
	DAYS.map((label, day) => ({ label, value: [3, 2, 0, 4, 1, 0, 2][day] })));
const perWeek = new BarChart('Interventions par semaine', 'semaine', 'nombre d\'interventions', [
	{ label: 20, value: 12 },
	{ label: 21, value: 0 },
]);

// Textes écrits dans le SVG, dans l'ordre : étiquettes, axes, valeurs, titre.
function texts(svg) {
	return (svg.match(/<text[^>]*>[^<]*<\/text>/g) ?? []).map(tag => tag.replace(/<[^>]+>/g, ''));
}

// Dossier temporaire supprimé après le test, même si le test échoue.
async function inTempFolder(test) {
	const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dernier-soufle-'));
	try {
		await test(folder);
	} finally {
		fs.rmSync(folder, { recursive: true, force: true });
	}
}

module.exports = {
	'affiche le tableau du terminal': () => {
		assert.strictEqual(perWeek.toTable(), [
			'semaine → nombre d\'interventions',
			'20      → 12',
			'21      → 0',
		].join('\n'));
		assert.strictEqual(perDay.toTable().split('\n')[3], 'mercredi → 0');
	},

	'garde l\'ordre des barres et écrit la valeur au-dessus': () => {
		const spec = perDay.toSpec();
		assert.deepStrictEqual(spec.data.values.map(bar => bar.label), DAYS);
		assert.strictEqual(spec.encoding.x.sort, null);
		assert.strictEqual(spec.layer[0].mark, 'bar');
		assert.strictEqual(spec.layer[1].encoding.text.field, 'value');
	},

	'dessine un SVG avec le titre, les étiquettes et les valeurs': async () => {
		const svg = await perDay.toSvg();
		assert.match(svg, /^<svg /);
		assert.match(svg, /<\/svg>$/);

		const written = texts(svg);
		for (const text of [...DAYS, 'jour', 'nombre d\'intervenants', 'Intervenants par jour']) {
			assert.ok(written.includes(text), `« ${text} » absent du SVG`);
		}
		// une valeur par barre, barres à zéro comprises
		const values = written.slice(written.indexOf('nombre d\'intervenants') + 1, -1);
		assert.deepStrictEqual(values, ['3', '2', '0', '4', '1', '0', '2']);
	},

	'gradue l\'axe des valeurs en nombres entiers': async () => {
		const graduations = async max => {
			const written = texts(await new BarChart('t', 'jour', 'n', [{ label: 'lundi', value: max }, { label: 'mardi', value: 0 }]).toSvg());
			return written.slice(written.indexOf('jour') + 1, written.indexOf('n'));
		};
		assert.deepStrictEqual(await graduations(1), ['0', '1']);
		assert.deepStrictEqual(await graduations(3), ['0', '1', '2', '3']);
		assert.ok((await graduations(47)).every(label => /^\d+$/.test(label)));
	},

	'accepte des étiquettes numériques': async () => {
		assert.deepStrictEqual(perWeek.toSpec().data.values, [{ label: '20', value: 12 }, { label: '21', value: 0 }]);
		assert.ok(texts(await perWeek.toSvg()).includes('21'));
	},

	'écrit le fichier SVG': async () => {
		await inTempFolder(async folder => {
			const file = path.join(folder, 'intervenants.svg');
			await perDay.save(file);
			assert.strictEqual(fs.readFileSync(file, 'utf8'), await perDay.toSvg());
		});
	},

	'refuse d\'écrire dans un dossier absent, sans rien créer': async () => {
		await inTempFolder(async folder => {
			const file = path.join(folder, 'absent', 'intervenants.svg');
			await assert.rejects(perDay.save(file), error => {
				assert.ok(error instanceof PlanningError);
				assert.strictEqual(error.file, file);
				assert.match(error.message, /impossible d'écrire le fichier SVG\.\n {2}écriture refusée \(ENOENT\)/);
				return true;
			});
			assert.ok(!fs.existsSync(path.join(folder, 'absent')));
		});
	},
};
