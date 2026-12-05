import {
  connecter,
  demanderCodeReinitialisation,
  reinitialiserMotDePasse,
} from '../data/adapters/compte-admin.js'
import { secretAdminConfigure } from '../lib/admin-secret.js'
import { envoyerCodeReinitialisation } from '../lib/email.js'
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
import { ecranRappel } from './ecran-rappel.js'

const MAX_ECHECS = 5
const ATTENTE_MS = 30_000
const CLE_ECHECS_CODE = 'jconnect.echecsCode'
const CLE_ATTENTE_CODE = 'jconnect.attenteCode'
const CLE_ECHECS_SECRET = 'jconnect.echecsSecret'
const CLE_ATTENTE_SECRET = 'jconnect.attenteSecret'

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
  /** @type {'secret'|'connexion'|'oubli'|'nouveau'|'panneau'|'nonConfigure'|'rappel'} */
  let mode = 'secret'
  let aRecuperation = false
  /** @type {string|null} */
  let erreur = null
  let enCours = false
  let echecs = 0
  let attenteJusqua = 0
  let echecsCode = lireSession(CLE_ECHECS_CODE)
  let attenteCodeJusqua = lireSession(CLE_ATTENTE_CODE)
  let echecsSecret = lireSession(CLE_ECHECS_SECRET)
  let attenteSecretJusqua = lireSession(CLE_ATTENTE_SECRET)
  /** @type {ReturnType<typeof setTimeout>|null} */
  let minuteur = null
  let saisie = {
    secret: '',
    code: '',
    secours: '',
    nouveau: '',
    nouveauConfirmation: '',
    codeOtp: '',
  }
  let codeSecours = ''
  /** @type {{niveau: 'info'|'succes'|'erreur', texte: string}|null} */
  let retourRappel = null
  /** @type {{codeDemande: boolean, envoi: {ok: boolean, raison?: string}|null}} */
  let recuperation = { codeDemande: false, envoi: null }

  const secondesRestantes = () => Math.max(0, Math.ceil((attenteJusqua - Date.now()) / 1000))

  async function demarrer() {
    vider(racine)
    let reglages = {}
    try {
      reglages = (await store.lireReglages()) ?? {}
    } catch (_) {
      /* reglages vides : le secret partagé reste exigé */
    }
    aRecuperation = Boolean(reglages.recuperation?.hash)
    if (!secretAdminConfigure()) mode = 'nonConfigure'
    else mode = reglages.verrou?.hash ? 'connexion' : 'secret'
    rendre()
  }

  /**
   * Connexion : le serveur fait foi.
   *
   * `POST /api/session` vérifie le mot de passe contre `admin_config` en base
   * (repli `ADMIN_HASH`/`ADMIN_SEL` uniquement tant qu'aucune ligne n'existe).
   * Aucune comparaison locale n'est faite ici : `VITE_ADMIN_HASH` est figé au
   * build, donc obsolète dès le premier changement de mot de passe.
   * @param {string} secret
   * @returns {Promise<string|null>}
   */
  async function verifierSecret(secret) {
    if (Date.now() < attenteSecretJusqua) {
      return `Trop de tentatives. Réessaie dans ${Math.max(0, Math.ceil((attenteSecretJusqua - Date.now()) / 1000))} s.`
    }
    const session = await avecVerrouNavigateur('jconnect-deverrouiller', () => connecter(secret))
    if (!session.ok) {
      if (session.refus) {
        echecsSecret += 1
        if (echecsSecret >= MAX_ECHECS) {
          attenteSecretJusqua = Date.now() + ATTENTE_MS
          echecsSecret = 0
          ecrireSession(CLE_ATTENTE_SECRET, attenteSecretJusqua)
          ecrireSession(CLE_ECHECS_SECRET, 0)
          return `Trop de tentatives. Réessaie dans ${Math.ceil(ATTENTE_MS / 1000)} s.`
        }
        ecrireSession(CLE_ECHECS_SECRET, echecsSecret)
        return session.message ?? 'Mot de passe incorrect.'
      }
      // Erreur réseau ou serveur : ce n'est pas un échec d'authentification.
      return session.message ?? 'Connexion au serveur impossible. Réessaie dans un instant.'
    }
    echecsSecret = 0
    attenteSecretJusqua = 0
    effacerSession(CLE_ECHECS_SECRET)
    effacerSession(CLE_ATTENTE_SECRET)
    debloquerSession()
    onSucces?.()
    return null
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
    if (modeAvant === 'secret') resultat = await verifierSecret(saisie.secret)
    else if (modeAvant === 'connexion') resultat = await deverrouiller(saisie.code)
    else if (modeAvant === 'oubli') resultat = await verifierOubli(saisie.secours)
    else if (modeAvant === 'nouveau') resultat = await definirNouveauCode(saisie.nouveau, saisie.nouveauConfirmation)
    else if (modeAvant === 'rappel') resultat = await validerReinitialisation()

    enCours = false
    if (resultat) {
      erreur = resultat
      saisie =
        modeAvant === 'nouveau'
          ? { ...saisie, nouveau: '', nouveauConfirmation: '' }
          : { ...saisie, secret: '', code: '', secours: '' }
      rendre()
      return
    }
    if (mode !== modeAvant && mode !== 'connexion') rendre()
  }

  /**
   * Demande un code de réinitialisation côté serveur, puis l'envoie par email.
   * @returns {Promise<void>}
   */
  async function demanderRappel() {
    retourRappel = { niveau: 'info', texte: 'Demande en cours…' }
    rendre()
    const demande = await demanderCodeReinitialisation()
    if (!demande.ok) {
      retourRappel = { niveau: 'erreur', texte: demande.message ?? 'Demande impossible.' }
      rendre()
      return
    }
    // Le code n'est jamais affiché ici : il part par email via EmailJS.
    const envoi = await envoyerCodeReinitialisation(demande.code ?? '')
    recuperation = { codeDemande: true, envoi }
    retourRappel = envoi.ok
      ? { niveau: 'succes', texte: 'Code envoyé par email. Il expire dans 15 minutes.' }
      : {
          niveau: 'erreur',
          texte:
            envoi.raison === 'non-configure'
              ? 'EmailJS n’est pas configuré : demande le code au responsable.'
              : 'Envoi impossible. Réessaie dans un instant.',
        }
    rendre()
  }

  /** Phase 2 : code reçu + nouveau mot de passe. */
  async function validerReinitialisation() {
    if (saisie.nouveau !== saisie.nouveauConfirmation) {
      return 'Les deux mots de passe ne correspondent pas.'
    }
    const resultat = await reinitialiserMotDePasse({
      code: saisie.codeOtp,
      motDePasse: saisie.nouveau,
      confirmation: saisie.nouveauConfirmation,
    })
    if (!resultat.ok) return resultat.message ?? 'Réinitialisation impossible.'
    // Le serveur ouvre la session : on débloque aussi le verrou d'écran local.
    debloquerSession()
    onSucces?.()
    return null
  }

  function terminerPanneau() {
    debloquerSession()
    onSucces?.()
  }

  /** @returns {{titre: string, sousTitre: string}} */
  function entete() {
    switch (mode) {
      case 'secret':
        return {
          titre: 'Accès responsable',
          sousTitre: 'Saisis le mot de passe administrateur pour consulter et modifier l’annuaire.',
        }
      case 'nonConfigure':
        return {
          titre: 'Espace responsable indisponible',
          sousTitre: 'Mot de passe administrateur non configuré pour cette installation. Contacte le responsable.',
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
      case 'rappel':
        return {
          titre: 'Mot de passe oublié',
          sousTitre:
            'Nous pouvons t’envoyer un code de vérification par email, puis tu choisiras un nouveau mot de passe.',
        }
      default:
        return {
          titre: 'Espace responsable',
          sousTitre: 'Saisis ton code pour consulter et modifier l’annuaire.',
        }
    }
  }

  /**
   * Bouton « afficher / masquer » pour le champ mot de passe courant.
   * Ne duplique pas le champ : agit sur le premier `input[type=password]`.
   * @param {HTMLElement} formulaire
   */
  function boutonAfficher(formulaire) {
    const bascule = el('button', {
      classe: 'btn btn--fantome btn--petit',
      attrs: { type: 'button', style: 'margin-top:0.4rem', 'aria-pressed': 'false' },
      texte: 'Afficher',
    })
    bascule.addEventListener('click', () => {
      const zone = formulaire.querySelector('input[type="password"], input[type="text"][name="secret"]')
      if (!zone) return
      const visible = zone.getAttribute('type') === 'text'
      zone.setAttribute('type', visible ? 'password' : 'text')
      bascule.setAttribute('aria-pressed', visible ? 'false' : 'true')
      bascule.textContent = visible ? 'Afficher' : 'Masquer'
    })
    return bascule
  }

  /** @returns {HTMLElement} */
  function construireFormulaire() {
    if (mode === 'nonConfigure' || mode === 'panneau' || mode === 'rappel') return null
    const formulaire = el('form', { attrs: { novalidate: 'novalidate', onsubmit: soumettre } })

    if (mode === 'secret') {
      formulaire.append(
        champ({
          label: 'Mot de passe',
          nom: 'secret',
          type: 'password',
          valeur: saisie.secret,
          requis: true,
          autocomplete: 'current-password',
          aide: 'Mot de passe administrateur, communiqué par le responsable.',
          onInput: (valeur) => {
            saisie = { ...saisie, secret: valeur }
          },
        }),
        boutonAfficher(formulaire),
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

    const attente =
      (mode === 'oubli' && Date.now() < attenteJusqua) ||
      (mode === 'secret' && Date.now() < attenteSecretJusqua)
    const libelles = {
      secret: 'Se connecter',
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
          texte: enCours
            ? 'Vérification…'
            : attente
              ? `Patiente ${Math.max(0, Math.ceil(((mode === 'secret' ? attenteSecretJusqua : attenteJusqua) - Date.now()) / 1000))} s`
              : libelle,
        }),
      )
    }

    return formulaire
  }

  /** @returns {Node[]} */
  function liensSecondaires() {
    if (mode === 'secret') {
      return [
        el('p', {
          classe: 'muet petit',
          attrs: { style: 'margin-top:0.9rem;text-align:center' },
          enfants: [
            el('a', {
              texte: 'Mot de passe oublié ?',
              attrs: {
                href: '#',
                'data-action': 'rappel',
                onclick: (evenement) => {
                  evenement.preventDefault()
                  retourRappel = null
                  mode = 'rappel'
                  rendre()
                },
              },
            }),
          ],
        }),
      ]
    }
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
    if (mode === 'rappel') {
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
                  mode = 'secret'
                  retourRappel = null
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

    if (mode === 'rappel') {
      const panneau = ecranRappel({
        retour: retourRappel,
        codeDemande: recuperation.codeDemande,
        codeOtp: saisie.codeOtp,
        nouveau: saisie.nouveau,
        confirmation: saisie.nouveauConfirmation,
        demander: () => demanderRappel(),
        surCode: (valeur) => {
          saisie = { ...saisie, codeOtp: valeur }
        },
        surNouveau: (valeur) => {
          saisie = { ...saisie, nouveau: valeur }
        },
        surConfirmation: (valeur) => {
          saisie = { ...saisie, nouveauConfirmation: valeur }
        },
        liens: [],
      })
      // Le bouton de soumission est dans le panneau : on écoute ici, car
      // `soumettre` doit rester accroché au gestionnaire global.
      panneau.addEventListener('click', (evenement) => {
        const cible = /** @type {HTMLElement} */ (evenement.target)
        if (cible?.closest?.('button[type="submit"]')) {
          evenement.preventDefault()
          soumettre(/** @type {Event} */ (evenement))
        }
      })
      enfants.push(panneau, ...liensSecondaires(), lienPublic)
      monterCoquille({
        racine,
        etroit: true,
        enfants: [el('section', { classe: 'carte apparait', enfants })],
      })
      return
    }

    enfants.push(construireFormulaire(), ...liensSecondaires())
    if (mode === 'secret' || mode === 'connexion') {
      enfants.push(
        el('div', {
          classe: 'alerte alerte--attention',
          attrs: { style: 'margin-top:1rem' },
          texte:
            'L’accès est réservé au responsable : le secret est identique sur tous les appareils et aucun accès ne peut être créé depuis cette page. Les fiches restent enregistrées localement dans le navigateur.',
        }),
      )
    }

    enfants.push(lienPublic)

    monterCoquille({
      racine,
      etroit: true,
      enfants: [el('section', { classe: 'carte apparait', enfants })],
    })

    const attenteFin =
      mode === 'oubli'
        ? attenteJusqua
        : mode === 'secret'
          ? attenteSecretJusqua
          : 0
    if (attenteFin > Date.now()) {
      minuteur = setTimeout(rendre, Math.max(500, attenteFin - Date.now()))
    }

    const premier = /** @type {HTMLElement|null} */ (racine.querySelector('input'))
    premier?.focus()
  }

  demarrer()
}






