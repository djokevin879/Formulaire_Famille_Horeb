/** Utilitaires HTTP partagés par les fonctions Vercel. */

/**
 * Réponse JSON avec en-têtes durcis.
 * @param {any} corps
 * @param {number} [statut]
 * @param {Record<string, string>} [entetes]
 */
export function json(corps, statut = 200, entetes = {}) {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...entetes,
    },
  })
}

/** @param {string} message @param {number} [statut] */
export function erreur(message, statut = 400) {
  return json({ erreur: message }, statut)
}

/**
 * Lit le corps JSON avec une limite de taille.
 * @param {Request} requete
 * @param {number} maxOctets
 */
export async function lireJson(requete, maxOctets) {
  const annonce = Number(requete.headers.get('content-length') ?? 0)
  if (annonce > maxOctets) return { ok: false, trop: true }
  const brut = await requete.text()
  if (brut.length > maxOctets) return { ok: false, trop: true }
  try {
    return { ok: true, valeur: JSON.parse(brut) }
  } catch (_) {
    return { ok: false, trop: false }
  }
}

/**
 * Adresse du client, pour la limitation de débit.
 * @param {Request} requete
 */
export function ipClient(requete) {
  const entete = requete.headers.get('x-forwarded-for') ?? ''
  return entete.split(',')[0].trim() || 'inconnue'
}

/** État de la limitation de débit (compteurs par clé). */
export const limiteur = {
  seaux: /** @type {Map<string, number[]>} */ (new Map()),
  maintenant: () => Date.now(),
}

/**
 * Limite mémoire, par instance de fonction.
 * Suffisant contre le spam naïf ; un WAF reste recommandé.
 * @param {string} cle
 * @param {number} max
 * @param {number} fenetreMs
 */
export function limiteDebit(cle, max, fenetreMs) {
  const maintenant = limiteur.maintenant()
  const seaux = limiteur.seaux
  const seau = seaux.get(cle) ?? []
  const recents = seau.filter((t) => maintenant - t < fenetreMs)
  if (recents.length >= max) {
    seaux.set(cle, recents)
    return false
  }
  recents.push(maintenant)
  seaux.set(cle, recents)
  if (seaux.size > 5000) {
    for (const [k, v] of seaux) if (v.every((t) => maintenant - t >= fenetreMs)) seaux.delete(k)
  }
  return true
}

/** @type {Map<string, number[]>} */
const seaux = new Map()

/** Réinitialise les compteurs (tests). */
export function reinitialiserDebit() {
  limiteur.seaux.clear()
}

/** Méthode autorisée, sinon `null`. */
export function methode(requete, autorisees) {
  const m = requete.method.toUpperCase()
  return autorisees.includes(m) ? m : null
}
