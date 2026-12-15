// Semaines numérotées selon la norme ISO 8601 (glossaire du sujet) : du lundi au dimanche,
// la semaine 1 est celle qui contient le premier jeudi de l'année. Une année compte 52 ou 53 semaines,
// et la semaine 1 de 2026 commence le lundi 29 décembre 2025.
//
// Les dates sont des Date à minuit UTC, utilisées comme simples dates de calendrier :
// pas de fuseau horaire, donc pas de surprise au changement d'heure.
const DAY = 24 * 60 * 60 * 1000;

class IsoWeek {
	// Nombre de semaines de l'année : le 28 décembre est toujours dans la dernière.
	static weeksInYear(year) {
		return IsoWeek.weekOf(new Date(Date.UTC(year, 11, 28))).week;
	}

	// Explique pourquoi l'année ou la semaine n'existe pas, ou renvoie null si tout va bien (SPEC_6, SPEC_7).
	static problem(year, week) {
		if (!Number.isInteger(year) || year < 1000 || year > 9999) {
			return `l'année ${year} doit être un nombre à quatre chiffres`;
		}
		if (!Number.isInteger(week) || week < 1 || week > 53) {
			return `la semaine ${week} n'existe pas, une semaine va de 1 à 53`;
		}
		if (week > IsoWeek.weeksInYear(year)) {
			return `la semaine ${week} n'existe pas en ${year}, qui ne compte que ${IsoWeek.weeksInYear(year)} semaines`;
		}
		return null;
	}

	// Date d'un jour de la semaine : day vaut 0 pour lundi, 6 pour dimanche.
	static dateOf(year, week, day = 0) {
		const problem = IsoWeek.problem(year, week);
		if (problem) {
			throw new Error(`Date impossible : ${problem}.`);
		}
		const january4 = Date.UTC(year, 0, 4); // toujours dans la semaine 1
		const mondayOfWeek1 = january4 - weekday(january4) * DAY;
		return new Date(mondayOfWeek1 + ((week - 1) * 7 + day) * DAY);
	}

	// Année ISO et numéro de semaine d'une date. Le 1er janvier 2027 est dans la semaine 53 de 2026.
	static weekOf(date) {
		const time = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
		const thursday = time + (3 - weekday(time)) * DAY; // le jeudi de la même semaine donne l'année
		const year = new Date(thursday).getUTCFullYear();
		const firstThursday = Date.UTC(year, 0, 4) + (3 - weekday(Date.UTC(year, 0, 4))) * DAY;
		return { year, week: 1 + Math.round((thursday - firstThursday) / (7 * DAY)) };
	}
}

// 0 pour lundi à 6 pour dimanche.
function weekday(time) {
	return (new Date(time).getUTCDay() + 6) % 7;
}

module.exports = IsoWeek;
