/**
 * Verrou d'accès responsable (mode atelier).
 *
 * C'est un verrou d'écran, pas un chiffrement : les données locales restent
 * lisibles dans IndexedDB par quiconque ouvre les outils du navigateur.
 * Le code n'est jamais stocké en clair : PBKDF2-SHA256, 150 000 itérations.
 */

const ITERATIONS = 150_000
const LONGUEUR_CLE = 256
const CLE_SESSION = 'jconnect.acces'
const DUREE_SESSION = 15 * 60 * 1000

const versBase64 = (octets) => {
  const tableau = new Uint8Array(octets)
  let binaire = ''
  for (let i = 0; i < tableau.length; i += 0x8000) {
    binaire += String.fromCharCode(...tableau.subarray(i, i + 0x8000))
  }
  return btoa(binaire)
}

const depuisBase64 = (texte) => Uint8Array.from(atob(texte), (c) => c.charCodeAt(0))

/** Comparaison à temps constant (évite les fuites par timing). */
function egalConstant(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function deriver(code, selBase64) {
  const matiere = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(code)),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: depuisBase64(selBase64),
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    matiere,
    LONGUEUR_CLE,
  )
  return versBase64(bits)
}

/** Renvoie `{ hash, sel }` pour un nouveau code. */
export async function definirCode(code) {
  const sel = versBase64(crypto.getRandomValues(new Uint8Array(16)))
  return { hash: await deriver(code, sel), sel }
}

/** Vérifie un code contre un couple `{ hash, sel }`. */
export async function verifierCode(code, hash, sel) {
  if (!hash || !sel) return false
  try {
    return egalConstant(await deriver(code, sel), hash)
  } catch (_) {
    return false
  }
}

/** Alphabet sans caractères ambigus : ni I, ni O, ni 0, ni 1. */
const ALPHABET_SECOURS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const LONGUEUR_SECOURS = 12

/**
 * Génère un code de secours du type `7K2M-9QX4-P3TD`.
 * 256 est un multiple de 32 : le modulo ne crée aucun biais.
 * @returns {string}
 */
export function genererCodeSecours() {
  const octets = crypto.getRandomValues(new Uint8Array(LONGUEUR_SECOURS))
  let brut = ''
  for (const octet of octets) brut += ALPHABET_SECOURS[octet % ALPHABET_SECOURS.length]
  return `${brut.slice(0, 4)}-${brut.slice(4, 8)}-${brut.slice(8)}`
}

/**
 * Retire espaces et tirets, passe en majuscules.
 * @param {string} saisie
 * @returns {string}
 */
export function normaliserCodeSecours(saisie) {
  return String(saisie ?? '')
    .toUpperCase()
    .replace(/[\s-]/g, '')
}

/**
 * Vrai si la saisie correspond à un code de secours complet.
 * @param {string} saisie
 * @returns {boolean}
 */
export function codeSecoursValide(saisie) {
  const normalise = normaliserCodeSecours(saisie)
  if (normalise.length !== LONGUEUR_SECOURS) return false
  for (const caractere of normalise) {
    if (!ALPHABET_SECOURS.includes(caractere)) return false
  }
  return true
}

/**
 * Renvoie `{ hash, sel }` pour un nouveau code de secours.
 * @param {string} code
 * @returns {Promise<{hash: string, sel: string}>}
 */
export async function definirRecuperation(code) {
  const sel = versBase64(crypto.getRandomValues(new Uint8Array(16)))
  return { hash: await deriver(normaliserCodeSecours(code), sel), sel }
}

/**
 * Vérifie un code de secours contre son empreinte.
 * @param {string} code
 * @param {{hash?: string, sel?: string}|null|undefined} recuperation
 * @returns {Promise<boolean>}
 */
export async function verifierRecuperation(code, recuperation) {
  if (!recuperation?.hash || !recuperation?.sel) return false
  if (!codeSecoursValide(code)) return false
  try {
    return egalConstant(await deriver(normaliserCodeSecours(code), recuperation.sel), recuperation.hash)
  } catch (_) {
    return false
  }
}

export function debloquerSession() {
  try {
    sessionStorage.setItem(CLE_SESSION, String(Date.now()))
  } catch (_) {
    /* stockage indisponible : l'accès restera demandé */
  }
}

export function toucherSession() {
  if (estDebloque()) debloquerSession()
}

export function estDebloque() {
  try {
    const debut = Number(sessionStorage.getItem(CLE_SESSION))
    return Number.isFinite(debut) && debut > 0 && Date.now() - debut < DUREE_SESSION
  } catch (_) {
    return false
  }
}

export function verrouillerSession() {
  try {
    sessionStorage.removeItem(CLE_SESSION)
  } catch (_) {
    /* rien à faire */
  }
}
