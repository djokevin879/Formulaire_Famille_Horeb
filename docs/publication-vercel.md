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
```

Voir `.env.example`. **Ne jamais** mettre de secret `VITE_*` (c'est public) ; n'y
mettre que `VITE_EMAILJS_*`. Les clés Neon (`DATABASE_URL`, `NEON_*`) ne sont **ni**
nécessaires ni lues. `.env.local` n'est pas commité.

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

`/admin` = `#/admin`, cadenas **local** `sessionStorage`, IndexedDB **non chiffré**.
**Pas** une frontière de sécurité. Voir `docs/code-secours.md`. Pour une vraie
protection en ligne, ajouter un backend.
