import {
  DEPARTEMENTS,
  libelle,
  PRESENCES,
  SEXES,
  SITUATIONS_PRO,
} from '../data/referentiels.js'
import { masquerTelephone } from '../format.js'
import { filtrer, trier } from '../lib/recherche.js'
import { cheminSegment, naviguer } from '../router.js'
import { champ } from '../ui/champ.js'
import { actionsAdmin, monterCoquille } from '../ui/coquille.js'
import { el, icone, telecharger, vider } from '../ui/dom.js'

const etat = {
  recherche: '',
  tri: 'numero',
  departement: '',
  presence: '',
  sexe: '',
  situationPro: '',
}

const ETIQUETTES_PRESENCE = {
  resident: 'Réside',
  absent: 'Absent',
  demenage: 'Déménagé',
}

const etiquettePresence = (m) =>
  Object.hasOwn(ETIQUETTES_PRESENCE, typeof m.presence_bouake === 'string' ? m.presence_bouake : '') ? ETIQUETTES_PRESENCE[m.presence_bouake] : null

function initiales(membre) {
  return `${membre.prenoms?.[0] ?? ''}${membre.nom?.[0] ?? ''}`.toUpperCase() || '?'
}

function vignette(membre, classe = 'avatar') {
  if (!membre.photo) {
    return el('div', {
      classe,
      attrs: { style: 'display:grid;place-items:center;font-size:0.72rem;font-weight:700;color:var(--color-vert)' },
      texte: initiales(membre),
    })
  }
  const url = URL.createObjectURL(membre.photo)
  const image = el('img', { classe, attrs: { src: url, alt: '' } })
  image.addEventListener('load', () => URL.revokeObjectURL(url))
  return image
}

function compter(liste, predicat) {
  return liste.filter(predicat).length
}

export function monterAdminListe({ racine, store }) {
  let membres = []
  let chargement = true
  let erreur = null
  let statutExport = ''
  let minuteur = null

  const zoneStats = el('div', { classe: 'grille grille--stats' })
  const zoneResultats = el('div')
  const zoneCompteur = el('p', { classe: 'muet petit', attrs: { 'aria-live': 'polite' } })

  function criteres() {
    return {
      recherche: etat.recherche,
      departement: etat.departement || null,
      presence: etat.presence || null,
      sexe: etat.sexe || null,
      situationPro: etat.situationPro || null,
    }
  }

  function rendreStats() {
    vider(zoneStats)
    const cartes = [
      { valeur: membres.length, libelle: 'Inscrits' },
      { valeur: compter(membres, (m) => m.presence_bouake === 'resident'), libelle: 'Résidents' },
      { valeur: compter(membres, (m) => m.presence_bouake === 'absent'), libelle: 'Absents' },
      { valeur: compter(membres, (m) => m.presence_bouake === 'demenage'), libelle: 'Déménagés' },
      { valeur: compter(membres, (m) => m.sexe === 'F'), libelle: 'Femmes' },
    ]
    for (const carte of cartes) {
      zoneStats.append(
        el('div', {
          classe: 'stat',
          enfants: [
            el('span', { classe: 'stat__valeur nombre', texte: String(carte.valeur) }),
            el('span', { classe: 'stat__libelle', texte: carte.libelle }),
          ],
        }),
      )
    }
  }

  function ligneTableau(membre) {
    const presence = etiquettePresence(membre) ?? '—'
    const classeBadge =
      membre.presence_bouake === 'resident'
        ? 'badge badge--vert'
        : membre.presence_bouake === 'absent'
          ? 'badge badge--orange'
          : 'badge badge--bleu'

    return el('tr', {
      attrs: {
        tabindex: '0',
        onclick: () => naviguer(`/admin/fiche/${cheminSegment(membre.id)}`),
        onkeydown: (evenement) => {
          if (evenement.key === 'Enter') naviguer(`/admin/fiche/${cheminSegment(membre.id)}`)
        },
      },
      enfants: [
        el('td', {
          enfants: [
            el('div', {
              classe: 'ligne',
              attrs: { style: 'gap:0.5rem;flex-wrap:nowrap' },
              enfants: [
                vignette(membre),
                el('div', {
                  enfants: [
                    el('div', { attrs: { style: 'font-weight:600' }, texte: `${membre.prenoms ?? ''} ${membre.nom ?? ''}`.trim() }),
                    el('div', { classe: 'muet petit', texte: membre.code ?? '' }),
                  ],
                }),
              ],
            }),
          ],
        }),
        el('td', { texte: membre.quartier ?? '—' }),
        el('td', {
          texte: (membre.departements ?? []).map((v) => libelle(DEPARTEMENTS, v)).join(', ') || '—',
        }),
        el('td', { enfants: [el('span', { classe: classeBadge, texte: presence })] }),
        el('td', { classe: 'nombre', texte: masquerTelephone(membre.whatsapp) || '—' }),
        el('td', {
          enfants: [
            el('button', {
              classe: 'btn btn--secondaire btn--petit',
              texte: 'Voir',
              attrs: {
                type: 'button',
                onclick: (evenement) => {
                  evenement.stopPropagation()
                  naviguer(`/admin/fiche/${cheminSegment(membre.id)}`)
                },
              },
            }),
          ],
        }),
      ],
    })
  }

  function carteMembre(membre) {
    return el('button', {
      classe: 'carte-membre',
      attrs: { type: 'button', onclick: () => naviguer(`/admin/fiche/${cheminSegment(membre.id)}`) },
      enfants: [
        vignette(membre, 'carte-membre__photo'),
        el('div', {
          enfants: [
            el('div', { classe: 'carte-membre__nom', texte: `${membre.prenoms ?? ''} ${membre.nom ?? ''}`.trim() }),
            el('div', {
              classe: 'carte-membre__meta',
              texte: [membre.code, membre.quartier, etiquettePresence(membre)].filter(Boolean).join(' · '),
            }),
          ],
        }),
      ],
    })
  }

  function rendreResultats() {
    vider(zoneResultats)
    const filtres = filtrer(membres, criteres())
    const liste = trier(filtres, etat.tri)

    zoneCompteur.textContent =
      liste.length === membres.length
        ? `${membres.length} fiche${membres.length > 1 ? 's' : ''}`
        : `${liste.length} résultat${liste.length > 1 ? 's' : ''} sur ${membres.length}`

    if (membres.length === 0) {
      zoneResultats.append(
        el('div', {
          classe: 'etat-vide',
          enfants: [
            el('strong', { texte: 'Aucune fiche pour le moment' }),
            el('p', { texte: 'Les inscriptions envoyées depuis le formulaire apparaîtront ici.' }),
            el('a', { classe: 'btn', texte: 'Ouvrir le formulaire', attrs: { href: '#/' } }),
          ],
        }),
      )
      return
    }

    if (liste.length === 0) {
      zoneResultats.append(
        el('div', {
          classe: 'etat-vide',
          enfants: [
            el('strong', { texte: 'Aucun résultat' }),
            el('p', { texte: 'Essaie un autre mot ou retire les filtres.' }),
            el('button', {
              classe: 'btn btn--secondaire btn--petit',
              texte: 'Réinitialiser les filtres',
              attrs: {
                type: 'button',
                onclick: () => {
                  etat.recherche = ''
                  etat.departement = ''
                  etat.presence = ''
                  etat.sexe = ''
                  etat.situationPro = ''
                  rendre()
                },
              },
            }),
          ],
        }),
      )
      return
    }

    const tableau = el('table', {
      classe: 'tableau',
      enfants: [
        el('thead', {
          enfants: [
            el('tr', {
              enfants: ['Membre', 'Quartier', 'Département(s)', 'Présence', 'WhatsApp', ''].map((titre) =>
                el('th', { texte: titre }),
              ),
            }),
          ],
        }),
        el('tbody', { enfants: liste.map(ligneTableau) }),
      ],
    })

    zoneResultats.append(
      el('div', { classe: 'tableau-enveloppe', enfants: [tableau] }),
      el('div', { classe: 'liste-cartes', enfants: liste.map(carteMembre) }),
    )
  }

  async function charger() {
    chargement = true
    rendre()
    try {
      membres = await store.listerMembres()
      erreur = null
    } catch (_) {
      erreur = 'Impossible de lire les fiches depuis le serveur. Vérifie ta connexion et reconnecte-toi.'
    }
    chargement = false
    rendre()
  }

  function rendre() {
    vider(racine)

    const boutonExcel = el('button', {
      classe: 'btn btn--secondaire btn--petit',
      attrs: { type: 'button', onclick: exporterExcel },
      enfants: [icone('excel', 15), statutExport || 'Exporter en Excel'],
    })

    const recherche = champ({
      label: 'Rechercher',
      nom: 'recherche-admin',
      valeur: etat.recherche,
      placeholder: 'Nom, code, quartier, numéro…',
      onInput: (valeur) => {
        etat.recherche = valeur
        clearTimeout(minuteur)
        minuteur = setTimeout(rendreResultats, 120)
      },
    })
    recherche.classList.add('champ--recherche')

    const filtre = (nom, label, options, cle) =>
      champ({
        label,
        nom,
        type: 'select',
        valeur: etat[cle],
        options,
        onChange: (valeur) => {
          etat[cle] = valeur
          rendreResultats()
        },
      })

    const barre = el('div', {
      classe: 'barre-outils',
      enfants: [
        recherche,
        filtre('departement', 'Département', DEPARTEMENTS, 'departement'),
        filtre('presence', 'Présence', PRESENCES, 'presence'),
        filtre('sexe', 'Sexe', SEXES, 'sexe'),
        filtre('situationPro', 'Situation pro', SITUATIONS_PRO, 'situationPro'),
      ],
    })

    const enfants = [
      el('div', {
        classe: 'entre',
        attrs: { style: 'margin-bottom:1rem' },
        enfants: [
          el('div', {
            enfants: [
              el('h1', { classe: 'section-titre', attrs: { style: 'margin:0' }, texte: 'Annuaire des membres' }),
              el('p', { classe: 'muet petit', texte: 'Clique sur une fiche pour la consulter ou la modifier.' }),
            ],
          }),
          el('div', {
            classe: 'ligne',
            enfants: [
              el('button', {
                classe: 'btn btn--petit',
                attrs: { type: 'button', onclick: () => naviguer('/') },
                enfants: [icone('plus', 15), 'Nouvelle fiche'],
              }),
              boutonExcel,
            ],
          }),
        ],
      }),
      zoneStats,
      erreur ? el('div', { classe: 'alerte alerte--erreur', texte: erreur }) : null,
      el('div', { classe: 'carte', enfants: [barre, zoneCompteur, zoneResultats] }),
      chargement ? el('p', { classe: 'muet petit', texte: 'Chargement des fiches…' }) : null,
      el('div', {
        classe: 'ligne',
        attrs: { style: 'margin-top:1rem' },
        enfants: [
          el('button', {
            classe: 'btn btn--fantome btn--petit',
            attrs: {
              type: 'button',
              onclick: () => {
                etat.tri = etat.tri === 'numero' ? 'alpha' : 'numero'
                rendre()
              },
            },
            texte: etat.tri === 'numero' ? 'Tri : numéro (cliquer pour A→Z)' : 'Tri : alphabétique (cliquer pour n°)',
          }),
        ],
      }),
    ]

    const principal = monterCoquille({
      racine,
      actions: actionsAdmin({ surVerrouiller: () => naviguer('/admin') }),
      enfants: enfants.filter(Boolean),
    })
    void principal

    async function exporterExcel() {
      if (statutExport) return
      statutExport = 'Préparation…'
      boutonExcel.replaceChildren(icone('excel', 15), document.createTextNode(' Préparation…'))
      boutonExcel.disabled = true
      try {
        const { genererClasseur } = await import('../lib/excel.js')
        const tampon = await genererClasseur(membres, {
          onProgression: (fait, total) => {
            statutExport = `Photos ${fait}/${total}`
            boutonExcel.replaceChildren(icone('excel', 15), document.createTextNode(` Photos ${fait}/${total}`))
          },
        })
        const date = new Date().toISOString().slice(0, 10)
        telecharger(
          new Blob([tampon], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
          `Annuaire-JADCI-Bethel-${date}.xlsx`,
        )
        statutExport = ''
        boutonExcel.replaceChildren(icone('excel', 15), document.createTextNode('Exporter en Excel'))
      } catch (_) {
        statutExport = ''
        boutonExcel.replaceChildren(icone('excel', 15), document.createTextNode('Réessayer l’export'))
        boutonExcel.disabled = false
        return
      }
      boutonExcel.disabled = false
    }

    rendreStats()
    rendreResultats()
    void principal
    return { recherche, boutonExcel }
  }

  charger()
}



