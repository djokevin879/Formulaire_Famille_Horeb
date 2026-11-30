import {
  ACTIVITES,
  ANCIENNETES,
  COMPETENCES,
  DEPARTEMENTS,
  FREQUENCES,
  NIVEAUX_ETUDES,
  PRESENCES,
  RAISONS,
  SITUATIONS_MATRIMONIALES,
  SITUATIONS_PRO,
  STATUTS_SPIRITUELS,
  SEXES,
  TRANCHES_AGE,
  valeurs,
} from './referentiels.js'
import { normaliserTelephone } from '../format.js'

export const SUGGESTION_MAX = 1000

/** Fiche vierge : toutes les clés existent, aucune valeur utile. */
export function brouillonVide() {
  return {
    id: '',
    numero: null,
    code: '',
    photo: null,
    nom: '',
    prenoms: '',
    sexe: '',
    tranche_age: '',
    anniversaire_jour: null,
    anniversaire_mois: null,
    whatsapp: '',
    telephone_secondaire: '',
    quartier: '',
    presence_bouake: '',
    presence_precision: '',
    raison_presence: '',
    raison_precision: '',
    situation_matrimoniale: '',
    anciennete: '',
    statut_spirituel: [],
    departements: [],
    poste_bureau: false,
    poste_bureau_precision: '',
    situation_pro: '',
    niveau_etudes: '',
    filiere: '',
    etablissement: '',
    competences: [],
    competence_autre: '',
    frequence: '',
    activites: [],
    activite_autre: '',
    suggestion: '',
    consentement: false,
    consentement_le: '',
    consentement_version: '',
    cree_le: '',
    maj_le: '',
  }
}

const CHAMPS_TEXTE = [
  'nom',
  'prenoms',
  'quartier',
  'presence_precision',
  'raison_precision',
  'poste_bureau_precision',
  'filiere',
  'etablissement',
  'competence_autre',
  'activite_autre',
]

/** Réduit les espaces multiples et retire les bords. */
const propre = (valeur) => String(valeur ?? '').replace(/\s+/g, ' ').trim()

const entierOuNull = (valeur) => {
  if (valeur === null || valeur === undefined || valeur === '') return null
  const n = Number(valeur)
  return Number.isInteger(n) ? n : null
}

/** Nettoie une fiche saisie, sans la valider. */
export function normaliser(brouillon) {
  const base = { ...brouillonVide(), ...brouillon }
  const propre_ = { ...base }

  for (const champ of CHAMPS_TEXTE) propre_[champ] = propre(base[champ])
  propre_.suggestion = String(base.suggestion ?? '').trim()
  propre_.anniversaire_jour = entierOuNull(base.anniversaire_jour)
  propre_.anniversaire_mois = entierOuNull(base.anniversaire_mois)
  propre_.whatsapp = normaliserTelephone(base.whatsapp)
  propre_.telephone_secondaire = normaliserTelephone(base.telephone_secondaire)
  propre_.poste_bureau = base.poste_bureau === true
  propre_.consentement = base.consentement === true

  for (const champ of ['statut_spirituel', 'departements', 'competences', 'activites']) {
    propre_[champ] = [...new Set(Array.isArray(base[champ]) ? base[champ] : [])]
  }

  return propre_
}

const dans = (options, valeur) => valeurs(options).includes(valeur)

/**
 * Contrôle une fiche normalisée. Renvoie un message par champ fautif.
 * @param {object} membre
 */
export function valider(membre) {
  const m = normaliser(membre)
  const erreurs = {}

  const requis = (champ, message) => {
    if (!m[champ]) erreurs[champ] = message
  }
  const choix = (champ, options, message = 'Choisis une option.') => {
    if (!dans(options, m[champ])) erreurs[champ] = message
  }

  if (m.nom.length < 2 || m.nom.length > 60) erreurs.nom = 'Indique ton nom (2 à 60 lettres).'
  if (m.prenoms.length < 2 || m.prenoms.length > 60) erreurs.prenoms = 'Indique tes prénoms (2 à 60 lettres).'
  choix('sexe', SEXES)
  choix('tranche_age', TRANCHES_AGE, 'Choisis ta tranche d’âge.')

  if (!Number.isInteger(m.anniversaire_jour) || m.anniversaire_jour < 1 || m.anniversaire_jour > 31) {
    erreurs.anniversaire_jour = 'Jour entre 1 et 31.'
  }
  if (!Number.isInteger(m.anniversaire_mois) || m.anniversaire_mois < 1 || m.anniversaire_mois > 12) {
    erreurs.anniversaire_mois = 'Mois entre 1 et 12.'
  }

  if (!m.whatsapp) erreurs.whatsapp = 'Numéro WhatsApp invalide (ex. 07 07 07 07 07).'
  if (m.telephone_secondaire && !normaliserTelephone(m.telephone_secondaire)) {
    erreurs.telephone_secondaire = 'Numéro invalide.'
  }

  if (m.quartier.length < 2 || m.quartier.length > 80) erreurs.quartier = 'Indique ton quartier.'

  choix('presence_bouake', PRESENCES, 'Choisis une option.')
  if (m.presence_bouake === 'demenage' && m.presence_precision.length < 2) {
    erreurs.presence_precision = 'Précise ta ville ou ta situation.'
  }

  choix('raison_presence', RAISONS, 'Choisis une raison.')
  if (m.raison_presence === 'autre' && m.raison_precision.length < 2) {
    erreurs.raison_precision = 'Précise ta situation.'
  }

  choix('situation_matrimoniale', SITUATIONS_MATRIMONIALES)
  choix('anciennete', ANCIENNETES, 'Choisis une option.')

  if (m.statut_spirituel.length === 0 || !m.statut_spirituel.every((v) => dans(STATUTS_SPIRITUELS, v))) {
    erreurs.statut_spirituel = 'Coche au moins une case.'
  }

  if (m.departements.length === 0) {
    erreurs.departements = 'Coche au moins un département.'
  } else if (m.departements.includes('aucun') && m.departements.length > 1) {
    erreurs.departements = 'Choisis « Aucun » seul, ou des départements.'
  } else if (!m.departements.every((v) => dans(DEPARTEMENTS, v))) {
    erreurs.departements = 'Département inconnu.'
  }

  if (m.poste_bureau && m.poste_bureau_precision.length < 2) {
    erreurs.poste_bureau_precision = 'Précise ton poste.'
  }

  choix('situation_pro', SITUATIONS_PRO)
  choix('niveau_etudes', NIVEAUX_ETUDES)

  if (m.filiere.length > 80) erreurs.filiere = '80 caractères maximum.'
  if (m.etablissement.length > 80) erreurs.etablissement = '80 caractères maximum.'

  if (m.competences.some((v) => !dans(COMPETENCES, v))) {
    erreurs.competences = 'Compétence inconnue.'
  } else if (m.competences.includes('autre') && m.competence_autre.length < 2) {
    erreurs.competence_autre = 'Précise ta compétence.'
  }

  choix('frequence', FREQUENCES, 'Choisis une option.')

  if (m.activites.some((v) => !dans(ACTIVITES, v))) {
    erreurs.activites = 'Activité inconnue.'
  } else if (m.activites.includes('autre') && m.activite_autre.length < 2) {
    erreurs.activite_autre = 'Précise ton activité.'
  }

  if (m.suggestion.length > SUGGESTION_MAX) {
    erreurs.suggestion = `${SUGGESTION_MAX} caractères maximum.`
  }

  if (!m.photo) erreurs.photo = 'Ajoute une photo.'
  if (!m.consentement) erreurs.consentement = 'Tu dois accepter pour envoyer.'

  return { valide: Object.keys(erreurs).length === 0, erreurs }
}
