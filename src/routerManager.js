const cli = require('@caporal/core').default;

// Numéro de semaine tapé en ligne de commande. Hors de 1 à 53, Caporal affiche ce message
// comme une erreur d'usage et la commande n'est pas lancée.
// L'année n'est pas vérifiée ici : la semaine 53 n'existe pas toutes les années, l'endpoint s'en charge.
const week = { validator: value => {
	if (!/^\d+$/.test(value) || value < 1 || value > 53) {
		throw new Error(`semaine « ${value} » invalide : un numéro de 1 à 53 est attendu`);
	}
	return Number(value);
} };

cli
	.name('dernier-soufle')
	.version('0.1.0')

	.command('check', 'Vérifie qu\'un ou plusieurs fichiers .pla respectent le format PlanInfo (SPEC_1)')
	.argument('<files...>', 'Fichiers .pla à vérifier')
	.action(require('./Endpoint/check'))

	.command('show', 'Affiche le planning d\'une semaine (SPEC_2)')
	.argument('<file>', 'Fichier .pla')
	.argument('<week>', 'Numéro de semaine, de 1 à 53', week)
	.action(require('./Endpoint/show'))

	.command('conflicts', 'Liste les conflits entre plannings pour une semaine (SPEC_3)')
	.argument('<dir>', 'Dossier des plannings (planningDom et planningInterv)')
	.argument('<week>', 'Numéro de semaine, de 1 à 53', week)
	.action(require('./Endpoint/conflicts'))

	.command('chart-interventions', 'Graphique SVG du nombre d\'interventions par semaine (SPEC_4)')
	.argument('<dir>', 'Dossier des plannings')
	.argument('<from>', 'Semaine de début', week)
	.argument('<to>', 'Semaine de fin', week)
	.argument('<svg>', 'Fichier SVG à écrire')
	.option('-d, --domicile <name>', 'Ne compter qu\'un seul domicile')
	.action(require('./Endpoint/chart-interventions'))

	.command('chart-intervenants', 'Graphique SVG du nombre d\'intervenants par jour pour un domicile (SPEC_5)')
	.argument('<dir>', 'Dossier des plannings')
	.argument('<domicile>', 'Nom du domicile, par exemple "M. Alberti"')
	.argument('<week>', 'Numéro de semaine, de 1 à 53', week)
	.argument('<svg>', 'Fichier SVG à écrire')
	.action(require('./Endpoint/chart-intervenants'))

	.command('export', 'Exporte un planning .pla au format iCalendar (SPEC_6)')
	.argument('<file>', 'Fichier .pla')
	.option('-y, --year <year>', 'Année du planning (par défaut l\'année en cours)')
	.option('-o, --out <path>', 'Fichier .ics à écrire (par défaut le même nom en .ics)')
	.action(require('./Endpoint/export'))

	.command('import', 'Convertit un fichier iCalendar en planning .pla d\'intervenant (SPEC_7)')
	.argument('<ics>', 'Fichier .ics')
	.argument('<year>', 'Année, sur quatre chiffres')
	.argument('<week>', 'Numéro de semaine, de 1 à 53', week)
	.argument('<name>', 'Nom de l\'intervenant')
	.argument('<job>', 'Fonction de l\'intervenant')
	.option('-d, --dir <dir>', 'Dossier des plannings, pour signaler les conflits')
	.option('-o, --out <path>', 'Fichier .pla à écrire (par défaut S<semaine>_Int_<Nom>.pla)')
	.action(require('./Endpoint/import'));

module.exports = cli;
