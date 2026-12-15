const path = require('path');

// Nom d'un fichier de planning PlanInfo (cahier des charges, 5.8.1) :
//   S<semaine>[_<semaine>]_<Dom|Int>_<nom>.pla
// En ABNF les textes entre guillemets ne tiennent pas compte de la casse,
// donc "s20_dom_alberti.PLA" est accepté et le type est remis en "Dom".
const PATTERN = /^S(\d{1,2})(?:_(\d{1,2}))?_(Dom|Int)_([A-Za-z0-9-]+)\.pla$/i;
const MODEL = 'S<semaine>[_<semaine>]_<Dom|Int>_<nom>.pla, par exemple S20_Dom_Alberti.pla ou S1_19_Int_Gross.pla';

class FileName {
	constructor(type, firstWeek, lastWeek, name) {
		this.type = type; // 'Dom' ou 'Int'
		this.firstWeek = firstWeek;
		this.lastWeek = lastWeek;
		this.name = name;
	}

	// Lit le nom d'un fichier, le dossier est ignoré.
	// Lève une erreur en français qui rappelle le modèle attendu.
	static parse(filePath) {
		const match = path.basename(filePath).match(PATTERN);
		if (!match) {
			throw invalid(filePath, 'Le nom ne respecte pas le modèle.');
		}

		const firstWeek = Number(match[1]);
		const lastWeek = match[2] ? Number(match[2]) : firstWeek;
		const problem = weekProblem(firstWeek, lastWeek);
		if (problem) {
			throw invalid(filePath, problem);
		}

		const type = match[3].toLowerCase() === 'dom' ? 'Dom' : 'Int';
		return new FileName(type, firstWeek, lastWeek, match[4]);
	}

	// Nom du .pla créé par l'import iCalendar (SPEC_7) : "C. Gross" en semaine 45 donne S45_Int_Gross.pla.
	// On garde le dernier mot du nom (le nom de famille), sans accent ni caractère interdit.
	static forIntervenant(week, fullName) {
		const lastName = fullName.trim().split(/\s+/).pop()
			.normalize('NFD').replace(/[̀-ͯ]/g, '')
			.replace(/[^A-Za-z0-9-]/g, '');

		const problem = weekProblem(week, week) || (lastName ? null : `Le nom "${fullName}" ne contient aucune lettre utilisable.`);
		if (problem) {
			throw new Error(`Impossible de nommer le planning de l'intervenant. ${problem}`);
		}
		return new FileName('Int', week, week, lastName);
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
			return `La semaine ${week} n'existe pas : une semaine va de 1 à 53.`;
		}
	}
	if (firstWeek > lastWeek) {
		return `La semaine de début (${firstWeek}) est après la semaine de fin (${lastWeek}).`;
	}
	return null;
}

function invalid(filePath, cause) {
	return new Error(`${filePath} : nom de fichier invalide. ${cause} Modèle attendu : ${MODEL}.`);
}

module.exports = FileName;
