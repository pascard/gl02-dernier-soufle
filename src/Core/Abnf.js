// Moteur ABNF (RFC 5234). On lui donne une grammaire écrite en ABNF, il dit si un texte
// respecte une règle. Il ne connaît aucun format du projet : chaque objet qui lit un format
// écrit sa propre grammaire et l'utilise à travers lui.
//
//   const grammar = new Abnf(`
//   nom-fichier = "S" semaine "_" nom ".pla"
//   semaine     = 1*2DIGIT
//   nom         = 1*ALPHA
//   `);
//   grammar.test('nom-fichier', 'S20_Alberti.pla'); // true
//
// Ce qui est géré : "texte" (sans tenir compte de la casse), %x41, %x41-5A, %x0D.0A, %d et %b,
// alternative /, groupe ( ), option [ ], répétitions n*m, *, n, commentaires ";",
// règles sur plusieurs lignes (les lignes de suite commencent par une espace).
// Les règles sont traduites en expressions régulières, donc une règle ne peut pas
// se contenir elle-même.

// Règles de base de l'ABNF (RFC 5234, annexe B), utilisables dans toutes les grammaires.
const CORE_RULES = `
ALPHA  = %x41-5A / %x61-7A
BIT    = "0" / "1"
CHAR   = %x01-7F
CR     = %x0D
CRLF   = CR LF
CTL    = %x00-1F / %x7F
DIGIT  = %x30-39
DQUOTE = %x22
HEXDIG = DIGIT / "A" / "B" / "C" / "D" / "E" / "F"
HTAB   = %x09
LF     = %x0A
LWSP   = *( WSP / CRLF WSP )
OCTET  = %x00-FF
SP     = %x20
VCHAR  = %x21-7E
WSP    = SP / HTAB
`;

const TOKEN = /^("[^"]*"|%[bdx][0-9a-f]+(?:-[0-9a-f]+|(?:\.[0-9a-f]+)*)|\d*\*\d*|\d+|[a-z][a-z0-9-]*|[()[\]/])/i;

class Abnf {
	constructor(grammar) {
		this.definitions = { ...readDefinitions(CORE_RULES), ...readDefinitions(grammar) };
		this.regexps = {};
		for (const rule of Object.keys(this.definitions)) {
			this.regexps[rule] = new RegExp(`^${this.source(rule)}$`, 'u');
		}
	}

	// Vrai si le texte entier respecte la règle.
	test(rule, text) {
		const regexp = this.regexps[rule.toLowerCase()];
		if (!regexp) {
			throw new Error(`Règle ABNF inconnue : ${rule}`);
		}
		return regexp.test(text);
	}

	// Expression régulière d'une règle, avec les règles qu'elle utilise recopiées dedans.
	source(rule, path = []) {
		const name = rule.toLowerCase();
		if (!(name in this.definitions)) {
			throw new Error(`Règle ABNF inconnue : ${rule}${path.length ? ` (utilisée par ${path[path.length - 1]})` : ''}`);
		}
		if (path.includes(name)) {
			throw new Error(`Règle ABNF récursive, non gérée : ${[...path, name].join(' > ')}`);
		}
		return compile(this.definitions[name], reference => this.source(reference, [...path, name]));
	}
}

// Découpe le texte de la grammaire en { nom de règle: définition }.
// Les noms de règles ne tiennent pas compte de la casse.
function readDefinitions(grammar) {
	const definitions = {};
	let current = null;

	for (const line of grammar.split(/\r?\n/)) {
		const code = withoutComment(line);
		if (code.trim() === '') {
			continue;
		}
		const start = code.match(/^\s*([a-z][a-z0-9-]*)\s*=(.*)$/i);
		if (start) {
			current = start[1].toLowerCase();
			definitions[current] = start[2];
		} else if (current) {
			definitions[current] += ` ${code}`;
		} else {
			throw new Error(`Ligne ABNF illisible : ${line.trim()}`);
		}
	}
	return definitions;
}

// Un ";" hors guillemets commence un commentaire.
function withoutComment(line) {
	let inQuotes = false;
	for (let i = 0; i < line.length; i++) {
		if (line[i] === '"') {
			inQuotes = !inQuotes;
		} else if (line[i] === ';' && !inQuotes) {
			return line.slice(0, i);
		}
	}
	return line;
}

function tokenize(definition) {
	const tokens = [];
	let rest = definition.trim();
	while (rest) {
		const match = rest.match(TOKEN);
		if (!match) {
			throw new Error(`ABNF illisible à partir de : ${rest}`);
		}
		tokens.push(match[1]);
		rest = rest.slice(match[1].length).trimStart();
	}
	return tokens;
}

// Traduit une définition ABNF en expression régulière.
// referenceSource donne l'expression d'une autre règle quand la définition la cite.
function compile(definition, referenceSource) {
	const tokens = tokenize(definition);
	let position = 0;

	function alternation() {
		const branches = [concatenation()];
		while (tokens[position] === '/') {
			position++;
			branches.push(concatenation());
		}
		return branches.length > 1 ? `(?:${branches.join('|')})` : branches[0];
	}

	function concatenation() {
		const parts = [];
		while (position < tokens.length && !['/', ')', ']'].includes(tokens[position])) {
			parts.push(repetition());
		}
		if (parts.length === 0) {
			throw new Error(`ABNF : élément manquant dans « ${definition.trim()} »`);
		}
		return parts.join('');
	}

	function repetition() {
		const repeat = /^\d*\*\d*$|^\d+$/.test(tokens[position]) ? tokens[position++] : null;
		const item = element();
		if (repeat === null) {
			return item;
		}
		const [min, max] = repeat.includes('*') ? repeat.split('*') : [repeat, repeat];
		return `(?:${item}){${min || 0},${max}}`;
	}

	function element() {
		const token = tokens[position++];
		if (token === '(' || token === '[') {
			const inner = alternation();
			const closing = token === '(' ? ')' : ']';
			if (tokens[position++] !== closing) {
				throw new Error(`ABNF : « ${closing} » manquant dans « ${definition.trim()} »`);
			}
			return token === '(' ? `(?:${inner})` : `(?:${inner})?`;
		}
		if (token?.startsWith('"')) {
			return literal(token.slice(1, -1));
		}
		if (token?.startsWith('%')) {
			return numeric(token);
		}
		if (/^[a-z]/i.test(token ?? '')) {
			return `(?:${referenceSource(token)})`;
		}
		throw new Error(`ABNF : élément inattendu « ${token ?? 'fin de ligne'} » dans « ${definition.trim()} »`);
	}

	return alternation();
}

// "Dom" accepte aussi "dom" et "DOM" : en ABNF les textes ne tiennent pas compte de la casse.
function literal(text) {
	return [...text]
		.map(char => /[a-z]/i.test(char) ? `[${char.toLowerCase()}${char.toUpperCase()}]` : codePoint(char.codePointAt(0)))
		.join('');
}

// %x41, %x41-5A, %x0D.0A, et pareil en décimal (%d) ou en binaire (%b).
function numeric(token) {
	const base = { x: 16, d: 10, b: 2 }[token[1].toLowerCase()];
	const values = token.slice(2);
	if (values.includes('-')) {
		const [from, to] = values.split('-');
		return `[${codePoint(parseInt(from, base))}-${codePoint(parseInt(to, base))}]`;
	}
	return values.split('.').map(value => codePoint(parseInt(value, base))).join('');
}

function codePoint(value) {
	return `\\u{${value.toString(16)}}`;
}

module.exports = Abnf;
