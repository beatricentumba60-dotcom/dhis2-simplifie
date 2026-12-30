# DHIS2 SIMPLIFIE

Indicateurs de santé publique de la RDC calculés à partir des données brutes de snisrdc.com : 89 indicateurs, qualité des données, changements par compte. Chaque nuit, GitHub lit DHIS2 (lecture seule), chiffre les données et publie l'application. Aucune donnée en clair n'est déposée ici.

## Mise en place (une fois)

1. **Dépôt.** Sur github.com : New repository, nom `dhis2-simplifie`, Public. Puis « uploading an existing file » : glissez le contenu de ce dossier (`.github`, `publier`, `site`, `README.md`) et validez.
   Si `.github` n'apparaît pas après l'envoi : Add file, Create new file, nom `.github/workflows/publier.yml`, collez le contenu du fichier du même nom.
2. **Jeton DHIS2.** Sur snisrdc.com : votre profil, « Jetons d'accès personnels », nouveau jeton de type **serveur / script**, méthode **GET seulement**, sans liste d'adresses IP, avec une date d'expiration.
3. **Secrets.** Dans le dépôt : Settings, Secrets and variables, Actions, New repository secret.
   - `DHIS2_JETON` : le jeton.
   - `MOT_DE_PASSE` : le mot de passe d'équipe, long (au moins 5 mots au hasard, 12 caractères au minimum).
4. **Premier lancement.** Onglet Actions, « Publication DHIS2 SIMPLIFIE », Run workflow. Il peut durer jusqu'à deux heures.
5. **Site.** Settings, Pages : Deploy from a branch, branche `gh-pages`, dossier `/ (root)`. L'adresse est `https://VOTRE-COMPTE.github.io/dhis2-simplifie/`.

Ouvrez l'adresse, saisissez le mot de passe d'équipe, puis installez l'application (feuille Connexion).

## Fonctionnement

- Publication chaque nuit vers 4 h 23, heure de Lubumbashi. À la demande : Actions, Run workflow.
- Chaque nuit : les 3 derniers mois et les changements des 3 derniers jours, puis les mois qui manquent, du plus récent au plus ancien. L'historique remonte à janvier 2017 et peut demander plusieurs semaines : le serveur est lent sur les années anciennes. Run workflow, le soir, accélère la reprise.
- Réglages dans `publier/reglages.json` : `premier_mois` (par exemple `202001` pour un historique plus court), `changements` (`true` ou `false`).
- Changer le mot de passe : modifiez le secret `MOT_DE_PASSE`, puis Run workflow. Tout est relu et rechiffré.
- GitHub suspend une tâche planifiée après 60 jours sans activité dans le dépôt : il prévient par e-mail, un clic la relance.

## Années 2017 à 2024

- DHIS2 ne contient pas de données mensuelles avant 2017.
- Les canevas ont changé en 2024 (tuberculose) et 2025 (autres programmes) ; l'application choisit les bons éléments selon l'année (`avant` dans `site/js/indicateurs.js`).
- Tuberculose avant 2024 : rapports trimestriels. Les indicateurs s'affichent par trimestre, semestre ou année, pas par mois.
- Complétude et promptitude avant 2025 : aucun rapport enregistré comme reçu dans DHIS2 (vérifié en 2020 et 2022) ; l'application affiche « Pas de données » plutôt que 0 %.
- Planification familiale avant 2025 : nouvelles acceptantes et renouvellements, sans détail par méthode. Série non comparable à 2025.
- Populations : elles ont été révisées plusieurs fois. Une couverture peut changer brusquement d'une année à l'autre sans changement réel.

## Sécurité

- Ne mettez jamais le jeton, le mot de passe ou un classeur rempli dans un fichier du dépôt : il est public.
- Les fichiers publiés sont chiffrés (AES-256-GCM, clé tirée du mot de passe par PBKDF2). N'importe qui peut les télécharger et essayer des mots de passe : seule sa longueur les protège.
- Les changements contiennent des noms de comptes DHIS2. Mettez `"changements": false` si l'équipe ne doit pas les voir.
- En cas de doute : supprimez le jeton dans DHIS2, puis changez le mot de passe.

## Autres façons de lire les données

La feuille Connexion permet aussi d'importer le classeur `Tableau_de_bord_SNIS_DHIS2.xlsx`, ou de se connecter directement à DHIS2 si son administrateur autorise l'adresse du site (CORS).
