const Planning = require('../Core/Planning/Planning');
const PlanningError = require('../Core/Planning/PlanningError');
const PlanningFolder = require('../Core/Planning/PlanningFolder');
const PlaFileName = require('../Core/PlaFormat/PlaFileName');
const PlaFileContent = require('../Core/PlaFormat/PlaFileContent');
const IsoWeek = require('../Core/ICalendar/IsoWeek');
const IcsParser = require('../Core/ICalendar/IcsParser');
const ConflictDetector = require('../Core/ConflictDetector');

const { DAYS, slotTime } = PlaFileContent;

// SPEC_7 : convertit les événements d'un agenda iCalendar, pour une semaine, en planning .pla d'intervenant.
//   agenda.ics : semaine 45 de 2026, 3 événement(s) importé(s), 1 ignoré(s), 2 ajusté(s). Planning écrit dans S45_Int_Gross.pla.
// Avec -d, signale aussi les créneaux où l'intervenant est déjà prévu dans un planning de domicile.
// La semaine est déjà vérifiée par le routeur (1 à 53). Le .ics n'est jamais modifié, un .pla existant jamais remplacé.
module.exports = ({ args, options, logger }) => {
	const { year, week } = args;
	const ics = String(args.ics);
	const name = String(args.name).trim().replace(/\s+/g, ' ');
	const job = String(args.job).trim().replace(/\s+/g, ' ');
	try {
		const problem = IsoWeek.problem(year, week);
		if (problem) {
			throw new PlanningError(ics, `import impossible en semaine ${week} de ${year}`, [
				{ reason: problem, expected: 'une année sur quatre chiffres où cette semaine existe' },
			]);
		}
		const fileName = PlaFileName.forIntervenant(week, name);
		const out = options.out ? String(options.out) : fileName.toString();

		const { events, warnings } = IcsParser.load(ics);
		warnings.forEach(warning => logger.warn(warning));
		const ofTheWeek = events.filter(event => event.occursIn(year, week)).sort(byDayAndHour);
		if (ofTheWeek.length === 0) {
			logger.warn(`aucun événement dans la semaine ${week} de ${year} : le planning créé est vide.`);
		}

		const content = PlaFileContent.empty('Int', name, job);
		const adjusted = ofTheWeek.filter(event => place(event, content.cells, logger)).length;
		PlaFileContent.parse(content.toString(), 'Int', out); // le nom et la fonction doivent respecter le format .pla
		const planning = new Planning(out, fileName, content);
		const conflicts = options.dir ? busyConflicts(String(options.dir), week, planning, logger) : null;

		planning.save();
		logger.info(`${ics} : semaine ${week} de ${year}, ${ofTheWeek.length} événement(s) importé(s), ${warnings.length} ignoré(s), ${adjusted} ajusté(s). Planning écrit dans ${out}.`);
		if (conflicts && conflicts.length === 0) {
			logger.info(`aucun conflit avec les plannings de domicile de la semaine ${week}.`);
		} else if (conflicts) {
			logger.warn([`${conflicts.length} conflit(s) avec les plannings de domicile :`, ...conflicts.map(conflict => `  ${ConflictDetector.describe(conflict)}`)].join('\n'));
		}
	} catch (error) {
		if (!(error instanceof PlanningError)) throw error;
		logger.error(error.message);
		process.exitCode = 1;
	}
};

// Écrit l'événement dans les cases qu'il occupe, sous la forme « titre (lieu) ».
// Rend true si ses horaires ont été modifiés : arrondis à la demi-heure, coupés à minuit,
// ou cases déjà prises par un autre événement (elles gardent le premier).
function place(event, cells, logger) {
	const { day, firstSlot, lastSlot, adjusted } = event.toSlots();
	const text = event.toCellText();
	let overlaps = false;
	for (let slot = firstSlot; slot <= lastSlot; slot++) {
		if (cells[slot][day] === 'vide') {
			cells[slot][day] = text;
		} else {
			overlaps = true;
		}
	}
	if (overlaps) {
		logger.warn(`événement « ${text} » (${DAYS[day]} ${slotTime(firstSlot)}-${slotTime(lastSlot + 1)}) : il chevauche un autre événement, seules les cases libres sont remplies.`);
	}
	return adjusted || overlaps;
}

function byDayAndHour(a, b) {
	const slotsA = a.toSlots();
	const slotsB = b.toSlots();
	return slotsA.day - slotsB.day || slotsA.firstSlot - slotsB.firstSlot;
}

// Conflits avec les plannings de domicile de la semaine. Les fichiers invalides du dossier sont ignorés.
function busyConflicts(dir, week, planning, logger) {
	const folder = PlanningFolder.load(dir);
	folder.warnings.forEach(warning => logger.warn(`ignoré : ${warning.message}`));
	return ConflictDetector.detectBusy(folder.domiciles(week), planning);
}
