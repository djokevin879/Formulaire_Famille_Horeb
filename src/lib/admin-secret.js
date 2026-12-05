/**
 * Secret d'administration partagé entre tous les appareils.
 *
 * Contrairement au verrou local (IndexedDB, propre à chaque navigateur), ce
 * secret est défini au build via `VITE_ADMIN_HASH` / `VITE_ADMIN_SEL`. Il est
 * donc identique partout : un visiteur ne peut pas « créer » son propre accès
 * sur un appareil vierge.
 *
 *La valeur lue est une empreinte PBKDF2 (150 000 itérations), pas le secret en
 * clair. Sans configuration, l'accès responsable est refusé (fail closed).
 */

import { verifierCode } from './verrou.js'

/** @param {string} nom */
const lire = (nom) => String(import.meta.env?.[nom] ?? '').trim()

/** Vrai si une empreinte et un sel d'administration sont configurés. */
export function secretAdminConfigure() {
  return Boolean(lire('VITE_ADMIN_HASH') && lire('VITE_ADMIN_SEL'))
}

/** Identifiant court et non secret de la configuration (pour cloisonner les compteurs). */
export function indiceDuSel() {
  return lire('VITE_ADMIN_SEL').slice(0, 8) || 'defaut'
}

/**
 * Vérifie le secret saisi contre l'empreinte embarquée.
 * @param {string} secret
 * @returns {Promise<boolean>}
 */
export async function verifierSecretAdmin(secret) {
  if (!secretAdminConfigure()) return false
  if (typeof secret !== 'string' || !secret.trim()) return false
  return verifierCode(secret, lire('VITE_ADMIN_HASH'), lire('VITE_ADMIN_SEL'))
}
