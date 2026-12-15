const assert = require('node:assert');
const IsoWeek = require('../../../Core/ICalendar/IsoWeek');

// "2026-05-11" pour une Date à minuit UTC.
function day(date) {
	return date.toISOString().slice(0, 10);
}

function utc(text) {
	return new Date(`${text}T00:00:00Z`);
}

module.exports = {
	'la semaine 1 de 2026 commence le 29 décembre 2025 (conseil 6.1)': () => {
		assert.strictEqual(day(IsoWeek.dateOf(2026, 1)), '2025-12-29');
		assert.strictEqual(day(IsoWeek.dateOf(2026, 1, 6)), '2026-01-04');
	},

	'donne la date de chaque jour d\'une semaine': () => {
		assert.strictEqual(day(IsoWeek.dateOf(2026, 20)), '2026-05-11');       // lundi
		assert.strictEqual(day(IsoWeek.dateOf(2026, 20, 2)), '2026-05-13');    // mercredi
		assert.strictEqual(day(IsoWeek.dateOf(2026, 20, 6)), '2026-05-17');    // dimanche
		assert.strictEqual(day(IsoWeek.dateOf(2026, 53, 4)), '2027-01-01');    // vendredi de la semaine 53
		assert.strictEqual(IsoWeek.dateOf(2026, 20).getUTCDay(), 1);           // un lundi
	},

	'compte 52 ou 53 semaines selon l\'année': () => {
		assert.strictEqual(IsoWeek.weeksInYear(2026), 53); // 1er janvier un jeudi
		assert.strictEqual(IsoWeek.weeksInYear(2020), 53); // bissextile, 1er janvier un mercredi
		assert.strictEqual(IsoWeek.weeksInYear(2025), 52);
		assert.strictEqual(IsoWeek.weeksInYear(2027), 52);
	},

	'trouve la semaine d\'une date, même à cheval sur deux années': () => {
		assert.deepStrictEqual(IsoWeek.weekOf(utc('2026-05-11')), { year: 2026, week: 20 });
		assert.deepStrictEqual(IsoWeek.weekOf(utc('2025-12-29')), { year: 2026, week: 1 });
		assert.deepStrictEqual(IsoWeek.weekOf(utc('2027-01-01')), { year: 2026, week: 53 });
		assert.deepStrictEqual(IsoWeek.weekOf(utc('2024-12-30')), { year: 2025, week: 1 });
		assert.deepStrictEqual(IsoWeek.weekOf(utc('2021-01-03')), { year: 2020, week: 53 });
	},

	'retrouve chaque semaine de 2020 à 2030 à partir de sa date': () => {
		for (let year = 2020; year <= 2030; year++) {
			for (let week = 1; week <= IsoWeek.weeksInYear(year); week++) {
				for (const weekday of [0, 6]) {
					assert.deepStrictEqual(IsoWeek.weekOf(IsoWeek.dateOf(year, week, weekday)), { year, week }, `${year} semaine ${week}`);
				}
			}
		}
	},

	'explique une année ou une semaine qui n\'existe pas': () => {
		assert.strictEqual(IsoWeek.problem(2026, 53), null);
		assert.strictEqual(IsoWeek.problem(2025, 53), 'la semaine 53 n\'existe pas en 2025, qui ne compte que 52 semaines');
		assert.strictEqual(IsoWeek.problem(2026, 0), 'la semaine 0 n\'existe pas, une semaine va de 1 à 53');
		assert.strictEqual(IsoWeek.problem(2026, 2.5), 'la semaine 2.5 n\'existe pas, une semaine va de 1 à 53');
		assert.strictEqual(IsoWeek.problem(26, 20), 'l\'année 26 doit être un nombre à quatre chiffres');
	},

	'refuse de donner la date d\'une semaine qui n\'existe pas': () => {
		assert.throws(() => IsoWeek.dateOf(2025, 53), /^Error: Date impossible : la semaine 53 n'existe pas en 2025/);
	},
};
