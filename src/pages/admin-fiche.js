import { normaliser, valider } from '../data/modele.js'
import {
  ACTIVITES,
  ANCIENNETES,
  COMPETENCES,
  DEPARTEMENTS,
  FREQUENCES,
  libelle,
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
import { formaterAnniversaire, formaterTelephone } from '../format.js'
import { naviguer } from '../router.js'
import { champ } from '../ui/champ.js'
import { groupeChoix } from '../ui/choix.js'
import { actionsAdmin, monterCoquille } from '../ui/coquille.js'
import { el, icone, ouvrirModale, vider } from '../ui/dom.js'

const dateLisible = (iso) => {
  if (!iso) return '—'
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
}

function donnee(label, valeur) {
  return el('div', {
    classe: 'donnee',
    enfants: [
      el('dt', { texte: label }),
      el('dd', { texte: valeur || '—' }),
    ],
  })
}

const PRESENCE_BADGE = {
  resident: ['badge badge--vert', 'Réside à Bouaké'],
  absent: ['badge badge--orange', 'Absent temporairement'],
  demenage: ['badge badge--bleu', 'Déménagé'],
}

function badgePresence(membre) {
  const cle = typeof membre.presence_bouake === 'string' ? membre.presence_bouake : ''
  const [classe, texte] = Object.hasOwn(PRESENCE_BADGE, cle) ? PRESENCE_BADGE[cle] : ['badge badge--bleu', '—']
  return el('span', { classe, texte })
}

export function monterAdminFiche({ racine, store, id }) {
  let membre = null
  let chargement = true
  let erreur = null
  let edition = null
  let message = null

  async function charger() {
    chargement = true
    rendre()
    try {
      membre = await store.obtenirMembre(id)
      if (!membre) erreur = 'Cette fiche n’existe plus.'
    } catch (_) {
      erreur = 'Impossible de lire cette fiche.'
    }
    chargement = false
    rendre()
  }

  function enteteFiche() {
    const nomComplet = `${membre.prenoms ?? ''} ${membre.nom ?? ''}`.trim() || 'Fiche sans nom'
    let photo
    if (membre.photo) {
      const url = URL.createObjectURL(membre.photo)
      photo = el('img', { classe: 'fiche-entete__photo', attrs: { src: url, alt: '' } })
      photo.addEventListener('load', () => URL.revokeObjectURL(url))
    } else {
      photo = el('div', {
        classe: 'fiche-entete__photo',
        attrs: { style: 'display:grid;place-items:center;font-size:1.6rem;font-weight:700;color:var(--color-vert)' },
        texte: nomComplet.slice(0, 1).toUpperCase(),
      })
    }

    return el('div', {
      classe: 'fiche-entete',
      enfants: [
        photo,
        el('div', {
          attrs: { style: 'flex:1 1 12rem' },
          enfants: [
            el('h1', { attrs: { style: 'font-size:1.5rem;margin:0' }, texte: nomComplet }),
            el('div', {
              classe: 'ligne',
              attrs: { style: 'margin-top:0.35rem' },
              enfants: [
                el('span', { classe: 'fiche-code', texte: membre.code ?? '—' }),
                badgePresence(membre),
              ],
            }),
          ],
        }),
        el('div', {
          classe: 'ligne',
          enfants: [
            el('button', {
              classe: 'btn btn--secondaire btn--petit',
              attrs: { type: 'button', onclick: () => naviguer('/admin') },
              enfants: [icone('retour', 15), 'Annuaire'],
            }),
            el('button', {
              classe: 'btn btn--petit',
              attrs: { type: 'button', onclick: () => { edition = { ...membre }; rendre() } },
              texte: 'Modifier',
            }),
            el('button', {
              classe: 'btn btn--danger btn--petit',
              attrs: { type: 'button', onclick: demanderSuppression },
              enfants: [icone('poubelle', 15), 'Supprimer'],
            }),
          ],
        }),
      ],
    })
  }

  function vueLecture() {
    const statut = (membre.statut_spirituel ?? []).map((v) => libelle(STATUTS_SPIRITUELS, v)).join(', ')
    const departements = (membre.departements ?? []).map((v) => libelle(DEPARTEMENTS, v)).join(', ')
    const competences = (membre.competences ?? []).map((v) => libelle(COMPETENCES, v)).join(', ')
    const activites = (membre.activites ?? []).map((v) => libelle(ACTIVITES, v)).join(', ')
    const anniversaire =
      membre.anniversaire_jour && membre.anniversaire_mois
        ? formaterAnniversaire(membre.anniversaire_jour, membre.anniversaire_mois)
        : '—'

    return [
      el('section', {
        classe: 'carte',
        enfants: [
          el('h2', { classe: 'section-titre', texte: 'Identité' }),
          el('dl', {
            classe: 'donnees',
            enfants: [
              donnee('Nom', membre.nom),
              donnee('Prénoms', membre.prenoms),
              donnee('Sexe', libelle(SEXES, membre.sexe)),
              donnee('Tranche d’âge', libelle(TRANCHES_AGE, membre.tranche_age)),
              donnee('Anniversaire', anniversaire),
              donnee('Quartier', membre.quartier),
              donnee('WhatsApp', formaterTelephone(membre.whatsapp)),
              donnee('Deuxième numéro', formaterTelephone(membre.telephone_secondaire)),
            ],
          }),
        ],
      }),
      el('section', {
        classe: 'carte',
        enfants: [
          el('h2', { classe: 'section-titre', texte: 'Présence à Bouaké' }),
          el('dl', {
            classe: 'donnees',
            enfants: [
              donnee('Présence', libelle(PRESENCES, membre.presence_bouake)),
              donnee('Précision', membre.presence_precision),
              donnee('Raison', libelle(RAISONS, membre.raison_presence)),
              donnee('Précision', membre.raison_precision),
              donnee('Situation matrimoniale', libelle(SITUATIONS_MATRIMONIALES, membre.situation_matrimoniale)),
            ],
          }),
        ],
      }),
      el('section', {
        classe: 'carte',
        enfants: [
          el('h2', { classe: 'section-titre', texte: 'Vie chrétienne' }),
          el('dl', {
            classe: 'donnees',
            enfants: [
              donnee('Ancienneté', libelle(ANCIENNETES, membre.anciennete)),
              donnee('Statut spirituel', statut),
              donnee('Département(s)', departements),
              donnee('Poste au bureau', membre.poste_bureau ? membre.poste_bureau_precision || 'Oui' : 'Non'),
            ],
          }),
        ],
      }),
      el('section', {
        classe: 'carte',
        enfants: [
          el('h2', { classe: 'section-titre', texte: 'Études et compétences' }),
          el('dl', {
            classe: 'donnees',
            enfants: [
              donnee('Situation professionnelle', libelle(SITUATIONS_PRO, membre.situation_pro)),
              donnee('Niveau d’études', libelle(NIVEAUX_ETUDES, membre.niveau_etudes)),
              donnee('Filière', membre.filiere),
              donnee('Établissement', membre.etablissement),
              donnee('Compétences', competences),
              donnee('Précision', membre.competence_autre),
            ],
          }),
        ],
      }),
      el('section', {
        classe: 'carte',
        enfants: [
          el('h2', { classe: 'section-titre', texte: 'Participation' }),
          el('dl', {
            classe: 'donnees',
            enfants: [
              donnee('Fréquence', libelle(FREQUENCES, membre.frequence)),
              donnee('Activités souhaitées', activites),
              donnee('Précision', membre.activite_autre),
            ],
          }),
          el('div', {
            attrs: { style: 'margin-top:1rem' },
            enfants: [
              el('p', { classe: 'muet petit', texte: 'Suggestion ou sujet de prière' }),
              el('p', {
                attrs: { style: 'white-space:pre-wrap;margin-top:0.25rem' },
                texte: membre.suggestion || '—',
              }),
            ],
          }),
        ],
      }),
      el('section', {
        classe: 'carte',
        enfants: [
          el('h2', { classe: 'section-titre', texte: 'Traçabilité' }),
          el('dl', {
            classe: 'donnees',
            enfants: [
              donnee('Consentement', membre.consentement ? `Oui — ${dateLisible(membre.consentement_le)}` : 'Non'),
              donnee('Version du texte', membre.consentement_version),
              donnee('Créée le', dateLisible(membre.cree_le)),
              donnee('Modifiée le', dateLisible(membre.maj_le)),
            ],
          }),
        ],
      }),
    ]
  }

  function vueEdition() {
    const bloc = (nom, valeur) => {
      edition[nom] = valeur
    }

    return [
      el('section', {
        classe: 'carte',
        enfants: [
          el('h2', { classe: 'section-titre', texte: 'Modifier la fiche' }),
          el('div', {
            classe: 'grille grille--2',
            enfants: [
              champ({ label: 'Nom', nom: 'nom', valeur: edition.nom, requis: true, onInput: (v) => bloc('nom', v) }),
              champ({ label: 'Prénoms', nom: 'prenoms', valeur: edition.prenoms, requis: true, onInput: (v) => bloc('prenoms', v) }),
              champ({
                label: 'Sexe', nom: 'sexe', type: 'select', options: SEXES, valeur: edition.sexe,
                onChange: (v) => bloc('sexe', v),
              }),
              champ({
                label: 'Tranche d’âge', nom: 'tranche_age', type: 'select', options: TRANCHES_AGE, valeur: edition.tranche_age,
                onChange: (v) => bloc('tranche_age', v),
              }),
              champ({
                label: 'Quartier', nom: 'quartier', valeur: edition.quartier,
                suggestions: QUARTIERS_SUGGERES,
                onInput: (v) => bloc('quartier', v),
              }),
              champ({
                label: 'WhatsApp', nom: 'whatsapp', type: 'tel', valeur: edition.whatsapp, onInput: (v) => bloc('whatsapp', v),
              }),
              champ({
                label: 'Deuxième numéro', nom: 'telephone_secondaire', type: 'tel', valeur: edition.telephone_secondaire,
                onInput: (v) => bloc('telephone_secondaire', v),
              }),
              champ({
                label: 'Anniversaire (jour)', nom: 'anniversaire_jour', type: 'number', min: '1', max: '31',
                valeur: edition.anniversaire_jour ?? '', onInput: (v) => bloc('anniversaire_jour', v),
              }),
              champ({
                label: 'Anniversaire (mois)', nom: 'anniversaire_mois', type: 'number', min: '1', max: '12',
                valeur: edition.anniversaire_mois ?? '', onInput: (v) => bloc('anniversaire_mois', v),
              }),
              champ({
                label: 'Présence à Bouaké', nom: 'presence_bouake', type: 'select', options: PRESENCES,
                valeur: edition.presence_bouake, onChange: (v) => bloc('presence_bouake', v),
              }),
              champ({
                label: 'Précision présence', nom: 'presence_precision', valeur: edition.presence_precision,
                onInput: (v) => bloc('presence_precision', v),
              }),
              champ({
                label: 'Raison de présence', nom: 'raison_presence', type: 'select', options: RAISONS,
                valeur: edition.raison_presence, onChange: (v) => bloc('raison_presence', v),
              }),
              champ({
                label: 'Précision raison', nom: 'raison_precision', valeur: edition.raison_precision,
                onInput: (v) => bloc('raison_precision', v),
              }),
              champ({
                label: 'Situation matrimoniale', nom: 'situation_matrimoniale', type: 'select',
                options: SITUATIONS_MATRIMONIALES, valeur: edition.situation_matrimoniale,
                onChange: (v) => bloc('situation_matrimoniale', v),
              }),
              champ({
                label: 'Ancienneté', nom: 'anciennete', type: 'select', options: ANCIENNETES,
                valeur: edition.anciennete, onChange: (v) => bloc('anciennete', v),
              }),
              champ({
                label: 'Situation professionnelle', nom: 'situation_pro', type: 'select', options: SITUATIONS_PRO,
                valeur: edition.situation_pro, onChange: (v) => bloc('situation_pro', v),
              }),
              champ({
                label: 'Niveau d’études', nom: 'niveau_etudes', type: 'select', options: NIVEAUX_ETUDES,
                valeur: edition.niveau_etudes, onChange: (v) => bloc('niveau_etudes', v),
              }),
              champ({ label: 'Filière', nom: 'filiere', valeur: edition.filiere, onInput: (v) => bloc('filiere', v) }),
              champ({ label: 'Établissement', nom: 'etablissement', valeur: edition.etablissement, onInput: (v) => bloc('etablissement', v) }),
              champ({
                label: 'Fréquence', nom: 'frequence', type: 'select', options: FREQUENCES,
                valeur: edition.frequence, onChange: (v) => bloc('frequence', v),
              }),
            ],
          }),
          el('div', {
            attrs: { style: 'margin-top:1rem' },
            enfants: [
              groupeChoix({
                label: 'Statut spirituel', nom: 'statut_spirituel', options: STATUTS_SPIRITUELS, multiple: true,
                valeur: edition.statut_spirituel, onChange: (v) => bloc('statut_spirituel', v),
              }),
              groupeChoix({
                label: 'Département(s)', nom: 'departements', options: DEPARTEMENTS, multiple: true, exclusive: 'aucun',
                valeur: edition.departements, onChange: (v) => bloc('departements', v),
              }),
              groupeChoix({
                label: 'Poste au bureau', nom: 'poste_bureau',
                options: [
                  { valeur: 'non', libelle: 'Non' },
                  { valeur: 'oui', libelle: 'Oui' },
                ],
                valeur: edition.poste_bureau ? 'oui' : 'non',
                onChange: (v) => bloc('poste_bureau', v === 'oui'),
              }),
              champ({
                label: 'Précision du poste', nom: 'poste_bureau_precision', valeur: edition.poste_bureau_precision,
                onInput: (v) => bloc('poste_bureau_precision', v),
              }),
              groupeChoix({
                label: 'Compétences', nom: 'competences', options: COMPETENCES, multiple: true, requis: false,
                valeur: edition.competences, onChange: (v) => bloc('competences', v),
              }),
              champ({
                label: 'Précision compétence', nom: 'competence_autre', valeur: edition.competence_autre,
                onInput: (v) => bloc('competence_autre', v),
              }),
              groupeChoix({
                label: 'Activités souhaitées', nom: 'activites', options: ACTIVITES, multiple: true, requis: false,
                valeur: edition.activites, onChange: (v) => bloc('activites', v),
              }),
              champ({
                label: 'Précision activité', nom: 'activite_autre', valeur: edition.activite_autre,
                onInput: (v) => bloc('activite_autre', v),
              }),
              champ({
                label: 'Suggestion ou sujet de prière', nom: 'suggestion', type: 'textarea',
                valeur: edition.suggestion, onInput: (v) => bloc('suggestion', v),
              }),
            ],
          }),
          el('div', {
            classe: 'ligne ligne--droite',
            attrs: { style: 'margin-top:1.2rem' },
            enfants: [
              el('button', {
                classe: 'btn btn--secondaire',
                attrs: {
                  type: 'button',
                  onclick: () => {
                    edition = null
                    message = null
                    rendre()
                  },
                },
                texte: 'Annuler',
              }),
              el('button', {
                classe: 'btn',
                attrs: { type: 'button', onclick: enregistrer },
                texte: 'Enregistrer',
              }),
            ],
          }),
        ],
      }),
    ]
  }

  async function enregistrer() {
    try {
      const resultat = valider(edition)
      if (!resultat.valide) {
        message = { niveau: 'erreur', texte: Object.values(resultat.erreurs).slice(0, 3).join(' ') }
        rendre()
        return
      }
      await store.modifierMembre(membre.id, normaliser(edition))
      membre = await store.obtenirMembre(membre.id)
      edition = null
      message = { niveau: 'succes', texte: 'Fiche enregistrée.' }
      rendre()
    } catch (_) {
      message = { niveau: 'erreur', texte: 'Enregistrement impossible. Réessaie.' }
      rendre()
    }
  }

  function demanderSuppression() {
    let saisie = ''
    const bloc = champ({
      label: `Tape ${membre.code} pour confirmer`,
      nom: 'confirmation-suppression',
      valeur: '',
      placeholder: membre.code,
      onInput: (valeur) => {
        saisie = valeur.trim()
        confirmer.disabled = saisie !== membre.code
      },
    })

    const annuler = el('button', {
      classe: 'btn btn--secondaire',
      texte: 'Annuler',
      attrs: { type: 'button', onclick: () => fermer() },
    })

    const confirmer = el('button', {
      classe: 'btn btn--danger',
      texte: 'Supprimer définitivement',
      attrs: {
        type: 'button',
        disabled: true,
        onclick: async () => {
          try {
            await store.supprimerMembre(membre.id)
            fermer()
            naviguer('/admin')
          } catch (_) {
            fermer()
            message = { niveau: 'erreur', texte: 'Suppression impossible. Réessaie.' }
            rendre()
          }
        },
      },
    })

    let fermer = () => {}
    fermer = ouvrirModale({
      titre: 'Supprimer cette fiche ?',
      description: 'Cette action efface la fiche et sa photo. Elle est irréversible.',
      corps: bloc,
      actions: () => [annuler, confirmer],
    })
  }

  function rendre() {
    vider(racine)

    if (chargement) {
      monterCoquille({ racine, enfants: [el('p', { classe: 'muet', texte: 'Chargement de la fiche…' })] })
      return
    }

    if (erreur || !membre) {
      monterCoquille({
        racine,
        etroit: true,
        enfants: [
          el('div', {
            classe: 'carte etat-vide',
            enfants: [
              el('strong', { texte: erreur ?? 'Fiche introuvable' }),
              el('a', { classe: 'btn', texte: 'Retour à l’annuaire', attrs: { href: '#/admin' } }),
            ],
          }),
        ],
      })
      return
    }

    const corps = [
      message ? el('div', { classe: `alerte alerte--${message.niveau}`, texte: message.texte }) : null,
      enteteFiche(),
      ...(edition ? vueEdition() : vueLecture()),
    ]

    monterCoquille({
      racine,
      actions: actionsAdmin({ surVerrouiller: () => naviguer('/admin') }),
      enfants: corps.filter(Boolean),
    })
  }

  charger()
}
