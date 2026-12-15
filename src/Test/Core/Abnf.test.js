const assert = require('node:assert');
const Abnf = require('../../Core/Abnf');

function accepts(grammar, rule, values) {
	for (const value of values) {
		assert.ok(grammar.test(rule, value), `${rule} devrait accepter « ${value} »`);
	}
}

function refuses(grammar, rule, values) {
	for (const value of values) {
		assert.ok(!grammar.test(rule, value), `${rule} devrait refuser « ${value} »`);
	}
}

module.exports = {
	'texte entre guillemets, sans tenir compte de la casse': () => {
		const grammar = new Abnf('type = "Dom"');
		accepts(grammar, 'type', ['Dom', 'dom', 'DOM']);
		refuses(grammar, 'type', ['Do', 'Domm', ' Dom']);
	},

	'valeurs numériques : %x, plages, suites, %d et %b': () => {
		const grammar = new Abnf(`
a     = %x41
range = %x41-5A
crlf  = %x0D.0A
dec   = %d65
bin   = %b1000001
`);
		accepts(grammar, 'a', ['A']);
		refuses(grammar, 'a', ['a']); // %x tient compte de la casse
		accepts(grammar, 'range', ['A', 'M', 'Z']);
		refuses(grammar, 'range', ['a', '[']);
		accepts(grammar, 'crlf', ['\r\n']);
		refuses(grammar, 'crlf', ['\n']);
		accepts(grammar, 'dec', ['A']);
		accepts(grammar, 'bin', ['A']);
	},

	'alternative, groupe et option': () => {
		const grammar = new Abnf(`
type    = "Dom" / "Int"
fichier = "S" ( "1" / "2" ) [ "_" type ] ".pla"
`);
		accepts(grammar, 'type', ['Dom', 'Int']);
		refuses(grammar, 'type', ['Ext']);
		accepts(grammar, 'fichier', ['S1.pla', 'S2_Int.pla']);
		refuses(grammar, 'fichier', ['S3.pla', 'S1_.pla']);
	},

	'répétitions n*m, *, n*, *m et n': () => {
		const grammar = new Abnf(`
un-a-deux  = 1*2"x"
zero-ou-plus = *"x"
au-moins-2 = 2*"x"
au-plus-2  = *2"x"
exactement = 3"x"
groupe     = 2( "a" "b" )
`);
		accepts(grammar, 'un-a-deux', ['x', 'xx']);
		refuses(grammar, 'un-a-deux', ['', 'xxx']);
		accepts(grammar, 'zero-ou-plus', ['', 'xxxxx']);
		accepts(grammar, 'au-moins-2', ['xx', 'xxxx']);
		refuses(grammar, 'au-moins-2', ['x']);
		accepts(grammar, 'au-plus-2', ['', 'xx']);
		refuses(grammar, 'au-plus-2', ['xxx']);
		accepts(grammar, 'exactement', ['xxx']);
		refuses(grammar, 'exactement', ['xx', 'xxxx']);
		accepts(grammar, 'groupe', ['abab']);
		refuses(grammar, 'groupe', ['ab', 'aabb']);
	},

	'connaît les règles de base de l\'ABNF': () => {
		const grammar = new Abnf(`
mot    = 1*ALPHA
nombre = 1*DIGIT
ligne  = mot SP nombre CRLF
cite   = DQUOTE mot DQUOTE
blanc  = 1*WSP
`);
		accepts(grammar, 'mot', ['Alberti']);
		refuses(grammar, 'mot', ['Lefèvre', 'A1']);
		accepts(grammar, 'ligne', ['semaine 20\r\n']);
		accepts(grammar, 'cite', ['"Gross"']);
		accepts(grammar, 'blanc', [' \t ']);
	},

	'accepte les caractères Unicode avec %x80-10FFFF': () => {
		const grammar = new Abnf('car = %x80-10FFFF');
		accepts(grammar, 'car', ['é', 'è', '€', '😀']);
		refuses(grammar, 'car', ['e', '']);
	},

	'ignore les commentaires, mais pas un « ; » entre guillemets': () => {
		const grammar = new Abnf(`
fin   = ";"        ; une case se termine par ;
jours = "lundi;mardi" ; deux jours
`);
		accepts(grammar, 'fin', [';']);
		accepts(grammar, 'jours', ['lundi;mardi']);
	},

	'lit une règle écrite sur plusieurs lignes': () => {
		const grammar = new Abnf(`
evenement = "BEGIN" CRLF
            "END" CRLF
`);
		accepts(grammar, 'evenement', ['BEGIN\r\nEND\r\n']);
	},

	'les noms de règles ne tiennent pas compte de la casse': () => {
		const grammar = new Abnf(`
Nom-Fichier = NOM ".pla"
nom         = 1*alpha
`);
		accepts(grammar, 'nom-fichier', ['Alberti.pla']);
		accepts(grammar, 'NOM-FICHIER', ['Alberti.pla']);
	},

	'le texte entier doit respecter la règle': () => {
		const grammar = new Abnf('nombre = 1*DIGIT');
		refuses(grammar, 'nombre', ['12a', 'a12', ' 12', '12\n']);
	},

	'explique les erreurs de grammaire': () => {
		assert.throws(() => new Abnf('nom = 1*ALPHA').test('prenom', 'x'), /Règle ABNF inconnue : prenom/);
		assert.throws(() => new Abnf('nom = prenom'), /Règle ABNF inconnue : prenom \(utilisée par nom\)/);
		assert.throws(() => new Abnf('liste = "a" [ liste ]'), /Règle ABNF récursive, non gérée : liste > liste/);
		assert.throws(() => new Abnf('= "a"'), /Ligne ABNF illisible/);
		assert.throws(() => new Abnf('groupe = ( "a" "b"'), /« \) » manquant/);
		assert.throws(() => new Abnf('nom = <texte libre>'), /ABNF illisible à partir de : <texte libre>/);
	},

	'vérifie un fichier .pla entier avec la grammaire du sujet (5.8.2)': () => {
		const grammar = new Abnf(`
planning-dom = titre-dom CRLF jours CRLF 47( ligne-dom CRLF ) ligne-dom [ CRLF ]
titre-dom    = "###" SP libelle SP "--" SP adresse
jours        = "lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche"
ligne-dom    = 7( case-dom ";" )
case-dom     = "vide" / prestation
prestation   = libelle [ SP ] "(" libelle ")"
libelle      = mot *( SP mot )
mot          = 1*car-mot
car-mot      = %x21-27 / %x2A-3A / %x3C-7E / %x80-10FFFF
adresse      = 1*car-adresse
car-adresse  = SP / car-mot
`);
		const lines = [
			'### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint',
			'lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche',
			...Array(48).fill('vide;'.repeat(7)),
		];
		lines[15] = 'Infirmière (C. Gross);vide;Repas(Sodoxa);vide;vide;vide;vide;';

		accepts(grammar, 'planning-dom', [lines.join('\r\n'), lines.join('\r\n') + '\r\n']);
		refuses(grammar, 'planning-dom', [lines.join('\n'), lines.slice(0, 49).join('\r\n')]);

		lines[17] += '8h';
		refuses(grammar, 'planning-dom', [lines.join('\r\n')]);
	},

	'vérifie un événement iCalendar avec la grammaire du sujet (5.8.3)': () => {
		const grammar = new Abnf(`
icalobject     = "BEGIN:VCALENDAR" CRLF
                 "VERSION:2.0" CRLF
                 "PRODID:" texte CRLF
                 1*vevent
                 "END:VCALENDAR" CRLF
vevent         = "BEGIN:VEVENT" CRLF
                 "UID:" texte CRLF
                 "DTSTAMP:" date-heure-utc CRLF
                 "DTSTART:" date-heure CRLF
                 "DTEND:" date-heure CRLF
                 "SUMMARY:" texte CRLF
                 [ "LOCATION:" texte CRLF ]
                 [ rrule ]
                 "END:VEVENT" CRLF
rrule          = "RRULE:FREQ=WEEKLY;COUNT=" 1*DIGIT CRLF
date-heure     = date "T" heure
date-heure-utc = date-heure "Z"
date           = 4DIGIT 2DIGIT 2DIGIT       ; AAAAMMJJ
heure          = 2DIGIT 2DIGIT 2DIGIT       ; hhmmss
texte          = *( car-texte / ":" / DQUOTE / echappe )
car-texte      = WSP / %x21 / %x23-2B / %x2D-39 / %x3C-5B / %x5D-7E / %x80-10FFFF
echappe        = %x5C ( %x5C / ";" / "," / "N" / "n" )   ; \\\\ \\; \\, \\n
`);
		const calendar = [
			'BEGIN:VCALENDAR',
			'VERSION:2.0',
			'PRODID:-//Adom//Dernier Souffle//FR',
			'BEGIN:VEVENT',
			'UID:S20-Alberti-1@adom',
			'DTSTAMP:20261215T120000Z',
			'DTSTART:20260511T063000',
			'DTEND:20260511T070000',
			'SUMMARY:Infirmière (C. Gross)',
			'LOCATION:55 bis\\, rue Pinel\\, 99117 Tiloint',
			'RRULE:FREQ=WEEKLY;COUNT=3',
			'END:VEVENT',
			'END:VCALENDAR',
			'',
		];
		accepts(grammar, 'icalobject', [calendar.join('\r\n')]);

		calendar[9] = 'LOCATION:55 bis, rue Pinel'; // virgule non échappée
		refuses(grammar, 'icalobject', [calendar.join('\r\n')]);
	},
};
