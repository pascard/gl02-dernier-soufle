# Dernier Souffle

Un outil en ligne de commande pour les plannings PlanInfo de l'association Adom (projet GL02, sujet A).

Il sait vérifier un planning `.pla`, l'afficher, trouver les conflits entre plannings,
faire des graphiques pour le rapport d'activité, et échanger les plannings avec un agenda (fichiers `.ics`).

## Installation

Il faut Node.js 18 ou plus récent.

```bash
git clone https://github.com/pascard/gl02-dernier-soufle.git
cd gl02-dernier-soufle
npm install
```

## Lancer les tests

```bash
npm test
```

Pour ne lancer qu'une partie des tests :

```bash
node src/testManager.js Planning    # un seul fichier : Planning.test.js
node src/testManager.js Endpoint    # tout un dossier
```

## Les commandes

| Commande | À quoi elle sert |
| --- | --- |
| `check` | vérifier qu'un ou plusieurs fichiers `.pla` sont valides |
| `show` | afficher le planning d'une semaine |
| `conflicts` | trouver les conflits entre les plannings d'un dossier |
| `chart-interventions` | graphique du nombre d'interventions par semaine |
| `chart-intervenants` | graphique du nombre d'intervenants par jour chez un domicile |
| `export` | transformer un planning `.pla` en agenda `.ics` |
| `import` | transformer un agenda `.ics` en planning `.pla` |

Pour voir les arguments d'une commande :

```bash
node main.js help
node main.js help export
```

## Essayer avec les exemples

Le dossier `exemple/` contient de quoi tout tester :

- `plannings/` : un dossier de plannings comme celui de PlanInfo, avec des conflits volontaires en semaine 20 ;
- `invalides/` : des fichiers cassés, pour voir les messages d'erreur ;
- `agendas/` : un agenda `.ics` à importer ;
- `exports/` : les fichiers déjà produits par les commandes ci-dessous, si vous voulez juste regarder.

Les commandes écrivent leurs fichiers dans `sortie/`. Créez ce dossier une fois :

```bash
mkdir -p sortie
```

Puis copiez les commandes une par une :

```bash
# Vérifier les plannings (tout est valide)
node main.js check exemple/plannings/planningDom/*.pla exemple/plannings/planningInterv/*.pla

# Voir comment les erreurs sont expliquées
node main.js check exemple/invalides/*.pla

# Afficher le planning de M. Alberti en semaine 20
node main.js show exemple/plannings/planningDom/S20_Dom_Alberti.pla 20

# Trouver les conflits de la semaine 20
node main.js conflicts exemple/plannings 20

# Graphique des interventions, semaines 17 à 23 (tous les domiciles, puis M. Alberti seulement)
node main.js chart-interventions exemple/plannings 17 23 sortie/interventions.svg
node main.js chart-interventions exemple/plannings 17 23 sortie/interventions-alberti.svg -d "M. Alberti"

# Graphique des intervenants par jour chez M. Alberti, semaine 20
node main.js chart-intervenants exemple/plannings "M. Alberti" 20 sortie/intervenants.svg

# Exporter le planning de M. Alberti vers un agenda
node main.js export exemple/plannings/planningDom/S20_Dom_Alberti.pla -y 2026 -o sortie/alberti.ics

# Importer l'agenda de L. Petit pour la semaine 20, en cherchant les conflits avec les domiciles
node main.js import exemple/agendas/agenda-petit.ics 2026 20 "L. Petit" "Aide ménagère" -d exemple/plannings -o sortie/S20_Int_Petit.pla
```

Par exemple, `show` affiche :

```
info: Domicile « M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint », semaine 20
  lundi       07h00-08h00 Infirmière (C. Gross)
              12h00-13h00 Repas(Sodoxa)
  mardi       09h00-10h00 Aide-soignante (A. Dupont)
  mercredi    12h00-13h00 Repas(Sodoxa)
  jeudi       09h00-10h00 Aide-soignante (A. Dupont)
  vendredi    07h00-07h30 Infirmière (C. Gross)
              12h00-13h00 Repas (SODOXA)
  samedi      aucune intervention
  dimanche    12h00-13h00 Repas(Sodoxa)
```

## Bon à savoir

- Les fichiers lus ne sont jamais modifiés.
- `import` ne remplace jamais un `.pla` qui existe déjà. Pour relancer l'exemple, supprimez d'abord `sortie/S20_Int_Petit.pla`.
- Sans `-y`, `export` prend l'année en cours. Sans `-o`, le fichier est écrit à côté du planning.
- Les semaines suivent la norme ISO : la semaine 1 de 2026 commence le lundi 29 décembre 2025.
- Avec `npm start`, ajoutez `--` avant la commande : `npm start -- show fichier.pla 20`.
- En cas d'erreur, le code de sortie vaut 1.

## Organisation du code

```
main.js               point d'entrée
src/routerManager.js  relie chaque commande à son endpoint
src/Endpoint/         une commande = un fichier (check.js, show.js, ...)
src/Core/             les objets qui font le vrai travail (plannings, grammaires, iCalendar, graphiques)
src/Test/             les tests, rangés comme le code
```

## Limites connues

- À l'import, le fuseau horaire (`TZID`) est ignoré : les heures sont lues comme des heures de Paris. Les occurrences annulées (`EXDATE`) ne sont pas lues.
- Les `.ics` produits n'ont pas encore été testés dans Thunderbird, Zimbra ou Google Agenda.
- Quelques messages d'erreur de Caporal restent en anglais (commande inconnue, argument manquant).
