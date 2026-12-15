// Erreur sur un fichier de planning, expliquée en français (SPEC_NF_5) : le fichier concerné,
// puis pour chaque problème la ligne, la cause et la correction attendue.
//
//   S20_Int_Gross.pla : contenu invalide, fichier refusé.
//     ligne 18 (créneau 07h30) : texte « 8h » après la septième case. Attendu : rien après le dernier « ; ».
class PlanningError extends Error {
	// problems : liste de { line, where, reason, expected }. Seul reason est obligatoire.
	//   line      numéro de la ligne fautive
	//   where     précision sur la ligne, par exemple "créneau 07h30, mardi"
	//   reason    la cause, sans point final
	//   expected  la correction attendue, sans point final
	constructor(file, summary, problems) {
		const details = problems.map(problem => `  ${PlanningError.describe(problem)}`);
		super([`${file} : ${summary}.`, ...details].join('\n'));
		this.name = 'PlanningError';
		this.file = file;
		this.summary = summary;
		this.problems = problems;
	}

	// Un problème sur une ligne de texte : "ligne 18 (créneau 07h30) : cause. Attendu : correction."
	static describe({ line, where, reason, expected }) {
		const place = line ? `ligne ${line}${where ? ` (${where})` : ''} : ` : '';
		const fix = expected ? ` Attendu : ${expected}.` : '';
		return `${place}${reason}.${fix}`;
	}
}

module.exports = PlanningError;
