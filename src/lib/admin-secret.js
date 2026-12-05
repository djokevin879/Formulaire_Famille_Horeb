/**
 * Configuration minimale côté navigateur.
 *
 * ⚠️ Correction de conception : le mot de passe administrateur n'est **plus**
 * vérifié ici. Il vit dans la table `admin_config` (Neon) et seul
 * `POST /api/session` fait foi. `VITE_ADMIN_HASH` est figé au build : s'en
 * servir pour authentifier rend l'ancien mot de passe obligatoire à jamais.
 *
 * Il ne reste ici qu'un drapeau d'affichage : savoir si l'installation a été
 * configurée, pour éviter d'afficher un formulaire inutilisable.
 */

/** @param {string} nom */
const lire = (nom) => String(import.meta.env?.[nom] ?? '').trim()

/** Vrai si l'installation annonce une configuration admin (affichage seul). */
export function secretAdminConfigure() {
  return Boolean(lire('VITE_ADMIN_HASH') && lire('VITE_ADMIN_SEL'))
}
