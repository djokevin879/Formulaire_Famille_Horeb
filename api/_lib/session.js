/**
 * Session administrateur côté serveur.
 *
 * Le jeton est signé HMAC-SHA256 avec `AUTH_SECRET`. Il n'est jamais lisible
 * par le JavaScript de la page : il voyage dans un cookie `HttpOnly`.
 *
 * Compatible runtime Node et Edge : `crypto.subtle` est disponible partout,
 * aucune dépendance à `node:crypto`.
 */

/** Nom du cookie de session. */
export const COOKIE_SESSION = '__Host-jconnect'
/** Durée de vie du jeton. */
export const DUREE_JETON_MS = 15 * 60 * 1000

const encodeur = new TextEncoder()

/** base64url sans padding, à partir d'octets. */
function versBase64url(octets) {
  let binaire = ''
  const vue = new Uint8Array(octets)
  for (let i = 0; i < vue.length; i += 1) binaire += String.fromCharCode(vue[i])
  return btoa(binaire).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** base64url → chaîne UTF-8. */
function depuisBase64url(texte) {
  const b64 = String(texte).replace(/-/g, '+').replace(/_/g, '/')
  const binaire = atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '='))
  const octets = Uint8Array.from(binaire, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(octets)
}

/** Compare deux chaînes sans fuite de temps. */
export function egalConstant(a, b) {
  const gauche = encodeur.encode(String(a ?? ''))
  const droite = encodeur.encode(String(b ?? ''))
  if (gauche.length !== droite.length) return false
  let diff = 0
  for (let i = 0; i < gauche.length; i += 1) diff |= gauche[i] ^ droite[i]
  return diff === 0
}

/** @param {string} valeur @param {string} secret */
async function signature(valeur, secret) {
  const cle = await crypto.subtle.importKey(
    'raw',
    encodeur.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', cle, encodeur.encode(valeur))
  return versBase64url(sig)
}

/**
 * Crée un jeton `base64url(payload).signature`.
 * @param {string} secret
 * @param {number} [maintenant]
 * @returns {Promise<string>}
 */
export async function creerJeton(secret, maintenant = Date.now()) {
  const payload = versBase64url(encodeur.encode(JSON.stringify({ sub: 'admin', exp: maintenant + DUREE_JETON_MS })))
  return `${payload}.${await signature(payload, secret)}`
}

/**
 * Vérifie un jeton et renvoie son contenu, ou `null`.
 * @param {string} jeton
 * @param {string} secret
 * @param {number} [maintenant]
 * @returns {Promise<{sub: string, exp: number}|null>}
 */
export async function verifierJeton(jeton, secret, maintenant = Date.now()) {
  if (typeof jeton !== 'string' || !secret) return null
  const [payload, sig] = jeton.split('.')
  if (!payload || !sig) return null
  if (!egalConstant(sig, await signature(payload, secret))) return null
  try {
    const contenu = JSON.parse(depuisBase64url(payload))
    if (!contenu || contenu.sub !== 'admin' || typeof contenu.exp !== 'number') return null
    if (contenu.exp <= maintenant) return null
    return contenu
  } catch (_) {
    return null
  }
}

/**
 * Lit le cookie de session d'une requête.
 * @param {string|undefined} enteteCookie
 * @returns {string|null}
 */
export function lireCookieSession(enteteCookie) {
  if (!enteteCookie) return null
  for (const morceau of String(enteteCookie).split(';')) {
    const [nom, ...reste] = morceau.trim().split('=')
    if (nom === COOKIE_SESSION) return decodeURIComponent(reste.join('='))
  }
  return null
}

/**
 * En-tête `Set-Cookie` de connexion.
 * @param {string} secret
 * @param {number} [maintenant]
 */
export async function cookieConnexion(secret, maintenant = Date.now()) {
  const maxAge = Math.floor(DUREE_JETON_MS / 1000)
  return `${COOKIE_SESSION}=${encodeURIComponent(await creerJeton(secret, maintenant))}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`
}

/** En-tête `Set-Cookie` de déconnexion. */
export function cookieDeconnexion() {
  return `${COOKIE_SESSION}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`
}
