# Noël Quiz — installation

Cette première version comprend 100 questions, un salon multijoueur avec code, un chrono, la révélation des réponses, les points et un podium.

## Fichiers
- `index.html` : écrans du jeu
- `style.css` : design
- `app.js` : logique multijoueur
- `questions.js` : banque de 100 questions
- `firebase-config.js` : paramètres Firebase à compléter
- `database.rules.json` : règles de la base de données

## 1. Configurer Firebase
1. Ouvre https://console.firebase.google.com/ et crée un projet.
2. Ajoute une application Web (`</>`), puis copie les paramètres dans `firebase-config.js`.
3. Dans Firebase, ouvre **Realtime Database** et crée une base de données en région européenne.
4. Copie l'URL de la base dans `databaseURL` dans `firebase-config.js`.
5. Dans l'onglet **Règles**, colle `database.rules.json` et publie les règles.

### Sécurité importante
Les règles incluses sont ouvertes pour permettre un premier test rapide. N'utilise pas ces règles ouvertes pour une classe sur Internet : elles autorisent les visiteurs à lire et modifier les salons. Une version destinée à un usage réel doit ajouter Firebase Authentication et des règles de sécurité adaptées (idéalement avec une logique serveur).

## 2. Tester
Les modules JavaScript nécessitent un serveur local :
- Ouvre le dossier dans Visual Studio Code.
- Installe l'extension **Live Server**.
- Clique droit sur `index.html` puis **Open with Live Server**.
- Ouvre la page sur plusieurs appareils connectés au même réseau pour tester.

Pour que les élèves jouent depuis chez eux ou depuis des réseaux différents, publie ensuite le dossier sur GitHub Pages ou un hébergeur statique HTTPS.

## 3. Fonctionnement
- L'hôte crée une salle et partage le code à 6 caractères.
- Les élèves rejoignent avec leur pseudonyme avant le lancement.
- L'hôte lance la partie.
- Choix de 10, 20, 30, 50 ou 100 questions et de 10, 15, 20 ou 30 secondes.
- Chaque bonne réponse rapporte entre 500 et 1 000 points selon la rapidité ; une mauvaise réponse rapporte 0.
- L'hôte peut révéler avant la fin du chrono ou laisser le chrono déclencher la révélation.
- Les réponses et scores sont synchronisés en direct.
- L'hôte passe à la question suivante.
- Le podium et le classement s'affichent à la fin.
- L'hôte peut recommencer avec une nouvelle sélection aléatoire.

## 4. Limites de ce prototype
- Le navigateur de l'hôte doit rester ouvert : il déclenche la révélation automatique et les étapes.
- Le système est un prototype pédagogique, pas un service anti-triche.
- Les salons ne sont pas encore supprimés automatiquement.
- La reconnexion après fermeture de l'onglet n'est pas encore gérée.
- Le chrono est synchronisé à partir de l'heure de début partagée, mais la validation stricte du temps doit être déplacée côté serveur pour une version robuste.
