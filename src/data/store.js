/**
 * Point d'accès unique au stockage.
 *
 * Contrat (voir docs/superpowers/specs) :
 *   init(), listerMembres(), obtenirMembre(id), creerMembre(brouillon),
 *   modifierMembre(id, champs), supprimerMembre(id), compterMembres(),
 *   lireReglages(), ecrireReglages(patch), exporterTout(),
 *   importerTout(paquet, { mode }), sauverBrouillon(b), chargerBrouillon(),
 *   effacerBrouillon()
 *
 * Aucune page n'importe IndexedDB ou Supabase directement : `main.js` crée
 * l'adaptateur et l'injecte dans les pages.
 */

/**
 * Sceau d'initialisation : renvoie le magasin tel quel.
 * @template T
 * @param {T} store
 * @returns {T}
 */
export function setStore(store) {
  return store
}
