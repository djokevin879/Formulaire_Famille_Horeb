# Publier J-Connect sur Vercel

J-Connect est une **SPA statique sans backend** (Vite → `dist`, routing par `#`).
Rien d'autre à déployer. `vercel.json` fournit `buildCommand`, `outputDirectory`,
un rewrite SPA et les en-têtes de sécurité (CSP, `nosniff`, `X-Frame-Options`,
`Referrer-Policy`, `Permissions-Policy`, `HSTS`).

## Variables d'environnement

Définir dans **Vercel → Project Settings → Environment Variables**, pour **Production**
et **Preview**, **avant** le build (les `VITE_*` sont inlinées au build) :

```
VITE_EMAILJS_SERVICE_ID=
VITE_EMAILJS_TEMPLATE_ID=
VITE_EMAILJS_PUBLIC_KEY=
VITE_ADMIN_SEL=
VITE_ADMIN_HASH=
```

`VITE_ADMIN_SEL` / `VITE_ADMIN_HASH` sont **obligatoires** : sans eux, l'espace
responsable est refusé sur tous les appareils (fail closed). Générer la paire avec
`node scripts/generer-hash-admin.mjs "<phrase secrète>"` et lire
`docs/acces-responsable.md`. La phrase secrète elle-même ne va **jamais** dans le
dépôt ni dans Vercel : seules l'empreinte et son sel y sont inlinés au build.

Les clés Neon (`DATABASE_URL`, `NEON_*`) ne sont **ni** nécessaires ni lues.
`.env.local` n'est pas commité.

## EmailJS (après déploiement)

- Ajouter le domaine Vercel (`https://<projet>.vercel.app`, plus les domaines
  custom) aux **allowed origins** du service EmailJS.
- Modèle `template_…` : destinataire en dur, `{{code_secours}}`, `{{date_envoi}}`,
  pas de `{{to_email}}`. Voir `docs/code-secours.md`.
- `connect-src https://api.emailjs.com` est déjà dans la CSP.

## Déployer

```bash
npm run check      # typecheck + lint + tests + knip + npm audit --audit-level=high
npx vercel         # prévisualisation
npx vercel --prod  # production
```

Ou connecter le repo GitHub dans Vercel (build `npm run build`, output `dist`,
`npm ci`, Node 20+). `vercel.json` est lu automatiquement.

## Accès responsable

`#/admin` exige le **secret administrateur partagé** (`VITE_ADMIN_HASH`), identique
sur tous les appareils : un visiteur ne peut pas créer son propre accès sur un
appareil vierge. Cinq échecs imposent 30 secondes d'attente. Le code de secours
par email ne sert qu'à réinitialiser le **code local** d'un appareil qui en a déjà
un. Voir `docs/acces-responsable.md` et `docs/code-secours.md`.

Limite : sans backend, l'empreinte est embarquée dans le bundle et les fiches
restent dans IndexedDB **non chiffré**. C'est un verrou dissuasif, pas un chiffrement.
Une protection cryptographique réelle demanderait un backend.
