/**
 * Appels d'API liés au compte administrateur.
 *
 * Le cookie de session reste `HttpOnly` : ces fonctions ne le lisent jamais,
 * elles s'appuient sur `credentials: 'same-origin'`.
 */

const BASE = '/api'

/**
 * @typedef {{ok: boolean, statut: number, donnees: any}} Reponse
 */

/**
 * @param {string} chemin
 * @param {Record<string, any>} [corps]
 * @returns {Promise<Reponse>}
 */
async function poster(chemin, corps = {}) {
  let reponse
  try {
    reponse = await fetch(`${BASE}${chemin}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(corps),
    })
  } catch (_) {
    return { ok: false, statut: 0, donnees: { erreur: 'Connexion au serveur impossible.' } }
  }
  let donnees = null
  try {
    donnees = await reponse.json()
  } catch (_) {
    donnees = null
  }
  return { ok: reponse.ok, statut: reponse.status, donnees }
}

/**
 * Ouvre la session avec un mot de passe.
 * `refus: true` uniquement quand le serveur dit explicitement « incorrect » (401) :
 * une panne réseau ne doit pas consommer une tentative.
 * @param {string} motDePasse
 * @returns {Promise<{ok: boolean, refus?: boolean, message?: string}>}
 */
export async function connecter(motDePasse) {
  const r = await poster('/session', { secret: motDePasse })
  if (r.ok) return { ok: true }
  if (r.statut === 401) return { ok: false, refus: true, message: r.donnees?.erreur ?? 'Mot de passe incorrect.' }
  return { ok: false, refus: false, message: r.donnees?.erreur ?? 'Connexion au serveur impossible.' }
}

/**
 * Demande un code de réinitialisation.
 * @returns {Promise<{ok: boolean, code?: string, message?: string}>}
 */
export async function demanderCodeReinitialisation() {
  const r = await poster('/mot-de-passe-oublie')
  if (!r.ok) return { ok: false, message: r.donnees?.erreur ?? 'Demande impossible.' }
  return { ok: true, code: String(r.donnees?.code ?? '') }
}

/**
 * Termine la réinitialisation et ouvre la session.
 * @param {{code: string, motDePasse: string, confirmation: string}} o
 * @returns {Promise<{ok: boolean, message?: string}>}
 */
export async function reinitialiserMotDePasse({ code, motDePasse, confirmation }) {
  const r = await poster('/reinitialiser-mot-de-passe', { code, motDePasse, confirmation })
  if (r.ok) return { ok: true }
  return { ok: false, message: r.donnees?.erreur ?? 'Réinitialisation impossible.' }
}

/**
 * Change le mot de passe depuis les réglages (session requise).
 * @param {{actuel: string, nouveau: string, confirmation: string}} o
 * @returns {Promise<{ok: boolean, message?: string}>}
 */
export async function changerMotDePasse({ actuel, nouveau, confirmation }) {
  const r = await poster('/changer-mot-de-passe', { actuel, nouveau, confirmation })
  if (r.ok) return { ok: true }
  return { ok: false, message: r.donnees?.erreur ?? 'Changement impossible.' }
}
