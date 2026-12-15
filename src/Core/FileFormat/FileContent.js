// Contenu d'un fichier .pla de PlanInfo (cahier des charges, 5.8.2) :
//   ligne 1      ### <nom> -- <adresse ou fonction>
//   ligne 2      lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche
//   lignes 3-50  48 créneaux d'une demi-heure, 7 cases terminées par ";"
// Lignes séparées par CRLF, la dernière peut ne pas en avoir.
const Abnf = require('../Abnf');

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

class FileContent {
	constructor(type, name, detail, cells) {
		this.type = type;     // 'Dom' ou 'Int', donné par le nom du fichier
		this.name = name;     // M. Alberti, C. Gross
		this.detail = detail; // adresse du domicile ou fonction de l'intervenant
		this.cells = cells;   // cells[créneau][jour] : 48 lignes de 7 textes
	}

	// Planning où toutes les cases sont "vide", rempli ensuite par l'import iCalendar (SPEC_7).
	static empty(type, name, detail) {
		const cells = Array.from({ length: SLOTS }, () => DAYS.map(() => 'vide'));
		return new FileContent(type, name, detail, cells);
	}

	// Vérifie tout le fichier avant de refuser, pour donner toutes les erreurs d'un coup.
	// L'erreur levée garde la liste dans error.errors.
	static parse(text, type, source = 'fichier') {
		const format = FORMATS[type];
		const errors = [];

		const rawLines = text.split('\n');
		const lfLine = rawLines.slice(0, -1).findIndex(line => !line.endsWith('\r'));
		if (lfLine !== -1) {
			errors.push(`ligne ${lfLine + 1} : la ligne se termine par LF seul. Attendu : CRLF (\\r\\n), comme dans les fichiers PlanInfo.`);
		}
		const lines = rawLines.map(line => line.replace(/\r$/, ''));
		if (lines[lines.length - 1] === '') {
			lines.pop(); // CRLF final facultatif
		}

		if (lines.length !== 2 + SLOTS) {
			errors.push(`le fichier compte ${lines.length} lignes au lieu de 50. Attendu : un titre, la ligne des jours, puis 48 lignes de créneaux.`);
		}

		const title = lines[0] ?? '';
		if (!GRAMMAR.test(format.title, title)) {
			errors.push(`ligne 1 : titre « ${title} » invalide. Attendu : ${format.expectedTitle}.`);
		}
		// Le nom et le détail sont séparés par le premier " -- " (5.8.2).
		const separator = title.indexOf(' -- ');
		const name = title.slice('### '.length, separator);
		const detail = title.slice(separator + ' -- '.length);

		if (lines.length > 1 && !GRAMMAR.test('jours', lines[1])) {
			errors.push(`ligne 2 : « ${lines[1]} » n'est pas la ligne des jours. Attendu : ${DAYS_LINE}.`);
		}

		const cells = [];
		for (let slot = 0; slot < SLOTS && slot + 2 < lines.length; slot++) {
			const where = `ligne ${slot + 3} (créneau ${slotTime(slot)})`;
			const row = lines[slot + 2].split(';');
			const afterLastCell = row.pop();

			if (row.length !== DAYS.length) {
				errors.push(`${where} : ${row.length} case(s) terminée(s) par « ; » au lieu de 7. Attendu : une case par jour, chacune suivie de « ; ».`);
				continue;
			}
			if (afterLastCell !== '') {
				errors.push(`${where} : texte « ${afterLastCell} » après la septième case. Attendu : rien après le dernier « ; ».`);
				continue;
			}
			row.forEach((cell, day) => {
				if (!GRAMMAR.test(format.cell, cell)) {
					errors.push(`${where}, ${DAYS[day]} : case « ${cell} » invalide. Attendu : ${format.expectedCell}.`);
				}
			});
			cells.push(row);
		}

		if (errors.length > 0) {
			const error = new Error(`${source} : contenu invalide.\n${errors.map(line => `  ${line}`).join('\n')}`);
			error.errors = errors;
			throw error;
		}
		return new FileContent(type, name, detail, cells);
	}

	// Texte du fichier .pla, sans CRLF final comme les fichiers fournis.
	toString() {
		const slotLines = this.cells.map(row => row.map(cell => `${cell};`).join(''));
		return [`### ${this.name} -- ${this.detail}`, DAYS_LINE, ...slotLines].join('\r\n');
	}
}

// 0 donne "00h00", 15 donne "07h30".
function slotTime(slot) {
	return `${String(Math.floor(slot / 2)).padStart(2, '0')}h${slot % 2 ? '30' : '00'}`;
}

module.exports = FileContent;
