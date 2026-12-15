const fs = require('fs');
const vg = require('vega');
const vegalite = require('vega-lite');
const PlanningError = require('./Planning/PlanningError');

// Diagramme en barres, avec la valeur écrite au-dessus de chaque barre (SPEC_4, SPEC_5).
// Le graphique est décrit en Vega-Lite, puis dessiné en SVG par Vega, comme dans le TP9.
//
//   const chart = new BarChart('Interventions par semaine', 'semaine', 'nombre d\'interventions', [
//   	{ label: '20', value: 12 },
//   	{ label: '21', value: 9 },
//   ]);
//   await chart.save('interventions.svg');
class BarChart {
	constructor(title, xTitle, yTitle, bars) {
		this.title = title;
		this.xTitle = xTitle; // "semaine", "jour"
		this.yTitle = yTitle; // "nombre d'interventions", "nombre d'intervenants"
		this.bars = bars;     // [{ label, value }], dans l'ordre d'affichage
	}

	// Description Vega-Lite du graphique.
	toSpec() {
		// Les valeurs sont des nombres entiers : au plus une graduation par unité, jamais de 0,5.
		const tickCount = Math.min(Math.max(1, ...this.bars.map(({ value }) => value)), 8);
		return {
			$schema: 'https://vega.github.io/schema/vega-lite/v4.json',
			title: { text: this.title, offset: 12 },
			width: { step: 50 },
			height: 300,
			data: { values: this.bars.map(({ label, value }) => ({ label: String(label), value })) },
			encoding: {
				x: { field: 'label', type: 'ordinal', sort: null, title: this.xTitle, axis: { labelAngle: 0 } },
				y: { field: 'value', type: 'quantitative', title: this.yTitle, axis: { tickCount } },
			},
			layer: [
				{ mark: 'bar' },
				{ mark: { type: 'text', baseline: 'bottom', dy: -3 }, encoding: { text: { field: 'value', type: 'quantitative' } } },
			],
		};
	}

	async toSvg() {
		const view = new vg.View(vg.parse(vegalite.compile(this.toSpec()).spec), { renderer: 'none' });
		try {
			return await view.toSVG();
		} finally {
			view.finalize();
		}
	}

	// Écrit le SVG. S'il ne peut pas être écrit, lève une PlanningError avec le chemin et rien n'est écrit.
	async save(path) {
		const svg = await this.toSvg();
		try {
			fs.writeFileSync(path, svg, 'utf8');
		} catch (error) {
			throw new PlanningError(path, 'impossible d\'écrire le fichier SVG', [
				{ reason: `écriture refusée (${error.code})`, expected: 'un chemin dans un dossier existant, où l\'on a le droit d\'écrire' },
			]);
		}
	}

	// Tableau affiché dans le terminal :
	//   semaine → nombre d'interventions
	//   20      → 12
	toTable() {
		const width = Math.max(this.xTitle.length, ...this.bars.map(({ label }) => String(label).length));
		const lines = this.bars.map(({ label, value }) => `${String(label).padEnd(width)} → ${value}`);
		return [`${this.xTitle.padEnd(width)} → ${this.yTitle}`, ...lines].join('\n');
	}
}

module.exports = BarChart;
