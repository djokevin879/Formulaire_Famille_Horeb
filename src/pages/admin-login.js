import { verifierSecours } from '../lib/recuperation.js'
import {
  debloquerSession,
  definirCode,
  definirRecuperation,
  genererCodeSecours,
  verifierCode,
} from '../lib/verrou.js'
import { champ } from '../ui/champ.js'
import { panneauCodeSecours } from '../ui/code-secours.js'
import { monterCoquille } from '../ui/coquille.js'
import { alerte, el, vider } from '../ui/dom.js'

const MAX_ECHECS = 5
const ATTENTE_MS = 30_000
const CLE_ECHECS_CODE = 'jconnect.echecsCode'
const CLE_ATTENTE_CODE = 'jconnect.attenteCode'

const lireSession = (cle) => {
  try {
    return Number(sessionStorage.getItem(cle)) || 0
  } catch (_) {
    return 0
  }
}
const ecrireSession = (cle, valeur) => {
  try {
    sessionStorage.setItem(cle, String(valeur))
  } catch (_) {
    /* stockage indisponible */
  }
}
const effacerSession = (cle) => {
  try {
    sessionStorage.removeItem(cle)
  } catch (_) {
    /* stockage indisponible */
  }
}

/** Verrou nommé (`navigator.locks`) si disponible, sinon exécution directe. */
async function avecVerrouNavigateur(nom, tache) {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(nom, tache)
  }
  return tache()
}

export function monterAdminLogin({ racine, store, onSucces }) {
  /** @type {'creation'|'connexion'|'oubli'|'nouveau'|'panneau'} */
  let mode = 'connexion'
  let aRecuperation = false
  /** @type {string|null} */
  let erreur = null
  let enCours = false
  let echecs = 0
  let attenteJusqua = 0
  let echecsCode = lireSession(CLE_ECHECS_CODE)
  let attenteCodeJusqua = lireSession(CLE_ATTENTE_CODE)
  /** @type {ReturnType<typeof setTimeout>|null} */
  let minuteur = null
  let saisie = { code: '', confirmation: '', secours: '', nouveau: '', nouveauConfirmation: '' }
  let codeSecours = ''

  const secondesRestantes = () => Math.max(0, Math.ceil((attenteJusqua - Date.now()) / 1000))

  async function demarrer() {
    vider(racine)
    try {
      const reglages = await store.lireReglages()
      mode = reglages?.verrou?.hash ? 'connexion' : 'creation'
      aRecuperation = Boolean(reglages?.recuperation?.hash)
    } catch (_) {
      mode = 'creation'
    }
    rendre()
  }

  /**
   * Crée le verrou et le code de secours en une seule écriture.
   * @param {string} code
   * @param {string} confirmation
   * @returns {Promise<string|null>}
   */
  async function creer(code, confirmation) {
    if (code.length < 4) return 'Choisis un code d’au moins 4 caractères.'
    if (code !== confirmation) return 'Les deux codes ne correspondent pas.'
    try {
      const verrou = await definirCode(code)
      const secours = genererCodeSecours()
      const recuperation = await definirRecuperation(secours)
      await store.ecrireReglages({ verrou, recuperation })
      codeSecours = secours
      mode = 'panneau'
      return null
    } catch (_) {
      return 'Impossible de créer le code sur ce navigateur. Ouvre le site en HTTPS ou sur localhost.'
    }
  }

  /**
   * @param {string} code
   * @returns {Promise<string|null>}
   */
  async function deverrouiller(code) {
    if (Date.now() < attenteCodeJusqua) {
      return `Trop de tentatives. Réessaie dans ${Math.max(0, Math.ceil((attenteCodeJusqua - Date.now()) / 1000))} s.`
    }
    const reglages = await store.lireReglages().catch(() => ({}))
    const verrou = reglages?.verrou
    if (!verrou) return 'Aucun code enregistré.'

    const ok = await avecVerrouNavigateur('jconnect-deverrouiller', () => verifierCode(code, verrou.hash, verrou.sel))
    if (!ok) {
      echecsCode += 1
      if (echecsCode >= MAX_ECHECS) {
        attenteCodeJusqua = Date.now() + ATTENTE_MS
        echecsCode = 0
        ecrireSession(CLE_ATTENTE_CODE, attenteCodeJusqua)
        ecrireSession(CLE_ECHECS_CODE, 0)
        return `Trop de tentatives. Réessaie dans ${Math.ceil(ATTENTE_MS / 1000)} s.`
      }
      ecrireSession(CLE_ECHECS_CODE, echecsCode)
      return 'Code incorrect.'
    }

    echecsCode = 0
    attenteCodeJusqua = 0
    effacerSession(CLE_ECHECS_CODE)
    effacerSession(CLE_ATTENTE_CODE)
    debloquerSession()
    onSucces?.()
    return null
  }

  /**
   * Vérifie le code de secours et bascule vers la saisie du nouveau code.
   * @param {string} secours
   * @returns {Promise<string|null>}
   */
  async function verifierOubli(secours) {
    if (Date.now() < attenteJusqua) {
      return `Trop de tentatives. Réessaie dans ${secondesRestantes()} s.`
    }
    if (!String(secours).trim()) return 'Saisis le code de secours reçu par email.'
    const ok = await verifierSecours(store, secours)
    if (!ok) {
      echecs += 1
      if (echecs >= MAX_ECHECS) {
        attenteJusqua = Date.now() + ATTENTE_MS
        echecs = 0
        return `Trop de tentatives. Réessaie dans ${secondesRestantes()} s.`
      }
      return 'Code de secours incorrect.'
    }
    echecs = 0
    mode = 'nouveau'
    return null
  }

  /**
   * Enregistre un nouveau code d'accès et régénère le code de secours.
   * @param {string} code
   * @param {string} confirmation
   * @returns {Promise<string|null>}
   */
  async function definirNouveauCode(code, confirmation) {
    if (code.length < 4) return 'Choisis un code d’au moins 4 caractères.'
    if (code !== confirmation) return 'Les deux codes ne correspondent pas.'
    try {
      const verrou = await definirCode(code)
      const secours = genererCodeSecours()
      const recuperation = await definirRecuperation(secours)
      await store.ecrireReglages({ verrou, recuperation })
      codeSecours = secours
      mode = 'panneau'
      return null
    } catch (_) {
      return 'Impossible d’enregistrer le nouveau code sur ce navigateur.'
    }
  }

  /** @param {Event} evenement */
  async function soumettre(evenement) {
    evenement.preventDefault()
    if (enCours) return
    enCours = true
    erreur = null
    const modeAvant = mode
    rendre()

    let resultat = null
    if (modeAvant === 'creation') resultat = await creer(saisie.code, saisie.confirmation)
    else if (modeAvant === 'connexion') resultat = await deverrouiller(saisie.code)
    else if (modeAvant === 'oubli') resultat = await verifierOubli(saisie.secours)
    else if (modeAvant === 'nouveau') resultat = await definirNouveauCode(saisie.nouveau, saisie.nouveauConfirmation)

    enCours = false
    if (resultat) {
      erreur = resultat
      saisie =
        modeAvant === 'nouveau'
          ? { ...saisie, nouveau: '', nouveauConfirmation: '' }
          : { ...saisie, code: '', confirmation: '', secours: '' }
      rendre()
      return
    }
    if (mode !== modeAvant && mode !== 'connexion') rendre()
  }

  function terminerPanneau() {
    debloquerSession()
    onSucces?.()
  }

  /** @returns {{titre: string, sousTitre: string}} */
  function entete() {
    switch (mode) {
      case 'creation':
        return {
          titre: 'Créer l’accès responsable',
          sousTitre: 'Première ouverture : définis un code pour protéger la liste des membres.',
        }
      case 'oubli':
        return {
          titre: 'Code d’accès oublié',
          sousTitre:
            'Saisis le code de secours reçu par email le jour de sa création, ou celui de ton fichier .txt.',
        }
      case 'nouveau':
        return {
          titre: 'Choisir un nouveau code',
          sousTitre: 'Code de secours vérifié. Tes fiches et photos restent intactes.',
        }
      case 'panneau':
        return {
          titre: 'Ton code de secours',
          sousTitre: 'Dernière étape : note ce code avant d’entrer dans l’annuaire.',
        }
      default:
        return {
          titre: 'Espace responsable',
          sousTitre: 'Saisis ton code pour consulter et modifier l’annuaire.',
        }
    }
  }

  /** @returns {HTMLElement} */
  function construireFormulaire() {
    const formulaire = el('form', { attrs: { novalidate: 'novalidate', onsubmit: soumettre } })

    if (mode === 'creation') {
      formulaire.append(
        champ({
          label: 'Choisis un code d’accès',
          nom: 'code',
          type: 'password',
          valeur: saisie.code,
          requis: true,
          autocomplete: 'new-password',
          aide: '4 caractères minimum. Il protège l’annuaire sur cet appareil.',
          onInput: (valeur) => {
            saisie = { ...saisie, code: valeur }
          },
        }),
        champ({
          label: 'Confirme le code',
          nom: 'confirmation',
          type: 'password',
          valeur: saisie.confirmation,
          requis: true,
          autocomplete: 'new-password',
          onInput: (valeur) => {
            saisie = { ...saisie, confirmation: valeur }
          },
        }),
      )
    } else if (mode === 'connexion') {
      formulaire.append(
        champ({
          label: 'Code d’accès',
          nom: 'code',
          type: 'password',
          valeur: saisie.code,
          requis: true,
          autocomplete: 'current-password',
          onInput: (valeur) => {
            saisie = { ...saisie, code: valeur }
          },
        }),
      )
    } else if (mode === 'oubli') {
      formulaire.append(
        champ({
          label: 'Code de secours',
          nom: 'secours',
          valeur: saisie.secours,
          requis: true,
          autocomplete: 'off',
          placeholder: '7K2M-9QX4-P3TD',
          aide: 'Espaces, tirets et minuscules sont acceptés.',
          onInput: (valeur) => {
            saisie = { ...saisie, secours: valeur }
          },
        }),
      )
    } else if (mode === 'nouveau') {
      formulaire.append(
        champ({
          label: 'Nouveau code d’accès',
          nom: 'nouveau',
          type: 'password',
          valeur: saisie.nouveau,
          requis: true,
          autocomplete: 'new-password',
          aide: '4 caractères minimum.',
          onInput: (valeur) => {
            saisie = { ...saisie, nouveau: valeur }
          },
        }),
        champ({
          label: 'Confirme le nouveau code',
          nom: 'nouveau-confirmation',
          type: 'password',
          valeur: saisie.nouveauConfirmation,
          requis: true,
          autocomplete: 'new-password',
          onInput: (valeur) => {
            saisie = { ...saisie, nouveauConfirmation: valeur }
          },
        }),
      )
    }

    const attente = mode === 'oubli' && Date.now() < attenteJusqua
    const libelles = {
      creation: 'Créer le code d’accès',
      connexion: 'Déverrouiller',
      oubli: 'Vérifier le code de secours',
      nouveau: 'Enregistrer le nouveau code',
    }
    const libelle = libelles[mode]
    if (libelle) {
      formulaire.append(
        el('button', {
          classe: 'btn btn--large',
          attrs: {
            type: 'submit',
            style: 'margin-top:1rem',
            disabled: enCours || attente ? true : null,
          },
          texte: enCours ? 'Vérification…' : attente ? `Patiente ${secondesRestantes()} s` : libelle,
        }),
      )
    }

    return formulaire
  }

  /** @returns {Node[]} */
  function liensSecondaires() {
    if (mode === 'connexion' && aRecuperation) {
      return [
        el('p', {
          classe: 'muet petit',
          attrs: { style: 'margin-top:0.9rem;text-align:center' },
          enfants: [
            el('a', {
              texte: 'Code d’accès oublié ?',
              attrs: {
                href: '#',
                'data-action': 'oubli',
                onclick: (evenement) => {
                  evenement.preventDefault()
                  mode = 'oubli'
                  erreur = null
                  rendre()
                },
              },
            }),
          ],
        }),
      ]
    }
    if (mode === 'oubli') {
      return [
        el('p', {
          classe: 'muet petit',
          attrs: { style: 'margin-top:0.9rem;text-align:center' },
          enfants: [
            el('a', {
              texte: '← Revenir à la connexion',
              attrs: {
                href: '#',
                'data-action': 'retour',
                onclick: (evenement) => {
                  evenement.preventDefault()
                  mode = 'connexion'
                  erreur = null
                  rendre()
                },
              },
            }),
          ],
        }),
      ]
    }
    return []
  }

  function rendre() {
    vider(racine)
    if (minuteur) clearTimeout(minuteur)

    const lienPublic = el('p', {
      classe: 'muet petit',
      attrs: { style: 'margin-top:1rem;text-align:center' },
      enfants: [el('a', { texte: '← Revenir au formulaire public', attrs: { href: '#/' } })],
    })

    if (mode === 'panneau' && codeSecours) {
      monterCoquille({
        racine,
        etroit: true,
        enfants: [panneauCodeSecours({ code: codeSecours, onTermine: terminerPanneau }), lienPublic],
      })
      return
    }

    const { titre, sousTitre } = entete()
    /** @type {Node[]} */
    const enfants = [
      el('div', {
        classe: 'carte__titre',
        enfants: [el('div', { enfants: [el('h2', { texte: titre }), el('p', { texte: sousTitre })] })],
      }),
    ]

    if (erreur) enfants.push(alerte('erreur', erreur))

    enfants.push(construireFormulaire(), ...liensSecondaires())
    if (mode === 'creation' || mode === 'connexion') {
      enfants.push(
        el('div', {
          classe: 'alerte alerte--attention',
          attrs: { style: 'margin-top:1rem' },
          texte:
            'Ce verrou est local et dissuasif : il empêche un accès accidentel, mais ne chiffre pas les données enregistrées dans le navigateur.',
        }),
      )
    }

    enfants.push(lienPublic)

    monterCoquille({
      racine,
      etroit: true,
      enfants: [el('section', { classe: 'carte apparait', enfants })],
    })

    if (mode === 'oubli' && Date.now() < attenteJusqua) {
      minuteur = setTimeout(rendre, Math.max(500, attenteJusqua - Date.now()))
    }

    const premier = /** @type {HTMLElement|null} */ (racine.querySelector('input'))
    premier?.focus()
  }

  demarrer()
}
