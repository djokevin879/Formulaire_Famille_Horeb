import { brouillonVide, normaliser, SUGGESTION_MAX, valider } from '../data/modele.js'
import {
  ACTIVITES,
  ANCIENNETES,
  COMPETENCES,
  CONSENTEMENT_TEXTE,
  DEPARTEMENTS,
  FREQUENCES,
  MOIS,
  NIVEAUX_ETUDES,
  PRESENCES,
  QUARTIERS_SUGGERES,
  RAISONS,
  SEXES,
  SITUATIONS_MATRIMONIALES,
  SITUATIONS_PRO,
  STATUTS_SPIRITUELS,
  TRANCHES_AGE,
} from '../data/referentiels.js'
import { champ } from '../ui/champ.js'
import { groupeChoix } from '../ui/choix.js'
import { monterCoquille } from '../ui/coquille.js'
import { el, vider } from '../ui/dom.js'
import { coquilleEtape } from '../ui/etape.js'
import { champPhoto } from '../ui/photo.js'

const TOTAL = 4

const TITRES = {
  1: 'Identité et présence à Bouaké',
  2: 'Vie chrétienne et engagement',
  3: 'Études, emploi et compétences',
  4: 'Participation et attentes',
}

const INTROS = {
  1: 'Commençons par faire connaissance. Ces informations restent internes au groupe.',
  2: 'Ton parcours et ton engagement dans la Famille Horeb.',
  3: 'Ce que tu fais et ce que tu sais faire : cela nous aide à proposer les bonnes activités.',
  4: 'Dis-nous comment tu souhaites participer, puis valide ton inscription.',
}

const CHAMPS_ETAPE = {
  1: [
    'photo', 'nom', 'prenoms', 'sexe', 'tranche_age', 'anniversaire_jour', 'anniversaire_mois',
    'whatsapp', 'telephone_secondaire', 'quartier', 'presence_bouake', 'presence_precision',
    'raison_presence', 'raison_precision', 'situation_matrimoniale',
  ],
  2: ['anciennete', 'statut_spirituel', 'departements', 'poste_bureau', 'poste_bureau_precision'],
  3: ['situation_pro', 'niveau_etudes', 'filiere', 'etablissement', 'competences', 'competence_autre'],
  4: ['frequence', 'activites', 'activite_autre', 'suggestion', 'consentement'],
}

const jours = Array.from({ length: 31 }, (_, index) => ({
  valeur: String(index + 1),
  libelle: String(index + 1),
}))

const mois = MOIS.map((nom, index) => ({
  valeur: String(index + 1),
  libelle: nom.charAt(0).toUpperCase() + nom.slice(1),
}))

export function monterInscription({ racine, store, onTermine, retourAdmin = false }) {
  let brouillon = brouillonVide()
  let etape = 1
  let erreurs = {}
  let envoiEnCours = false
  let restaure = false
  let messagePhoto = ''
  let minuteur = null
  let termine = false

  function sauver() {
    clearTimeout(minuteur)
    minuteur = setTimeout(() => {
      store.sauverBrouillon(brouillon).catch(() => {})
    }, 250)
  }

  function modifier(nom, valeur, reafficher = false) {
    brouillon = { ...brouillon, [nom]: valeur }
    delete erreurs[nom]
    sauver()
    if (reafficher) rendre()
  }

  function erreursEtape(numero) {
    const { erreurs: toutes } = valider(brouillon)
    const filtrees = {}
    for (const champNom of CHAMPS_ETAPE[numero]) {
      if (toutes[champNom]) filtrees[champNom] = toutes[champNom]
    }
    return filtrees
  }

  function focusPremiereErreur() {
    requestAnimationFrame(() => {
      racine.querySelector('[aria-invalid="true"]')?.focus()
    })
  }

  async function soumettre() {
    if (envoiEnCours) return
    const resultat = valider(brouillon)
    if (!resultat.valide) {
      erreurs = resultat.erreurs
      const premiere = [1, 2, 3, 4].find((numero) =>
        CHAMPS_ETAPE[numero].some((champNom) => resultat.erreurs[champNom]),
      )
      etape = premiere ?? 4
      rendre()
      focusPremiereErreur()
      return
    }

    envoiEnCours = true
    rendre()
    try {
      const membre = await store.creerMembre(normaliser(brouillon))
      await store.effacerBrouillon().catch(() => {})
      termine = true
      onTermine?.(membre)
    } catch (cause) {
      // Le message exact remonte du client API : le jeune sait quoi corriger.
      const detail = cause instanceof Error && cause.message ? cause.message : ''
      erreurs = {
        _general: detail
          ? `${detail} Tes réponses sont conservées sur cet appareil.`
          : 'L’enregistrement a échoué. Tes réponses sont conservées : vérifie ta connexion puis réessaie.',
      }
      envoiEnCours = false
      rendre()
      focusGeneral()
    }
  }

  /** Remonte au message d'erreur général pour qu'il soit réellement vu. */
  function focusGeneral() {
    const alerte = racine.querySelector('.alerte--erreur')
    if (!alerte) return
    alerte.setAttribute('tabindex', '-1')
    // Certains environnements exposent `scrollIntoView`/`focus` en non-fonction.
    if (typeof alerte.scrollIntoView === 'function') {
      alerte.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }
    if (typeof alerte.focus === 'function') alerte.focus()
  }

  function avancer() {
    if (envoiEnCours || termine) return
    if (etape < TOTAL) {
      const trouvees = erreursEtape(etape)
      if (Object.keys(trouvees).length > 0) {
        erreurs = { ...erreurs, ...trouvees }
        rendre()
        focusPremiereErreur()
        return
      }
      etape += 1
      rendre()
      return
    }
    soumettre()
  }

  function reculer() {
    if (etape > 1) {
      etape -= 1
      rendre()
    }
  }

  function hero() {
    return el('div', {
      classe: 'hero',
      enfants: [
        el('img', { attrs: { src: '/logo.png', alt: 'Logo Famille Horeb', width: '88', height: '88' } }),
        el('h1', { texte: 'Recensement de la jeunesse' }),
        el('p', {
          texte:
            'Famille Horeb — JADCI Béthel, Bouaké. Remplis ta fiche une seule fois : tu recevras un numéro de membre.',
        }),
        el('span', { classe: 'hero__duree', texte: '⏱ Moins de 3 minutes' }),
      ],
    })
  }

  function banniereReprise() {
    if (!restaure) return null
    return el('div', {
      classe: 'alerte alerte--info',
      enfants: [
        el('span', { texte: 'Nous avons retrouvé une saisie commencée sur cet appareil.' }),
        el('button', {
          classe: 'lien-discret',
          texte: 'Recommencer à zéro',
          attrs: {
            type: 'button',
            onclick: async () => {
              brouillon = brouillonVide()
              erreurs = {}
              etape = 1
              restaure = false
              await store.effacerBrouillon().catch(() => {})
              rendre()
            },
          },
        }),
      ],
    })
  }

  function contenuEtape1() {
    return [
      champPhoto({
        valeur: brouillon.photo,
        erreur: erreurs.photo,
        onPhoto: (blob) => {
          messagePhoto = ''
          modifier('photo', blob, true)
        },
        onErreur: (message) => {
          messagePhoto = message
          rendre()
        },
      }),
      messagePhoto ? el('div', { classe: 'alerte alerte--attention', texte: messagePhoto }) : null,
      el('div', {
        classe: 'grille grille--2',
        enfants: [
          champ({
            label: 'Nom de famille',
            nom: 'nom',
            valeur: brouillon.nom,
            requis: true,
            erreur: erreurs.nom,
            autocomplete: 'family-name',
            onInput: (valeur) => modifier('nom', valeur),
          }),
          champ({
            label: 'Prénoms',
            nom: 'prenoms',
            valeur: brouillon.prenoms,
            requis: true,
            erreur: erreurs.prenoms,
            autocomplete: 'given-name',
            onInput: (valeur) => modifier('prenoms', valeur),
          }),
        ],
      }),
      groupeChoix({
        label: 'Sexe',
        nom: 'sexe',
        options: SEXES,
        valeur: brouillon.sexe,
        erreur: erreurs.sexe,
        deuxColonnes: true,
        onChange: (valeur) => modifier('sexe', valeur, true),
      }),
      el('div', {
        classe: 'grille grille--2',
        enfants: [
          champ({
            label: 'Tranche d’âge',
            nom: 'tranche_age',
            type: 'select',
            options: TRANCHES_AGE,
            valeur: brouillon.tranche_age,
            requis: true,
            erreur: erreurs.tranche_age,
            onChange: (valeur) => modifier('tranche_age', valeur),
          }),
          el('fieldset', {
            classe: 'groupe',
            enfants: [
              el('legend', {
                classe: 'groupe__legende',
                enfants: [
                  'Anniversaire',
                  el('span', { classe: 'champ__requis', texte: '*', attrs: { 'aria-hidden': 'true' } }),
                ],
              }),
              el('div', {
                classe: 'grille grille--2',
                enfants: [
                  champ({
                    label: 'Jour',
                    nom: 'anniversaire_jour',
                    type: 'select',
                    options: jours,
                    valeur: brouillon.anniversaire_jour ?? '',
                    requis: true,
                    erreur: erreurs.anniversaire_jour,
                    onChange: (valeur) => modifier('anniversaire_jour', valeur),
                  }),
                  champ({
                    label: 'Mois',
                    nom: 'anniversaire_mois',
                    type: 'select',
                    options: mois,
                    valeur: brouillon.anniversaire_mois ?? '',
                    requis: true,
                    erreur: erreurs.anniversaire_mois,
                    onChange: (valeur) => modifier('anniversaire_mois', valeur),
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      el('div', {
        classe: 'grille grille--2',
        enfants: [
          champ({
            label: 'Numéro WhatsApp',
            nom: 'whatsapp',
            type: 'tel',
            valeur: brouillon.whatsapp,
            requis: true,
            erreur: erreurs.whatsapp,
            placeholder: '07 07 07 07 07',
            inputmode: 'tel',
            autocomplete: 'tel',
            aide: 'Format ivoirien, avec ou sans +225.',
            onInput: (valeur) => modifier('whatsapp', valeur),
          }),
          champ({
            label: 'Deuxième numéro (appel)',
            nom: 'telephone_secondaire',
            type: 'tel',
            valeur: brouillon.telephone_secondaire,
            erreur: erreurs.telephone_secondaire,
            placeholder: 'Facultatif',
            inputmode: 'tel',
            onInput: (valeur) => modifier('telephone_secondaire', valeur),
          }),
        ],
      }),
      champ({
        label: 'Quartier d’habitation à Bouaké',
        nom: 'quartier',
        valeur: brouillon.quartier,
        requis: true,
        erreur: erreurs.quartier,
        placeholder: 'Ex. Air France',
        suggestions: QUARTIERS_SUGGERES,
        onInput: (valeur) => modifier('quartier', valeur),
      }),
      groupeChoix({
        label: 'Présence à Bouaké',
        nom: 'presence_bouake',
        options: PRESENCES,
        valeur: brouillon.presence_bouake,
        erreur: erreurs.presence_bouake,
        onChange: (valeur) => modifier('presence_bouake', valeur, true),
      }),
      brouillon.presence_bouake === 'demenage'
        ? champ({
            label: 'Ville ou situation actuelle',
            nom: 'presence_precision',
            valeur: brouillon.presence_precision,
            requis: true,
            erreur: erreurs.presence_precision,
            onInput: (valeur) => modifier('presence_precision', valeur),
          })
        : null,
      champ({
        label: 'Raison principale de ta présence',
        nom: 'raison_presence',
        type: 'select',
        options: RAISONS,
        valeur: brouillon.raison_presence,
        requis: true,
        erreur: erreurs.raison_presence,
        onChange: (valeur) => modifier('raison_presence', valeur, true),
      }),
      brouillon.raison_presence === 'autre'
        ? champ({
            label: 'Précise ta situation',
            nom: 'raison_precision',
            valeur: brouillon.raison_precision,
            requis: true,
            erreur: erreurs.raison_precision,
            onInput: (valeur) => modifier('raison_precision', valeur),
          })
        : null,
      groupeChoix({
        label: 'Situation matrimoniale',
        nom: 'situation_matrimoniale',
        options: SITUATIONS_MATRIMONIALES,
        valeur: brouillon.situation_matrimoniale,
        erreur: erreurs.situation_matrimoniale,
        deuxColonnes: true,
        onChange: (valeur) => modifier('situation_matrimoniale', valeur, true),
      }),
    ]
  }

  function contenuEtape2() {
    return [
      champ({
        label: 'Ancienneté à l’église',
        nom: 'anciennete',
        type: 'select',
        options: ANCIENNETES,
        valeur: brouillon.anciennete,
        requis: true,
        erreur: erreurs.anciennete,
        onChange: (valeur) => modifier('anciennete', valeur),
      }),
      groupeChoix({
        label: 'Statut spirituel',
        nom: 'statut_spirituel',
        options: STATUTS_SPIRITUELS,
        multiple: true,
        valeur: brouillon.statut_spirituel,
        erreur: erreurs.statut_spirituel,
        onChange: (valeurs) => modifier('statut_spirituel', valeurs),
      }),
      groupeChoix({
        label: 'Département(s) d’église',
        nom: 'departements',
        options: DEPARTEMENTS,
        multiple: true,
        exclusive: 'aucun',
        valeur: brouillon.departements,
        erreur: erreurs.departements,
        onChange: (valeurs) => modifier('departements', valeurs),
      }),
      groupeChoix({
        label: 'Postes-tu au bureau de la Famille Horeb ?',
        nom: 'poste_bureau',
        options: [
          { valeur: 'non', libelle: 'Non, simple membre' },
          { valeur: 'oui', libelle: 'Oui, membre du bureau' },
        ],
        valeur: brouillon.poste_bureau ? 'oui' : 'non',
        deuxColonnes: true,
        onChange: (valeur) => modifier('poste_bureau', valeur === 'oui', true),
      }),
      brouillon.poste_bureau
        ? champ({
            label: 'Quel poste ?',
            nom: 'poste_bureau_precision',
            valeur: brouillon.poste_bureau_precision,
            requis: true,
            erreur: erreurs.poste_bureau_precision,
            placeholder: 'Ex. Trésorier',
            onInput: (valeur) => modifier('poste_bureau_precision', valeur),
          })
        : null,
    ]
  }

  function contenuEtape3() {
    return [
      el('div', {
        classe: 'grille grille--2',
        enfants: [
          champ({
            label: 'Situation socio-professionnelle',
            nom: 'situation_pro',
            type: 'select',
            options: SITUATIONS_PRO,
            valeur: brouillon.situation_pro,
            requis: true,
            erreur: erreurs.situation_pro,
            onChange: (valeur) => modifier('situation_pro', valeur),
          }),
          champ({
            label: 'Niveau d’études atteint',
            nom: 'niveau_etudes',
            type: 'select',
            options: NIVEAUX_ETUDES,
            valeur: brouillon.niveau_etudes,
            requis: true,
            erreur: erreurs.niveau_etudes,
            onChange: (valeur) => modifier('niveau_etudes', valeur),
          }),
        ],
      }),
      el('div', {
        classe: 'grille grille--2',
        enfants: [
          champ({
            label: 'Filière ou spécialité',
            nom: 'filiere',
            valeur: brouillon.filiere,
            erreur: erreurs.filiere,
            placeholder: 'Ex. Droit, Biologie, Coiffure',
            onInput: (valeur) => modifier('filiere', valeur),
          }),
          champ({
            label: 'Établissement ou entreprise',
            nom: 'etablissement',
            valeur: brouillon.etablissement,
            erreur: erreurs.etablissement,
            placeholder: 'Ex. UAO Bouaké',
            onInput: (valeur) => modifier('etablissement', valeur),
          }),
        ],
      }),
      groupeChoix({
        label: 'Compétences utiles à la jeunesse',
        nom: 'competences',
        options: COMPETENCES,
        multiple: true,
        requis: false,
        valeur: brouillon.competences,
        erreur: erreurs.competences,
        onChange: (valeurs) => modifier('competences', valeurs, valeurs.includes('autre')),
      }),
      brouillon.competences.includes('autre')
        ? champ({
            label: 'Précise ta compétence',
            nom: 'competence_autre',
            valeur: brouillon.competence_autre,
            requis: true,
            erreur: erreurs.competence_autre,
            onInput: (valeur) => modifier('competence_autre', valeur),
          })
        : null,
    ]
  }

  function contenuEtape4() {
    const compteur = el('p', {
      classe: `compteur${brouillon.suggestion.length > SUGGESTION_MAX ? ' compteur--alerte' : ''}`,
      texte: `${brouillon.suggestion.length} / ${SUGGESTION_MAX} caractères`,
    })

    const zoneSuggestion = champ({
      label: 'Suggestion ou sujet de prière',
      nom: 'suggestion',
      type: 'textarea',
      valeur: brouillon.suggestion,
      erreur: erreurs.suggestion,
      rows: 5,
      placeholder: 'Facultatif — 1 000 caractères maximum.',
      onInput: (valeur) => {
        modifier('suggestion', valeur)
        compteur.textContent = `${valeur.length} / ${SUGGESTION_MAX} caractères`
        compteur.classList.toggle('compteur--alerte', valeur.length > SUGGESTION_MAX)
      },
    })
    zoneSuggestion.append(compteur)

    const consentement = el('input', {
      attrs: { type: 'checkbox', id: 'consentement', name: 'consentement' },
    })
    consentement.checked = brouillon.consentement === true
    consentement.addEventListener('change', () => {
      modifier('consentement', consentement.checked, true)
    })

    const blocConsentement = el('label', {
      classe: `option${brouillon.consentement ? ' option--coche' : ''}`,
      attrs: { for: 'consentement' },
      enfants: [
        consentement,
        el('span', { classe: 'option__texte', enfants: [el('span', { texte: CONSENTEMENT_TEXTE })] }),
      ],
    })

    return [
      champ({
        label: 'Fréquence de participation',
        nom: 'frequence',
        type: 'select',
        options: FREQUENCES,
        valeur: brouillon.frequence,
        requis: true,
        erreur: erreurs.frequence,
        onChange: (valeur) => modifier('frequence', valeur),
      }),
      groupeChoix({
        label: 'Activités prioritaires souhaitées',
        nom: 'activites',
        options: ACTIVITES,
        multiple: true,
        requis: false,
        valeur: brouillon.activites,
        erreur: erreurs.activites,
        onChange: (valeurs) => modifier('activites', valeurs, valeurs.includes('autre')),
      }),
      brouillon.activites.includes('autre')
        ? champ({
            label: 'Précise l’activité souhaitée',
            nom: 'activite_autre',
            valeur: brouillon.activite_autre,
            requis: true,
            erreur: erreurs.activite_autre,
            onInput: (valeur) => modifier('activite_autre', valeur),
          })
        : null,
      zoneSuggestion,
      el('div', {
        classe: 'champ',
        enfants: [
          blocConsentement,
          erreurs.consentement ? el('p', { classe: 'champ__erreur', texte: erreurs.consentement }) : null,
        ],
      }),
    ]
  }

  function contenu() {
    if (etape === 1) return contenuEtape1()
    if (etape === 2) return contenuEtape2()
    if (etape === 3) return contenuEtape3()
    return contenuEtape4()
  }

  function rendre() {
    vider(racine)

    const actions = el('div', {
      classe: 'ligne ligne--droite',
      attrs: { style: 'margin-top:1.4rem' },
    })

    if (etape > 1) {
      actions.append(
        el('button', {
          classe: 'btn btn--secondaire',
          attrs: { type: 'button', onclick: reculer, disabled: envoiEnCours ? true : null },
          enfants: ['Retour'],
        }),
      )
    }

    actions.append(
      el('button', {
        classe: 'btn',
        attrs: {
          type: 'button',
          onclick: avancer,
          disabled: envoiEnCours ? true : null,
        },
        enfants: [
          envoiEnCours
            ? 'Envoi…'
            : etape === TOTAL
              ? 'Valider mon inscription'
              : 'Continuer',
        ],
      }),
    )

    const corps = [
      hero(),
      banniereReprise(),
      erreurs._general ? el('div', { classe: 'alerte alerte--erreur', texte: erreurs._general }) : null,
      coquilleEtape({
        numero: etape,
        total: TOTAL,
        titre: TITRES[etape],
        intro: INTROS[etape],
        contenu: el('div', { classe: 'pile', enfants: enfantsFiltres(contenu()) }),
        actions,
      }),
      el('p', {
        classe: 'muet petit',
        attrs: { style: 'margin-top:0.9rem;text-align:center' },
        texte: 'Tes réponses sont enregistrées automatiquement sur cet appareil jusqu’à l’envoi.',
      }),
    ]

    if (retourAdmin) {
      corps.push(
        el('p', {
          classe: 'muet petit',
          attrs: { style: 'text-align:center' },
          enfants: [el('a', { texte: 'Annuler et revenir à l’annuaire', attrs: { href: '#/admin' } })],
        }),
      )
    }

    monterCoquille({ racine, enfants: corps, etroit: true })
  }

  function enfantsFiltres(liste) {
    return liste.filter((element) => element !== null && element !== undefined && element !== false)
  }

  async function demarrer() {
    try {
      const existant = await store.chargerBrouillon()
      if (existant && (existant.nom || existant.prenoms || existant.photo)) {
        brouillon = { ...brouillonVide(), ...existant }
        restaure = true
      }
    } catch (_) {
      /* un brouillon illisible ne doit pas bloquer le formulaire */
    }
    rendre()
  }

  demarrer()
}
