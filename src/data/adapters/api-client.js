/**
 * Client HTTP de l'API J-Connect.
 *
 * Aucun accès direct à la base : tout passe par les fonctions Vercel sous
 * `/api`. Le cookie de session est `HttpOnly`, donc invisible depuis le JS :
 * on l'envoie simplement avec `credentials: 'same-origin'`.
 */

import { blobVersDataUrl } from '../../lib/image.js'

/** Version de l'API (préfixe des URL). */
const BASE = '/api'

/**
 * @typedef {{ok: boolean, statut: number, donnees: any}} Reponse
 */

/**
 * Appel JSON générique.
 * @param {string} chemin
 * @param {{method?: string, corps?: any, signal?: AbortSignal}} [options]
 * @returns {Promise<Reponse>}
 */
async function appeler(chemin, { method = 'GET', corps, signal } = {}) {
  let reponse
  try {
    reponse = await fetch(`${BASE}${chemin}`, {
      method,
      credentials: 'same-origin',
      headers: corps === undefined ? {} : { 'content-type': 'application/json' },
      body: corps === undefined ? undefined : JSON.stringify(corps),
      signal,
    })
  } catch (_) {
    return { ok: false, statut: 0, donnees: { erreur: 'Réseau indisponible.' } }
  }
  let donnees = null
  try {
    donnees = await reponse.json()
  } catch (_) {
    donnees = null
  }
  return { ok: reponse.ok, statut: reponse.status, donnees }
}

/** Vrai si la session admin côté serveur est encore valide. */
export async function sessionServeur() {
  const r = await appeler('/session')
  return Boolean(r.ok && r.donnees?.authentifie)
}

/** Ferme la session serveur (déconnexion). */
export async function fermerSession() {
  await appeler('/session', { method: 'DELETE' })
}


/**
 * Envoie la photo en data URL (JPEG compressé par le client).
 * @param {Blob} photo
 * @returns {Promise<{dataUrl: string}|null>}
 */
async function photoEnDataUrl(photo) {
  if (!photo) return null
  const dataUrl = await blobVersDataUrl(photo)
  return dataUrl ? { dataUrl } : null
}

/**
 * Crée une fiche côté serveur.
 *
 * Les erreurs sont explicites : le formulaire public doit pouvoir dire au jeune
 * POURQUOI son envoi a échoué (photo illisible, serveur indisponible, données
 * refusées…), au lieu d'un échec silencieux qui laisse croire à un succès.
 * @param {Record<string, any>} membreNormalise
 * @param {Blob|null} photo
 * @returns {Promise<{numero: number, code: string}>}
 */
export async function creerFiche(membreNormalise, photo) {
  const photoData = await photoEnDataUrl(photo)
  if (!photoData) {
    throw new Error('La photo n’a pas pu être préparée. Reprends une photo puis réessaie.')
  }
  const r = await appeler('/inscription', {
    method: 'POST',
    corps: { ...membreNormalise, photo: photoData.dataUrl },
  })
  if (r.statut === 0) {
    throw new Error('Connexion au serveur impossible. Vérifie ta connexion internet puis réessaie.')
  }
  if (r.statut === 413) {
    throw new Error('La photo est trop lourde. Reprends une photo plus légère.')
  }
  if (r.statut === 429) {
    throw new Error('Trop d’envois depuis cet appareil. Réessaie dans un moment.')
  }
  if (!r.ok) {
    const detail = Array.isArray(r.donnees?.erreurs) ? r.donnees.erreurs.join(' ') : r.donnees?.erreur
    throw new Error(
      detail || 'L’enregistrement a été refusé par le serveur. Réessaie dans un instant.',
    )
  }
  return r.donnees
}

/**
 * Charge la photo d'une fiche (route binaire protégée).
 * @param {string} id
 * @param {AbortSignal} [signal]
 * @returns {Promise<Blob|null>}
 */
export async function chargerPhoto(id, signal) {
  try {
    const reponse = await fetch(`${BASE}/photo?id=${encodeURIComponent(id)}`, {
      credentials: 'same-origin',
      signal,
    })
    if (!reponse.ok) return null
    const blob = await reponse.blob()
    return blob.size > 0 ? blob : null
  } catch (_) {
    return null
  }
}

/**
 * Liste toutes les fiches, photos comprises.
 * Les photos arrivent en parallèle, sans bloquer l'affichage de la liste.
 * @returns {Promise<Record<string, any>[]>}
 */
export async function listerFiches() {
  const r = await appeler('/membres')
  if (!r.ok) throw new Error(r.donnees?.erreur || 'LECTURE_IMPOSSIBLE')
  const fiches = Array.isArray(r.donnees?.membres) ? r.donnees.membres : []
  return Promise.all(
    fiches.map(async (fiche) => ({
      ...fiche,
      consentement_le: fiche.consentement_le ?? '',
      poste_bureau: Boolean(fiche.poste_bureau),
      statut_spirituel: Array.isArray(fiche.statut_spirituel) ? fiche.statut_spirituel : [],
      departements: Array.isArray(fiche.departements) ? fiche.departements : [],
      competences: Array.isArray(fiche.competences) ? fiche.competences : [],
      activites: Array.isArray(fiche.activites) ? fiche.activites : [],
      photo: fiche.a_photo ? await chargerPhoto(fiche.id) : null,
    })),
  )
}

/**
 * Charge une fiche complète avec sa photo.
 * @param {string} id
 * @returns {Promise<Record<string, any>|null>}
 */
export async function lireFiche(id) {
  const r = await appeler(`/membres?id=${encodeURIComponent(id)}`)
  if (r.statut === 404) return null
  if (!r.ok) throw new Error(r.donnees?.erreur || 'LECTURE_IMPOSSIBLE')
  const fiche = r.donnees
  return {
    ...fiche,
    statut_spirituel: Array.isArray(fiche.statut_spirituel) ? fiche.statut_spirituel : [],
    departements: Array.isArray(fiche.departements) ? fiche.departements : [],
    competences: Array.isArray(fiche.competences) ? fiche.competences : [],
    activites: Array.isArray(fiche.activites) ? fiche.activites : [],
    photo: fiche.a_photo ? await chargerPhoto(fiche.id) : null,
  }
}

/**
 * Met à jour les champs d'une fiche (photo conservée).
 * @param {string} id
 * @param {Record<string, any>} champs
 * @returns {Promise<Record<string, any>>}
 */
export async function modifierFiche(id, champs) {
  const r = await appeler(`/membres?id=${encodeURIComponent(id)}`, { method: 'PATCH', corps: champs })
  if (!r.ok) {
    const detail = Array.isArray(r.donnees?.erreurs) ? r.donnees.erreurs.join(' ') : r.donnees?.erreur
    throw new Error(detail || 'MODIFICATION_ECHOUEE')
  }
  return r.donnees
}

/**
 * Supprime une fiche.
 * @param {string} id
 */
export async function supprimerFiche(id) {
  const r = await appeler(`/membres?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (!r.ok && r.statut !== 404) throw new Error(r.donnees?.erreur || 'SUPPRESSION_ECHOUEE')
  return true
}

/** Clé localStorage : fiches déjà migrées vers le serveur. */
export const MIGRATION_CLE = 'jconnect.migration.faite'





