// Contenu d'un fichier .pla de PlanInfo (cahier des charges, 5.8.2) :
//   ligne 1      ### <nom> -- <adresse ou fonction>
//   ligne 2      lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche
//   lignes 3-50  48 créneaux d'une demi-heure, 7 cases terminées par ";"
// Lignes séparées par CRLF, la dernière peut ne pas en avoir.
const Abnf = require('../Abnf');
const PlanningError = require('../Planning/PlanningError');

// Règles du cahier des charges (5.8.2) vérifiées ligne par ligne, pour pouvoir dire
// quelle ligne est fausse. Le découpage en 50 lignes et les CRLF de planning-dom et
// planning-int sont vérifiés directement dans parse().
const GRAMMAR = new Abnf(`
titre-dom    = "###" SP libelle SP "--" SP adresse
titre-int    = "###" SP libelle SP "--" SP libelle
jours        = "lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche"

case-dom     = "vide" / prestation
case-int     = "vide" / beneficiaire
prestation   = libelle [ SP ] "(" libelle ")"
beneficiaire = libelle SP "(" adresse ")"

libelle      = mot *( SP mot )
mot          = 1*car-mot
car-mot      = %x21-27 / %x2A-3A / %x3C-7E / %x80-10FFFF ; ni espace, ni parenthèse, ni ";"
adresse      = 1*car-adresse
car-adresse  = SP / car-mot
`);

const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const DAYS_LINE = DAYS.join(';');
const SLOTS = 48;

// Règles de GRAMMAR à utiliser selon le type, et ce qu'on rappelle dans les messages d'erreur.
const FORMATS = {
	Dom: {
		title: 'titre-dom',
		cell: 'case-dom',
		expectedTitle: '### <nom> -- <adresse>, par exemple ### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint',
		expectedCell: 'vide ou <fonction> (<intervenant>), par exemple Infirmière (C. Gross)',
	},
	Int: {
		title: 'titre-int',
		cell: 'case-int',
		expectedTitle: '### <nom> -- <fonction>, par exemple ### C. Gross -- Infirmière',
		expectedCell: 'vide ou <bénéficiaire> (<adresse>), par exemple M. Alberti (55 bis, rue Pinel, 99117 Tiloint)',
	},
};

class PlaFileContent {
	static DAYS = DAYS;   // 'lundi' à 'dimanche'
	static SLOTS = SLOTS; // 48 créneaux d'une demi-heure par jour

	constructor(type, name, detail, cells) {
		this.type = type;     // 'Dom' ou 'Int', donné par le nom du fichier
		this.name = name;     // M. Alberti, C. Gross
		this.detail = detail; // adresse du domicile ou fonction de l'intervenant
		this.cells = cells;   // cells[créneau][jour] : 48 lignes de 7 textes
	}

	// Planning où toutes les cases sont "vide", rempli ensuite par l'import iCalendar (SPEC_7).
	static empty(type, name, detail) {
		const cells = Array.from({ length: SLOTS }, () => DAYS.map(() => 'vide'));
		return new PlaFileContent(type, name, detail, cells);
	}

	// Vérifie tout le fichier avant de refuser, pour donner tous les problèmes d'un coup
	// dans une seule PlanningError.
	static parse(text, type, file = 'fichier') {
		const format = FORMATS[type];
		const problems = [];

		const rawLines = text.split('\n');
		const lfLine = rawLines.slice(0, -1).findIndex(line => !line.endsWith('\r'));
		if (lfLine !== -1) {
			problems.push({ line: lfLine + 1, reason: 'la ligne se termine par LF seul', expected: 'CRLF (\\r\\n), comme dans les fichiers PlanInfo' });
		}
		const lines = rawLines.map(line => line.replace(/\r$/, ''));
		if (lines[lines.length - 1] === '') {
			lines.pop(); // CRLF final facultatif
		}

		if (lines.length !== 2 + SLOTS) {
			problems.push({ reason: `le fichier compte ${lines.length} lignes au lieu de 50`, expected: 'un titre, la ligne des jours, puis 48 lignes de créneaux' });
		}

		const title = lines[0] ?? '';
		if (!GRAMMAR.test(format.title, title)) {
			problems.push({ line: 1, reason: `titre « ${title} » invalide`, expected: format.expectedTitle });
		}
		// Le nom et le détail sont séparés par le premier " -- " (5.8.2).
		const separator = title.indexOf(' -- ');
		const name = title.slice('### '.length, separator);
		const detail = title.slice(separator + ' -- '.length);

		if (lines.length > 1 && !GRAMMAR.test('jours', lines[1])) {
			problems.push({ line: 2, reason: `« ${lines[1]} » n'est pas la ligne des jours`, expected: DAYS_LINE });
		}

		const cells = [];
		for (let slot = 0; slot < SLOTS && slot + 2 < lines.length; slot++) {
			const line = slot + 3;
			const where = `créneau ${PlaFileContent.slotTime(slot)}`;
			const row = lines[slot + 2].split(';');
			const afterLastCell = row.pop();

			if (row.length !== DAYS.length) {
				problems.push({ line, where, reason: `${row.length} case(s) terminée(s) par « ; » au lieu de 7`, expected: 'une case par jour, chacune suivie de « ; »' });
				continue;
			}
			if (afterLastCell !== '') {
				problems.push({ line, where, reason: `texte « ${afterLastCell} » après la septième case`, expected: 'rien après le dernier « ; »' });
				continue;
			}
			row.forEach((cell, day) => {
				if (!GRAMMAR.test(format.cell, cell)) {
					problems.push({ line, where: `${where}, ${DAYS[day]}`, reason: `case « ${cell} » invalide`, expected: format.expectedCell });
				}
			});
			cells.push(row);
		}

		if (problems.length > 0) {
			throw new PlanningError(file, 'contenu invalide, fichier refusé', problems);
		}
		return new PlaFileContent(type, name, detail, cells);
	}

	// Heure de début d'un créneau : 0 donne "00h00", 15 donne "07h30", 48 donne "24h00".
	static slotTime(slot) {
		return `${String(Math.floor(slot / 2)).padStart(2, '0')}h${slot % 2 ? '30' : '00'}`;
	}

	// Texte du fichier .pla, sans CRLF final comme les fichiers fournis.
	toString() {
		const slotLines = this.cells.map(row => row.map(cell => `${cell};`).join(''));
		return [`### ${this.name} -- ${this.detail}`, DAYS_LINE, ...slotLines].join('\r\n');
	}
}

module.exports = PlaFileContent;
