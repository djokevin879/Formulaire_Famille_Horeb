# Accès responsable — secret partagé

## Problème corrigé

Le verrou local était enregistré dans **IndexedDB**, donc **propre à chaque appareil**.
Sur un appareil vierge, l'application proposait « Créer l'accès responsable » : n'importe
qui pouvait définir un code et entrer dans l'annuaire. Ce mode d'auto-création a été
**supprimé**.

## Fonctionnement actuel

- Un **secret administrateur** est défini une fois au déploiement, via deux variables
  `VITE_ADMIN_SEL` (sel) et `VITE_ADMIN_HASH` (empreinte PBKDF2-SHA256, 150 000 itérations).
- Elles sont **inlinées dans le bundle** au build : le secret est donc **identique sur
  tous les appareils**, sans backend.
- Sur un appareil vierge, l'écran demande **le secret** — aucun formulaire de création
  n'est proposé.
- Sur un appareil qui possède déjà un code local, le code local est demandé, avec un lien
  permettant d'utiliser le secret partagé à la place.
- **Cinq échecs** sur le secret partagé imposent **30 secondes** d'attente (clés
  `sessionStorage` `jconnect.echecsSecret` / `jconnect.attenteSecret`).
- Si les variables ne sont pas définies, l'accès est **refusé** (fail closed) avec un
  message « Secret d'administration non configuré ».

Le code de secours envoyé par email ne réinitialise que le **code local** d'un appareil
qui en possède déjà un ; il ne remplace pas le secret partagé. Voir `docs/code-secours.md`.

## Générer la paire sel / empreinte

```bash
node scripts/generer-hash-admin.mjs "une-phrase-secrete-longue"
```

Le script affiche :

```
VITE_ADMIN_SEL=...
VITE_ADMIN_HASH=...
```

- Copier ces **deux lignes** dans `.env.local` (local) **et** dans Vercel → Project
  Settings → Environment Variables (Production **et** Preview), **avant** le build.
- **Ne jamais** mettre la phrase secrète dans le dépôt ni dans Vercel : seules
  l'empreinte et son sel sont publics (inlinés dans le JS).
- Utiliser une phrase d'au moins 12 caractères, idéalement aléatoire. Le script en
  génère une si aucun argument n'est fourni.
- Pour la changer : régénérer la paire, remplacer les variables, **redéployer**. L'ancien
  secret cesse immédiatement de fonctionner.

## Secret oublié (rappel par email)

Sur l'écran « Accès responsable », le lien **« Secret oublié ? »** envoie un **indice**
par EmailJS. Le mail ne contient **jamais** le secret : seulement son début, sa fin et
sa longueur (« commence par `8QHk`, se termine par `ztDu`, 33 caractères »). Une boîte
mail compromise ne suffit donc pas à entrer.

Garde-fous (`src/lib/rappel-admin.js`, compteurs dans `localStorage`) :

- **10 minutes** minimum entre deux demandes ;
- **2 envois maximum** sur 24 h glissantes ;
- compteurs cloisonnés par configuration (`jconnect.rappel.<sel>`), conservés même si
  la session est effacée.

Pour une récupération complète, il faut toujours le secret, ou régénérer la paire
(`node scripts/generer-hash-admin.mjs`) puis redéployer.

Le modèle EmailJS reçoit `code_secours` (l'indice), `date_envoi` et `rappel=oui`.
Il peut afficher un texte conditionnel avec `{{#if rappel}}`. Voir `docs/code-secours.md`.

## Limite à connaître

Sans backend, l'empreinte reste lisible dans le bundle : une personne motivée peut
tenter une attaque hors ligne. Une phrase longue et aléatoire rend cela impractical.
Les fiches et photos restent par ailleurs dans IndexedDB **non chiffré**. Pour une
frontière de sécurité réelle (données chiffrées, authentification serveur), il faut
ajouter un backend.
