/**
 * Validation et normalisation des fiches côté serveur.
 *
 * Le serveur ne fait jamais confiance au client : il rejoue les mêmes
 * référentiels et bornes que l'application.
 */

import { brouillonVide, normaliser, valider } from '../../src/data/modele.js'
import {
  ACTIVITES,
  COMPETENCES,
  CONSENTEMENT_VERSION,
  DEPARTEMENTS,
  FREQUENCES,
  NIVEAUX_ETUDES,
  PRESENCES,
  RAISONS,
  SEXES,
  SITUATIONS_MATRIMONIALES,
  SITUATIONS_PRO,
  STATUTS_SPIRITUELS,
  TRANCHES_AGE,
  valeurs,
} from '../../src/data/referentiels.js'

/**
 * Taille maximale de la photo décodée.
 *
 * Fixé à 3 Mo, et non 4 : la data URL base64 pèse 4/3 de la taille binaire, et
 * Vercel coupe les requêtes au-delà de 4,5 Mo. Avec 4 Mo, une photo refusée
 * revenait en 413 SANS corps JSON — donc sans message lisible pour le jeune.
 * 3 Mo binaires ⇒ ~4,0 Mo de base64 ⇒ la réponse détaillée arrive toujours.
 */
export const PHOTO_MAX_OCTETS = 3_000_000
/** Taille maximale du corps JSON (en octets). */
export const CORPS_MAX_OCTETS = 6_000_000
/** Longueur maximale d'un texte libre. */
export const TEXTE_MAX = 2000

const REFERENCES = {
  sexe: valeurs(SEXES),
  tranche_age: valeurs(TRANCHES_AGE),
  presence_bouake: valeurs(PRESENCES),
  raison_presence: valeurs(RAISONS),
  situation_matrimoniale: valeurs(SITUATIONS_MATRIMONIALES),
  situation_pro: valeurs(SITUATIONS_PRO),
  niveau_etudes: valeurs(NIVEAUX_ETUDES),
  frequence: valeurs(FREQUENCES),
}
const MULTIPLES = {
  departements: valeurs(DEPARTEMENTS),
  competences: valeurs(COMPETENCES),
  activites: valeurs(ACTIVITES),
  statut_spirituel: valeurs(STATUTS_SPIRITUELS),
}

/** @param {unknown} valeur */
const texte = (valeur) => String(valeur ?? '').trim()

/**
 * Analyse une data URL image et explique précisément un refus.
 * Types autorisés : JPEG, PNG, WebP. Rien d'autre n'entre en base.
 * @param {unknown} dataUrl
 * @returns {AnalysePhoto}
 */
export function analyserPhoto(dataUrl) {
  /** @type {(r: Omit<Extract<AnalysePhoto, {ok: false}>, 'ok'>) => AnalysePhoto} */
  const refus = (r) => ({ ok: false, ...r })
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return refus({ raison: 'absente' })
  const virgule = dataUrl.indexOf(',')
  if (virgule < 0) return refus({ raison: 'absente' })
  const entete = dataUrl.slice(5, virgule)
  if (!/;base64$/.test(entete)) return refus({ raison: 'format' })
  const type = entete.split(';')[0].toLowerCase()
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) return refus({ raison: 'format' })
  const donnees = dataUrl.slice(virgule + 1)
  // Borne d'entrée : base64 fait 4/3 de la taille binaire.
  if (donnees.length > Math.ceil((PHOTO_MAX_OCTETS * 4) / 3) + 8) return refus({ raison: 'taille' })
  try {
    const buffer = Buffer.from(donnees, 'base64')
    if (buffer.length === 0) return refus({ raison: 'absente' })
    if (buffer.length > PHOTO_MAX_OCTETS) return refus({ raison: 'taille' })
    return /** @type {AnalysePhoto} */ ({ ok: true, buffer, type })
  } catch (_) {
    return refus({ raison: 'format' })
  }
}

/**
 * Convertit une data URL image en `{ buffer, type }`, ou `null`.
 * @param {unknown} dataUrl
 * @returns {{buffer: Buffer, type: string}|null}
 */
export function photoDepuisDataUrl(dataUrl) {
  const analyse = analyserPhoto(dataUrl)
  return analyse.ok ? { buffer: analyse.buffer, type: analyse.type } : null
}

/** Message lisible pour un refus de photo, selon la cause réelle. */
function messagePhoto(raison) {
  if (raison === 'absente') return 'Ajoute une photo pour valider ton inscription.'
  if (raison === 'format') return 'La photo doit être au format JPEG, PNG ou WebP.'
  const mo = (PHOTO_MAX_OCTETS / 1_000_000).toFixed(0)
  return `La photo est trop lourde : ${mo} Mo maximum après compression. Reprends-la ou choisis une image plus légère.`
}

/**
 * @typedef {{ok: true, membre: Record<string, any>, photo: {buffer: Buffer, type: string}} | {ok: false, erreurs: string[]}} ControleSoumission
 */

/**
 * Résultat normalisé d'une analyse de photo.
 * @typedef {{ok: true, buffer: Buffer, type: string} | {ok: false, raison: 'absente'|'format'|'taille'}} AnalysePhoto
 */

/**
 * Valide une soumission publique.
 * @param {unknown} entree
 * @param {{vue?: boolean}} [options] `vue` = fiche déjà en base (Date, etc.)
 * @returns {ControleSoumission}
 */
export function validerSoumission(entree, options = {}) {
  const vue = options.vue === true
  if (!entree || typeof entree !== 'object' || Array.isArray(entree)) {
    return { ok: false, erreurs: ['Corps de requête invalide.'] }
  }
  const brut = /** @type {Record<string, any>} */ (entree)
  const erreurs = []

  const nom = texte(brut.nom)
  const prenoms = texte(brut.prenoms)
  if (nom.length < 2) erreurs.push('Le nom est trop court.')
  if (prenoms.length < 2) erreurs.push('Les prénoms sont trop courts.')
  if (nom.length > 80 || prenoms.length > 80) erreurs.push('Nom ou prénoms trop longs.')

  for (const [champ, autorisees] of Object.entries(REFERENCES)) {
    const valeur = texte(brut[champ])
    if (valeur && !autorisees.includes(valeur)) erreurs.push(`Valeur invalide pour « ${champ} ».`)
  }
  for (const [champ, autorisees] of Object.entries(MULTIPLES)) {
    const liste = brut[champ]
    if (liste === undefined || liste === null) continue
    if (!Array.isArray(liste) || liste.length > 20) {
      erreurs.push(`Liste invalide pour « ${champ} ».`)
      continue
    }
    if (liste.some((v) => !autorisees.includes(v))) erreurs.push(`Valeur invalide pour « ${champ} ».`)
  }

  if (brut.consentement !== true) erreurs.push('Le consentement est obligatoire.')
  if (brut.whatsapp !== undefined && texte(brut.whatsapp).length > 20) erreurs.push('Numéro trop long.')
  if (texte(brut.suggestion).length > TEXTE_MAX) erreurs.push('La suggestion est trop longue.')

  for (const cle of Object.keys(brut)) {
    // La photo est une data URL : c'est un binaire, pas un texte. Sa taille est
    // contrôlée plus bas en octets réels (`photoDepuisDataUrl`). La juger sur
    // `TEXTE_MAX` refusait toute photo un peu détaillée.
    if (cle === 'photo') continue
    const valeur = brut[cle]
    if (vue) {
      // Valeur déjà stockée (Date, tableau) : on ne la juge pas ici, elle sera
      // normalisée par `normaliser` puis validée par `valider`.
      continue
    }
    if (typeof valeur === 'string' && valeur.length > TEXTE_MAX) {
      erreurs.push(`Champ « ${cle} » trop long.`)
      break
    }
  }

  /** @type {AnalysePhoto} */
  const analyse = analyserPhoto(brut.photo)
  const photo = analyse.ok ? { buffer: analyse.buffer, type: analyse.type } : null
  if (analyse.ok === false) erreurs.push(messagePhoto(analyse.raison))

  if (erreurs.length > 0) return { ok: false, erreurs }

  // Normalisation identique au client, sur une base vierge : les champs
  // hors modèle sont ignorés et les listes dédoublonnées.
  const membre = normaliser(brut)

  // La validation métier du client est rejouée : le serveur ne se fie à rien.
  const fautes = valider(membre)
  if (!fautes.valide) {
    return { ok: false, erreurs: Object.entries(fautes.erreurs).map(([champ, message]) => `${champ} : ${message}`) }
  }

  membre.consentement_version = texte(membre.consentement_version) || CONSENTEMENT_VERSION
  // `normaliser` ne conserve pas les photos (Blob côté client) : on rend la
  // valeur d'entrée pour que la validation métier, qui la contrôle, passe.
  membre.photo = brut.photo
  return { ok: true, membre, photo }
}

/**
 * Colonnes de la table `membres` dans l'ordre d'insertion.
 * Toute clé absente de cette liste est ignorée.
 */
export const COLONNES = [
  'id',
  'nom',
  'prenoms',
  'sexe',
  'tranche_age',
  'anniversaire_jour',
  'anniversaire_mois',
  'whatsapp',
  'telephone_secondaire',
  'quartier',
  'presence_bouake',
  'presence_precision',
  'raison_presence',
  'raison_precision',
  'situation_matrimoniale',
  'anciennete',
  'statut_spirituel',
  'departements',
  'poste_bureau',
  'poste_bureau_precision',
  'situation_pro',
  'niveau_etudes',
  'filiere',
  'etablissement',
  'competences',
  'competence_autre',
  'suggestion',
  'frequence',
  'activites',
  'activite_autre',
  'consentement',
  'consentement_version',
  'cree_le',
  'maj_le',
]

/**
 * Champs modifiables par l'administrateur.
 * Protégés : id, numero, code, photo, cree_le, consentement*.
 */
export const CHAMPS_MODIFIABLES = COLONNES.filter(
  (colonne) =>
    !['id', 'cree_le', 'consentement', 'consentement_version'].includes(colonne),
)

/** Base vide, utilisée pour les colonnes non modifiables. */
export const BASE_MEMBRE = Object.keys(brouillonVide())


