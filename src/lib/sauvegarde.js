import { PRESENCES, valeurs } from '../data/referentiels.js'

/** Nombre maximum de fiches acceptées dans un fichier de restauration. */
const IMPORT_MAX = 10_000
/** Longueur maximum d'un champ texte restauré. */
const CHAMP_MAX = 10_000
/** Taille maximum (caractères base64) d'une photo restaurée. */
const PHOTO_MAX = 8_000_000

/**
 * Construit le paquet d'export.
 * `reglages` ne contient jamais le verrou, son hash, son sel, ni le code de secours.
 * @param {{membres?: Record<string, any>[], reglages?: Record<string, any>}} [paquet]
 * @param {string} [dateISO]
 */
export function construirePaquet({ membres = [], reglages = {} } = {}, dateISO = new Date().toISOString()) {
  const {
    verrou: _verrou,
    hash: _hash,
    sel: _sel,
    recuperation: _recuperation,
    ...reglagesPropres
  } = reglages ?? {}
  return {
    version: 1,
    exporte_le: dateISO,
    reglages: reglagesPropres,
    membres,
  }
}

/** Valide qu'un paquet a la bonne forme, sans rien écrire. */
export function validerPaquet(paquet) {
  if (!paquet || typeof paquet !== 'object') return { ok: false, erreurs: ['Fichier illisible.'] }
  if (paquet.version !== 1) return { ok: false, erreurs: ['Version invalide : seule la version 1 est acceptée.'] }
  if (!Array.isArray(paquet.membres)) return { ok: false, erreurs: ['La liste des membres est absente.'] }
  if (paquet.membres.length > IMPORT_MAX) {
    return { ok: false, erreurs: [`Trop de fiches : ${IMPORT_MAX} maximum.`] }
  }

  const erreurs = []
  const presencesConnues = valeurs(PRESENCES)
  paquet.membres.forEach((membre, index) => {
    if (!membre || typeof membre !== 'object' || Array.isArray(membre)) {
      erreurs.push(`Fiche ${index + 1} : format invalide.`)
      return
    }
    const identifie = typeof membre.code === 'string' || typeof membre.nom === 'string'
    if (!identifie) erreurs.push(`Fiche ${index + 1} : ni nom ni code.`)

    // `__proto__`, `constructor`, etc. ne sont jamais acceptés comme clés connues.
    if (Object.prototype.hasOwnProperty.call(membre, '__proto__') || Object.prototype.hasOwnProperty.call(membre, 'constructor')) {
      erreurs.push(`Fiche ${index + 1} : clé interdite.`)
    }

    if (membre.id !== undefined && (typeof membre.id !== 'string' || membre.id.length > 200 || /[/?#%]/.test(membre.id))) {
      erreurs.push(`Fiche ${index + 1} : id invalide.`)
    }
    if (membre.numero !== undefined && membre.numero !== null && !(Number.isInteger(membre.numero) && membre.numero > 0)) {
      erreurs.push(`Fiche ${index + 1} : numero invalide.`)
    }
    if (membre.presence_bouake !== undefined && membre.presence_bouake !== '' && !presencesConnues.includes(membre.presence_bouake)) {
      erreurs.push(`Fiche ${index + 1} : présence inconnue.`)
    }

    for (const [cle, valeur] of Object.entries(membre)) {
      if (cle === 'photo') continue
      if (typeof valeur === 'string' && valeur.length > CHAMP_MAX) {
        erreurs.push(`Fiche ${index + 1} : champ trop long.`)
        break
      }
      if (Array.isArray(valeur) && valeur.length > CHAMP_MAX) {
        erreurs.push(`Fiche ${index + 1} : liste trop longue.`)
        break
      }
    }

    if (membre.photo !== undefined && membre.photo !== null) {
      if (typeof membre.photo !== 'string' || membre.photo.length > PHOTO_MAX) {
        erreurs.push(`Fiche ${index + 1} : photo invalide.`)
      }
    }
  })

  if (erreurs.length > 0) {
    return { ok: false, erreurs: erreurs.slice(0, 5) }
  }
  return { ok: true, erreurs: [] }
}

const cleDe = (membre) => membre.code ?? (membre.numero != null ? String(membre.numero) : membre.id)

/**
 * Fusionne deux listes de membres par code.
 * Gagnant : celui dont `maj_le` est plus récent. Égalité : garde le local.
 * Retourne `{ membres, conflits, ajoutes, misAJour }`.
 */
export function fusionner(locaux = [], importes = []) {
  const parCle = new Map()
  for (const membre of locaux ?? []) parCle.set(cleDe(membre), membre)

  let conflits = 0
  let ajoutes = 0
  let misAJour = 0

  for (const membre of importes ?? []) {
    const cle = cleDe(membre)
    const existant = parCle.get(cle)
    if (!existant) {
      parCle.set(cle, membre)
      ajoutes += 1
      continue
    }
    conflits += 1
    if (String(membre.maj_le ?? '') > String(existant.maj_le ?? '')) {
      parCle.set(cle, membre)
      misAJour += 1
    }
  }

  return { membres: Array.from(parCle.values()), conflits, ajoutes, misAJour }
}
