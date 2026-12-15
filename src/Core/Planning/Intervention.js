const PlaFileContent = require('../PlaFormat/PlaFileContent');

// Une intervention : des créneaux qui se suivent le même jour avec le même contenu de case.
//   planning de domicile     "Infirmière (C. Gross)"   fonction (intervenant)
//   planning d'intervenant   "M. Alberti (55 bis, rue Pinel, 99117 Tiloint)"   bénéficiaire (adresse)
class Intervention {
	constructor(day, firstSlot, lastSlot, text) {
		this.day = day;             // 0 pour lundi à 6 pour dimanche
		this.firstSlot = firstSlot; // 0 pour 00h00 à 47 pour 23h30
		this.lastSlot = lastSlot;   // dernier créneau occupé, compris
		this.text = text;           // contenu de la case
	}

	// "M. Alberti", " m.  alberti " et "M. ALBERTI" désignent la même personne (SPEC_3, SPEC_5).
	static normalize(name) {
		return name.trim().replace(/\s+/g, ' ').toLowerCase();
	}

	dayName() {
		return PlaFileContent.DAYS[this.day];
	}

	// "06h30"
	start() {
		return PlaFileContent.slotTime(this.firstSlot);
	}

	// Fin du dernier créneau : "07h00" pour une intervention qui commence à 06h30.
	end() {
		return PlaFileContent.slotTime(this.lastSlot + 1);
	}

	// Texte avant la parenthèse : la fonction (domicile) ou le bénéficiaire (intervenant).
	label() {
		return this.text.slice(0, this.text.indexOf('(')).trim();
	}

	// Texte entre parenthèses : l'intervenant (domicile) ou l'adresse (intervenant).
	inside() {
		return this.text.slice(this.text.indexOf('(') + 1, this.text.lastIndexOf(')'));
	}

	// Ligne affichée par SPEC_2 : "06h30-07h00 Infirmière (C. Gross)"
	toString() {
		return `${this.start()}-${this.end()} ${this.text}`;
	}
}

module.exports = Intervention;
