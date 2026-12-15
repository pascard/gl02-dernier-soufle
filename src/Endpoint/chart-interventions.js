// SPEC_4 : graphique du nombre d'interventions par semaine.
module.exports = ({ args, options, logger }) => {
	const domicile = options.domicile ? ` (${options.domicile})` : '';
	logger.warn(`chart-interventions semaines ${args.from} à ${args.to}${domicile} : pas encore implémenté`);
};
