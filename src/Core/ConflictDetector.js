const path = require('path');
const PlaFileContent = require('./PlaFormat/PlaFileContent');
const Intervention = require('./Planning/Intervention');

const SIMULTANEOUS = 'affectation simultanée'; // même intervenant dans deux domiciles en même temps
const UNMATCHED = 'sans correspondance';       // case présente d'un côté (domicile ou intervenant), pas de l'autre
const BUSY = 'intervenant déjà prévu';         // événement importé alors qu'un domicile attend l'intervenant (SPEC_7)

// Cherche les conflits entre les plannings d'une même semaine (SPEC_3).
// Un domicile est reconnu par son nom et son adresse, un intervenant par son nom,
// sans tenir compte de la casse ni des espaces en trop.
//
// Un conflit est un objet { type, day, firstSlot, lastSlot, plannings, cells } :
// les créneaux qui se suivent pour un même conflit sont regroupés, et cells[i] est
// le contenu de la case de plannings[i] (domicile d'abord pour "sans correspondance").
class ConflictDetector {
	static SIMULTANEOUS = SIMULTANEOUS;
	static UNMATCHED = UNMATCHED;
	static BUSY = BUSY;

	// domiciles, intervenants : les Planning qui couvrent la semaine étudiée.
	// Renvoie { conflicts, unverifiable } : unverifiable liste les avertissements « non vérifiable »,
	// quand un planning cité n'existe pas dans le dossier.
	static detect(domiciles, intervenants) {
		const intervenantByName = new Map(intervenants.map(planning => [normalize(planning.name), planning]));
		const domicileByKey = new Map(domiciles.map(planning => [domicileKey(planning.name, planning.detail), planning]));
		const found = [];
		const missing = new Map(); // planning absent -> { subject, citedBy }

		for (let day = 0; day < PlaFileContent.DAYS.length; day++) {
			for (let slot = 0; slot < PlaFileContent.SLOTS; slot++) {
				const add = (type, plannings, cells) => found.push({ type, day, slot, plannings, cells });

				// Chaque domicile cite un intervenant : il doit aussi être prévu chez lui, et nulle part ailleurs.
				const domicilesByIntervenant = new Map();
				for (const domicile of domiciles) {
					const text = domicile.cell(day, slot);
					if (isEmpty(text)) {
						continue;
					}
					const name = cellOf(text).inside();
					const key = normalize(name);
					domicilesByIntervenant.set(key, [...(domicilesByIntervenant.get(key) ?? []), domicile]);

					const intervenant = intervenantByName.get(key);
					if (!intervenant) {
						noteMissing(missing, `Int ${key}`, `aucun planning d'intervenant pour « ${name} »`, domicile);
					} else if (!citesDomicile(intervenant.cell(day, slot), domicile)) {
						add(UNMATCHED, [domicile, intervenant], [text, intervenant.cell(day, slot)]);
					}
				}
				for (const plannings of domicilesByIntervenant.values()) {
					if (plannings.length > 1) {
						add(SIMULTANEOUS, plannings, plannings.map(planning => planning.cell(day, slot)));
					}
				}

				// Chaque intervenant cite un domicile : celui-ci doit le citer aussi.
				for (const intervenant of intervenants) {
					const text = intervenant.cell(day, slot);
					if (isEmpty(text)) {
						continue;
					}
					const cell = cellOf(text);
					const domicile = domicileByKey.get(domicileKey(cell.label(), cell.inside()));
					if (!domicile) {
						noteMissing(missing, `Dom ${domicileKey(cell.label(), cell.inside())}`, `aucun planning de domicile pour « ${text} »`, intervenant);
					} else if (!citesIntervenant(domicile.cell(day, slot), intervenant)) {
						add(UNMATCHED, [domicile, intervenant], [domicile.cell(day, slot), text]);
					}
				}
			}
		}

		const unverifiable = [...missing.values()].map(({ subject, citedBy }) => `${subject}, cité par ${[...citedBy].join(', ')} : non vérifiable`);
		return { conflicts: groupConsecutive(found), unverifiable };
	}

	// SPEC_7 : créneaux où l'intervenant a un événement dans son planning importé, alors qu'un
	// planning de domicile le prévoit au même moment. Les conflits ont la même forme que ceux de detect.
	static detectBusy(domiciles, intervenant) {
		const found = [];
		for (let day = 0; day < PlaFileContent.DAYS.length; day++) {
			for (let slot = 0; slot < PlaFileContent.SLOTS; slot++) {
				const text = intervenant.cell(day, slot);
				if (isEmpty(text)) {
					continue;
				}
				for (const domicile of domiciles) {
					if (citesIntervenant(domicile.cell(day, slot), intervenant)) {
						found.push({ type: BUSY, day, slot, plannings: [domicile, intervenant], cells: [domicile.cell(day, slot), text] });
					}
				}
			}
		}
		return groupConsecutive(found);
	}

	// "lundi 06h30-07h00, sans correspondance : S20_Dom_Alberti.pla « Infirmière (C. Gross) », S20_Int_Gross.pla « vide »"
	static describe(conflict) {
		const time = `${PlaFileContent.slotTime(conflict.firstSlot)}-${PlaFileContent.slotTime(conflict.lastSlot + 1)}`;
		const where = conflict.plannings.map((planning, i) => `${path.basename(planning.path)} « ${conflict.cells[i]} »`);
		return `${PlaFileContent.DAYS[conflict.day]} ${time}, ${conflict.type} : ${where.join(', ')}`;
	}
}

const normalize = Intervention.normalize;

// Retient un planning cité mais absent du dossier, avec les plannings qui le citent.
function noteMissing(missing, key, subject, citedBy) {
	if (!missing.has(key)) {
		missing.set(key, { subject, citedBy: new Set() });
	}
	missing.get(key).citedBy.add(citedBy.name);
}

function isEmpty(text) {
	return /^vide$/i.test(text);
}

// Intervention d'un seul créneau, pour lire le texte avant et entre les parenthèses d'une case.
function cellOf(text) {
	return new Intervention(0, 0, 0, text);
}

function domicileKey(name, address) {
	return `${normalize(name)}|${normalize(address)}`;
}

// La case du planning d'intervenant désigne-t-elle ce domicile ?
function citesDomicile(text, domicile) {
	return !isEmpty(text) && domicileKey(cellOf(text).label(), cellOf(text).inside()) === domicileKey(domicile.name, domicile.detail);
}

// La case du planning de domicile désigne-t-elle cet intervenant ?
function citesIntervenant(text, intervenant) {
	return !isEmpty(text) && normalize(cellOf(text).inside()) === normalize(intervenant.name);
}

// Un même conflit (type, jour, plannings et contenus identiques) sur des créneaux qui se suivent
// devient un seul conflit. Le résultat reste trié par jour puis par heure.
function groupConsecutive(found) {
	const conflicts = [];
	const last = new Map();
	for (const { type, day, slot, plannings, cells } of found) {
		const key = [type, day, ...plannings.map(planning => planning.path), ...cells].join('\n');
		const previous = last.get(key);
		if (previous && previous.lastSlot === slot - 1) {
			previous.lastSlot = slot;
		} else {
			const conflict = { type, day, firstSlot: slot, lastSlot: slot, plannings, cells };
			conflicts.push(conflict);
			last.set(key, conflict);
		}
	}
	return conflicts;
}

module.exports = ConflictDetector;
