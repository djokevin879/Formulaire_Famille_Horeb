import { definirRecuperation, genererCodeSecours, verifierRecuperation } from './verrou.js'

/**
 * @typedef {object} StoreReglages
 * @property {() => Promise<Record<string, any>>} lireReglages
 * @property {(patch: Record<string, any>) => Promise<Record<string, any>>} ecrireReglages
 */

/**
 * @typedef {{hash: string, sel: string, envoye_le?: string}} Recuperation
 */

/**
 * Génère un code de secours, l'enregistre haché et renvoie le code en clair.
 * L'éventuel code précédent devient invalide.
 * @param {StoreReglages} store
 * @returns {Promise<{code: string, recuperation: Recuperation}>}
 */
export async function activerRecuperation(store) {
  const code = genererCodeSecours()
  const recuperation = await definirRecuperation(code)
  await store.ecrireReglages({ recuperation })
  return { code, recuperation }
}

/**
 * Note la date du dernier envoi sans toucher à l'empreinte.
 * @param {StoreReglages} store
 * @param {Recuperation} recuperation
 * @param {Date} [date]
 * @returns {Promise<Recuperation>}
 */
export async function marquerEnvoi(store, recuperation, date = new Date()) {
  const maj = { ...recuperation, envoye_le: date.toISOString() }
  await store.ecrireReglages({ recuperation: maj })
  return maj
}

/**
 * Vrai si la saisie correspond au code de secours actif.
 * @param {StoreReglages} store
 * @param {string} saisie
 * @returns {Promise<boolean>}
 */
export async function verifierSecours(store, saisie) {
  const reglages = await store.lireReglages().catch(() => /** @type {Record<string, any>} */ ({}))
  return verifierRecuperation(saisie, reglages?.recuperation)
}
