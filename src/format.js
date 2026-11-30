import { MOIS } from './data/referentiels.js'

/**
 * `JADCI-` + numéro zéro-paddé sur 3 chiffres minimum.
 * @param {number} numero
 * @returns {string}
 */
export function formaterCode(numero) {
  return `JADCI-${String(numero).padStart(3, '0')}`
}

/**
 * Normalise une saisie téléphonique ivoirienne vers `+225XXXXXXXXXX`.
 * Renvoie une chaîne vide si la saisie n'est pas exploitable.
 * @param {string} saisie
 * @returns {string}
 */
export function normaliserTelephone(saisie) {
  let chiffres = String(saisie ?? '').replace(/\D/g, '')
  if (chiffres.startsWith('00')) chiffres = chiffres.slice(2)
  if (chiffres.startsWith('225')) chiffres = chiffres.slice(3)
  if (chiffres.length !== 8 && chiffres.length !== 10) return ''
  return `+225${chiffres}`
}

/**
 * Groupe le numéro national par paires : `+225 07 07 07 07 07`.
 * @param {string} tel
 * @returns {string}
 */
export function formaterTelephone(tel) {
  const normalise = normaliserTelephone(tel)
  if (!normalise) return ''
  const national = normalise.slice(4)
  const paires = national.match(/.{2}/g) ?? []
  return `+225 ${paires.join(' ')}`
}

/**
 * Masque le milieu du numéro : `+225 07 •• •• •• 07`.
 * @param {string} tel
 * @returns {string}
 */
export function masquerTelephone(tel) {
  const normalise = normaliserTelephone(tel)
  if (!normalise) return ''
  const paires = normalise.slice(4).match(/.{2}/g) ?? []
  if (paires.length < 3) return formaterTelephone(tel)
  const milieu = paires.slice(1, -1).map(() => '••')
  return `+225 ${[paires[0], ...milieu, paires[paires.length - 1]].join(' ')}`
}

/**
 * `14 mars`, `5 novembre`.
 * @param {number} jour
 * @param {number} mois
 * @returns {string}
 */
export function formaterAnniversaire(jour, mois) {
  const nomMois = MOIS[Number(mois) - 1]
  if (nomMois === undefined) return ''
  return `${Number(jour)} ${nomMois}`
}
