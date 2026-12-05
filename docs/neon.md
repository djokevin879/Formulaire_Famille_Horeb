# Collecte centralisée avec Neon (PostgreSQL)

Chaque jeune enregistre sa fiche **sur le serveur**, depuis son propre appareil.
L'administrateur voit l'ensemble de l'annuaire au même endroit. Les réglages du
verrou et le brouillon du formulaire restent, eux, dans le navigateur.

## Architecture

```
Navigateur (public)  ──POST /api/inscription──▶  Fonction Vercel  ──SQL──▶  Neon
Navigateur (admin)   ──GET/PATCH/DELETE /api/membres──▶  Fonction Vercel  ──SQL──▶  Neon
```

- **`DATABASE_URL`, `ADMIN_HASH`, `ADMIN_SEL`, `AUTH_SECRET`** ne sont **jamais**
  préfixées `VITE_` : elles sont lues uniquement par les fonctions de `api/` et
  n'entrent jamais dans le bundle.
- La session admin est un **cookie `__Host-jconnect`** signé HMAC-SHA256,
  `HttpOnly` + `Secure` + `SameSite=Strict`, valable 15 minutes.
- Toute route de lecture/écriture est protégée : sans cookie valide, `401`.

## 1. Créer la table

Ouvrir <https://console.neon.tech> → votre projet → **SQL Editor**, puis coller le
contenu de `docs/neon-schema.sql` et l'exécuter.

## 2. Variables d'environnement (Vercel → Settings → Environment Variables)

Pour **Production** *et* **Preview** :

| Variable | Rôle | Visible côté navigateur ? |
|---|---|---|
| `DATABASE_URL` | Chaîne de connexion Neon (pooled) | **Non** |
| `AUTH_SECRET` | Signature des cookies (`openssl rand -base64 32`) | **Non** |
| `ADMIN_SEL` | Sel PBKDF2 du secret admin | **Non** |
| `ADMIN_HASH` | Empreinte PBKDF2 du secret admin | **Non** |
| `VITE_ADMIN_SEL` | Même sel, pour le verrou d'écran local | Oui (public) |
| `VITE_ADMIN_HASH` | Même empreinte, pour le verrou d'écran local | Oui (public) |
| `VITE_EMAILJS_SERVICE_ID` | Envoi du code de secours | Oui |
| `VITE_EMAILJS_TEMPLATE_ID` | idem | Oui |
| `VITE_EMAILJS_PUBLIC_KEY` | idem | Oui |

Générer la paire admin :

```bash
node scripts/generer-hash-admin.mjs "ma-phrase-secrete-longue"
```

Le script affiche la phrase (à conserver hors ligne) et les quatre valeurs
`VITE_ADMIN_SEL`, `VITE_ADMIN_HASH`, `ADMIN_SEL`, `ADMIN_HASH`.

## 3. Tester la collecte multi-appareils

1. Déployer (`npx vercel --prod`) et ouvrir le lien sur **deux appareils**
   (par exemple un téléphone en 4G et un ordinateur).
2. Sur le téléphone : remplir le formulaire, choisir une photo, cocher le
   consentement, envoyer → écran de confirmation avec un numéro `JADCI-00X`.
3. Sur l'ordinateur : `#/admin`, saisir le secret admin.
4. La fiche du téléphone apparaît **sans rien exporter** — c'est le comportement
   attendu (au lieu de « chaque appareil a son annuaire »).
5. Modifier la fiche, vérifier la sauvegarde, puis l'exporter en Excel et en JSON.

> Les fiches déjà saisies dans le navigateur de l'administrateur sont **migrées
> automatiquement** vers Neon au premier chargement de l'annuaire.

## 4. Limites à connaître

- **Limitation de débit en mémoire** : elle protège contre le spam naïf, pas
  contre un attaquant distribué. Un WAF (Vercel Firewall) reste recommandé.
- **Pas de chiffrement au repos côté application** : les données sont protégées
  par le chiffrement géré par Neon. Pour aller plus loin, chiffrer la colonne
  `photo` ou utiliser un chiffrement applicatif exige un travail supplémentaire.
- **Pas de purge automatique** : conserver les fiches suppose une politique de
  conservation (RGPD) — à définir avec la JADCI.
