# J-Connect — Famille HorebFormulaire

Annuaire de recensement JADCI Béthel. Formulaire public en 4 étapes + espace responsable protégé.

## Stack santé

```bash
npm run typecheck   # tsc --noEmit (JS + JSDoc, checkJs)
npm run lint        # biome check .
npm run lint:fix    # biome check . --write
npm run test        # vitest run
npm run deadcode    # knip
npm run check       # typecheck + lint + tests + knip + npm audit --audit-level=high
```

`biome.json` et `knip.json` sont la source de vérité. Ne pas lancer `biome check --write`
sur `src/styles.css` : le formateur est désactivé, seul le lint JS est actif.

## Code de secours (EmailJS)

L’accès responsable peut être récupéré avec un code de secours envoyé par EmailJS.
Les trois identifiants vont dans `.env.local` (voir `.env.example`) :

```
VITE_EMAILJS_SERVICE_ID=
VITE_EMAILJS_TEMPLATE_ID=
VITE_EMAILJS_PUBLIC_KEY=
```

Procédure complète : `docs/code-secours.md`. Sans configuration, l’application reste
utilisable : le code de secours s’affiche et se télécharge, seul l’envoi est désactivé.

## Accès responsable (secret partagé)

L’espace responsable exige un **secret admin identique sur tous les appareils** :
`VITE_ADMIN_SEL` et `VITE_ADMIN_HASH` (générés par `node scripts/generer-hash-admin.mjs`).
Sans ces variables, l’accès est refusé (fail closed). Le mode « créer un accès » sur un
appareil vierge a été supprimé. Voir `docs/acces-responsable.md` et
`docs/publication-vercel.md`. Ne jamais committer la phrase secrète.

## Contraintes techniques

- Node 20+, Vite, Tailwind CSS 4, JavaScript ES modules + JSDoc, Vitest.
- Pas de React, pas de CDN, pas de police tierce.
- Mode atelier : IndexedDB uniquement, aucun backend dans le navigateur.
- Les options passées aux helpers UI (`el`, `champ`, `groupeChoix`, `ouvrirModale`)
  sont typées avec des propriétés optionnelles : ne pas les rendre obligatoires.

## Vérification avant de dire « terminé »

1. `npm run check` doit sortir en code 0.
2. Ouvrir http://localhost:5173/ et vérifier le rendu réel (formulaire, `/admin`).
3. Ne jamais annoncer un succès sans preuve visuelle ou sortie de commande.
