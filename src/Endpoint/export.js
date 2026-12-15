// SPEC_6 : exporter un planning .pla au format iCalendar.
module.exports = ({ args, options, logger }) => {
	const year = options.year || new Date().getFullYear();
	logger.warn(`export ${args.file} pour ${year} : pas encore implémenté`);
};
