/**
 * Rappel du secret administrateur (B-filtré).
 *
 * Le mail ne contient JAMAIS le secret : seulement un indice (début, fin,
 * longueur) et la procédure de régénération. Une boîte mail compromise ne
 * suffit donc pas à entrer.
 *
 * Les compteurs vivent dans `localStorage` (pas `sessionStorage`) : effacer la
 * session ne réarme pas l'envoi ; il faut fermer le navigateur ou vider le
 * stockage du site, deux gestes conscients.
 */

/** Délai minimum entre deux demandes d'envoi. */
export const DELAI_MIN_MS = 10 * 60 * 1000
/** Nombre maximum d'envois sur une fenêtre glissante. */
export const PLAFOND_JOUR = 2
/** Largeur de la fenêtre glissante pour le plafond. */
const FENETRE_MS = 24 * 60 * 60 * 1000
/** Nombre de caractères révélés de part et d'autre. */
const BORD_INDICE = 4

/**
 * @typedef {{ok: boolean, raison?: 'delai'|'plafond', restantMs?: number}} Garde
 */

/** @param {string} cle */
function lire(cle) {
  try {
    const brut = localStorage.getItem(cle)
    if (!brut) return []
    const liste = JSON.parse(brut)
    if (!Array.isArray(liste)) return []
    return liste.filter((valeur) => Number.isFinite(valeur))
  } catch (_) {
    return []
  }
}

/** @param {string} cle @param {number[]} envois */
function ecrire(cle, envois) {
  try {
    localStorage.setItem(cle, JSON.stringify(envois))
  } catch (_) {
    /* stockage indisponible : la garde devient moins stricte, sans casser l'UI */
  }
}

/**
 * Indice sûr : début, fin et longueur, jamais le milieu.
 * @param {string} secret
 * @returns {string}
 */
export function indiceRappel(secret) {
  const valeur = String(secret ?? '')
  const longueur = valeur.length
  if (longueur <= BORD_INDICE * 2) {
    return `Il commence par « ${valeur.slice(0, 2)} » et compte ${longueur} caractères.`
  }
  return `Il commence par « ${valeur.slice(0, BORD_INDICE)} », se termine par « ${valeur.slice(-BORD_INDICE)} » et compte ${longueur} caractères.`
}

/**
 * Vérifie qu'un envoi est autorisé maintenant.
 * @param {string} cle
 * @param {number} [maintenant]
 * @returns {Garde}
 */
export function gardeEnvoi(cle, maintenant = Date.now()) {
  const recents = lire(cle).filter((valeur) => maintenant - valeur < FENETRE_MS)
  const dernier = recents.length > 0 ? Math.max(...recents) : null
  if (dernier !== null) {
    const ecoule = maintenant - dernier
    if (ecoule < DELAI_MIN_MS) return { ok: false, raison: 'delai', restantMs: DELAI_MIN_MS - ecoule }
  }
  if (recents.length >= PLAFOND_JOUR) return { ok: false, raison: 'plafond' }
  return { ok: true }
}

/**
 * Note un envoi effectué.
 * @param {string} cle
 * @param {number} [maintenant]
 */
export function noterEnvoi(cle, maintenant = Date.now()) {
  const recents = lire(cle).filter((valeur) => maintenant - valeur < FENETRE_MS)
  recents.push(maintenant)
  ecrire(cle, recents)
}

/**
 * Résumé pour l'affichage : dernier envoi et nombre sur la fenêtre.
 * @param {string} cle
 * @param {number} [maintenant]
 * @returns {{nombre: number, dernier: string}|null}
 */
export function statutEnvoi(cle, maintenant = Date.now()) {
  const recents = lire(cle).filter((valeur) => maintenant - valeur < FENETRE_MS)
  if (recents.length === 0) return null
  return {
    nombre: recents.length,
    dernier: new Date(Math.max(...recents)).toLocaleString('fr-FR'),
  }
}
