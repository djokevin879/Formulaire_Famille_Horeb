/**
 * Empreintes PBKDF2 côté serveur, en WebCrypto.
 *
 * Même algorithme que `src/lib/verrou.js` (PBKDF2-SHA256, 150 000 itérations,
 * clé 256 bits, sel 16 octets base64) : une empreinte générée ici est donc
 * vérifiable côté navigateur, et inversement.
 *
 * Aucune dépendance à `node:crypto` : la fonction reste portable entre le
 * runtime Node et le runtime Edge de Vercel.
 */

const ITERATIONS = 150_000
const LONGUEUR_CLE = 256
const encodeur = new TextEncoder()

/** @param {ArrayBuffer|Uint8Array} octets */
function versBase64(octets) {
  const vue = new Uint8Array(octets)
  let binaire = ''
  for (let i = 0; i < vue.length; i += 0x8000) {
    binaire += String.fromCharCode(...vue.subarray(i, i + 0x8000))
  }
  return btoa(binaire)
}

/** @param {string} texte */
function depuisBase64(texte) {
  const binaire = atob(String(texte))
  return Uint8Array.from(binaire, (c) => c.charCodeAt(0))
}

/**
 * Dérive une empreinte PBKDF2.
 * @param {string} secret
 * @param {string} selBase64
 * @returns {Promise<string>}
 */
export async function deriver(secret, selBase64) {
  const matiere = await crypto.subtle.importKey(
    'raw',
    encodeur.encode(String(secret)),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: depuisBase64(selBase64), iterations: ITERATIONS, hash: 'SHA-256' },
    matiere,
    LONGUEUR_CLE,
  )
  return versBase64(bits)
}

/**
 * Crée `{ hash, sel }` pour un nouveau mot de passe.
 * @param {string} motDePasse
 * @returns {Promise<{hash: string, sel: string}>}
 */
export async function definirEmpreinte(motDePasse) {
  const sel = versBase64(crypto.getRandomValues(new Uint8Array(16)))
  return { hash: await deriver(motDePasse, sel), sel }
}

/**
 * Compare deux empreintes base64 sans fuite de temps.
 * @param {string} a
 * @param {string} b
 */
export function egalConstant(a, b) {
  const gauche = encodeur.encode(String(a ?? ''))
  const droite = encodeur.encode(String(b ?? ''))
  if (gauche.length !== droite.length) return false
  let diff = 0
  for (let i = 0; i < gauche.length; i += 1) diff |= gauche[i] ^ droite[i]
  return diff === 0
}

/**
 * Vérifie un mot de passe contre un couple `{ hash, sel }`.
 * @param {string} motDePasse
 * @param {string} hash
 * @param {string} sel
 * @returns {Promise<boolean>}
 */
export async function verifierEmpreinte(motDePasse, hash, sel) {
  if (!hash || !sel || typeof motDePasse !== 'string' || motDePasse.length === 0) return false
  try {
    return egalConstant(await deriver(motDePasse, sel), hash)
  } catch (_) {
    return false
  }
}

/** Longueur minimale d'un mot de passe administrateur. */
export const MOT_DE_PASSE_MIN = 8

/**
 * Vérifie les règles de robustesse d'un mot de passe.
 * @param {unknown} valeur
 * @returns {string|null} message d'erreur, ou `null` si valide
 */
export function controlerMotDePasse(valeur) {
  if (typeof valeur !== 'string') return 'Mot de passe invalide.'
  if (valeur.trim().length < MOT_DE_PASSE_MIN) {
    return `Le mot de passe doit contenir au moins ${MOT_DE_PASSE_MIN} caractères.`
  }
  if (valeur.length > 200) return 'Mot de passe trop long.'
  return null
}
