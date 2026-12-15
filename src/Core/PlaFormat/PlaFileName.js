const path = require('path');
const Abnf = require('../Abnf');
const PlanningError = require('../Planning/PlanningError');

// Nom d'un fichier de planning PlanInfo, grammaire recopiée du cahier des charges (5.8.1).
// L'ABNF ne tient pas compte de la casse, donc "s20_dom_alberti.PLA" est accepté
// et le type est remis en "Dom".
const GRAMMAR = new Abnf(`
nom-fichier = "S" semaine [ "_" semaine ] "_" type "_" nom ".pla"
semaine     = 1*2DIGIT
type        = "Dom" / "Int"
nom         = 1*( ALPHA / DIGIT / "-" )
`);

const MODEL = 'S<semaine>[_<semaine>]_<Dom|Int>_<nom>.pla, par exemple S20_Dom_Alberti.pla ou S1_19_Int_Gross.pla';

class PlaFileName {
	constructor(type, firstWeek, lastWeek, name) {
		this.type = type; // 'Dom' ou 'Int'
		this.firstWeek = firstWeek;
		this.lastWeek = lastWeek;
		this.name = name;
	}

	// Lit le nom d'un fichier, le dossier est ignoré.
	// Lève une PlanningError qui rappelle le modèle attendu.
	static parse(filePath) {
		const fileName = path.basename(filePath);
		if (!GRAMMAR.test('nom-fichier', fileName)) {
			throw invalid(filePath, 'le nom ne respecte pas le modèle');
		}

		// "S1_19_Int_Gross.pla" donne ["1", "19", "Int", "Gross"]. Aucun morceau ne contient "_".
		const parts = fileName.slice(1, -'.pla'.length).split('_');
		const name = parts.pop();
		const type = parts.pop().toLowerCase() === 'dom' ? 'Dom' : 'Int';
		const firstWeek = Number(parts[0]);
		const lastWeek = Number(parts[1] ?? parts[0]);

		const problem = weekProblem(firstWeek, lastWeek);
		if (problem) {
			throw invalid(filePath, problem);
		}
		return new PlaFileName(type, firstWeek, lastWeek, name);
	}

	// Nom du .pla créé par l'import iCalendar (SPEC_7) : "C. Gross" en semaine 45 donne S45_Int_Gross.pla.
	// On garde le dernier mot du nom (le nom de famille), sans accent ni caractère interdit.
	// Lève une PlanningError si la semaine n'existe pas ou si le nom ne donne aucun caractère utilisable.
	static forIntervenant(week, fullName) {
		const lastName = fullName.trim().split(/\s+/).pop()
			.normalize('NFD').replace(/\p{M}/gu, '')
			.replace(/[^A-Za-z0-9-]/g, '');

		const problem = weekProblem(week, week) || (GRAMMAR.test('nom', lastName) ? null : `le nom « ${fullName} » ne contient aucune lettre utilisable`);
		if (problem) {
			throw new PlanningError(`S${week}_Int_<nom>.pla`, 'impossible de nommer le planning de l\'intervenant', [
				{ reason: problem, expected: 'une semaine de 1 à 53 et un nom avec au moins une lettre, par exemple « C. Gross »' },
			]);
		}
		return new PlaFileName('Int', week, week, lastName);
	}

	isDomicile() {
		return this.type === 'Dom';
	}

	covers(week) {
		return week >= this.firstWeek && week <= this.lastWeek;
	}

	// "semaine 20" ou "semaines 21 à 52", pour les messages.
	describeWeeks() {
		return this.firstWeek === this.lastWeek
			? `semaine ${this.firstWeek}`
			: `semaines ${this.firstWeek} à ${this.lastWeek}`;
	}

	toString() {
		const weeks = this.firstWeek === this.lastWeek ? this.firstWeek : `${this.firstWeek}_${this.lastWeek}`;
		return `S${weeks}_${this.type}_${this.name}.pla`;
	}
}

function weekProblem(firstWeek, lastWeek) {
	for (const week of [firstWeek, lastWeek]) {
		if (!Number.isInteger(week) || week < 1 || week > 53) {
			return `la semaine ${week} n'existe pas, une semaine va de 1 à 53`;
		}
	}
	if (firstWeek > lastWeek) {
		return `la semaine de début (${firstWeek}) est après la semaine de fin (${lastWeek})`;
	}
	return null;
}

function invalid(filePath, reason) {
	return new PlanningError(filePath, 'nom de fichier invalide', [{ reason, expected: MODEL }]);
}

module.exports = PlaFileName;
