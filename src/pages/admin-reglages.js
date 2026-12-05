import { changerMotDePasse } from '../data/adapters/compte-admin.js'
import { blobVersDataUrl, dataUrlVersBlob, formaterPoids } from '../lib/image.js'
import { activerRecuperation, marquerEnvoi } from '../lib/recuperation.js'
import { construirePaquet, validerPaquet } from '../lib/sauvegarde.js'
import {
  definirCode,
  definirRecuperation,
  genererCodeSecours,
  verifierCode,
  verrouillerSession,
} from '../lib/verrou.js'
import { naviguer } from '../router.js'
import { champ } from '../ui/champ.js'
import { panneauCodeSecours } from '../ui/code-secours.js'
import { actionsAdmin, monterCoquille } from '../ui/coquille.js'
import { el, icone, ouvrirModale, telecharger, vider } from '../ui/dom.js'

const dateDuJour = () => new Date().toISOString().slice(0, 10)

const MAX_ECHECS_CODE = 5
const ATTENTE_CODE_MS = 30_000
let echecsBlocCode = 0
let attenteBlocCodeJusqua = 0

export function monterAdminReglages({ racine, store }) {
  let statut = ''
  let message = null
  let apercu = null
  /** @type {Record<string, any>} */
  let reglages = {}
  /** @type {{code: string, recuperation: {hash: string, sel: string, envoye_le?: string}}|null} */
  let panneau = null

  async function exporterJSON() {
    statut = 'Préparation de la sauvegarde…'
    rendre()
    try {
      const paquet = await store.exporterTout()
      const membres = await Promise.all(
        (paquet.membres ?? []).map(async (membre) => ({
          ...membre,
          photo: membre.photo ? await blobVersDataUrl(membre.photo) : null,
        })),
      )
      const complet = construirePaquet({ membres, reglages: paquet.reglages }, new Date().toISOString())
      const texte = JSON.stringify(complet, null, 2)
      telecharger(texte, `J-Connect-sauvegarde-${dateDuJour()}.json`, 'application/json')
      statut = ''
      message = {
        niveau: 'succes',
        texte: `Sauvegarde téléchargée (${formaterPoids(new Blob([texte]).size)}, ${membres.length} fiche${membres.length > 1 ? 's' : ''}).`,
      }
    } catch (_) {
      statut = ''
      message = { niveau: 'erreur', texte: 'La sauvegarde a échoué.' }
    }
    rendre()
  }

  async function exporterExcel() {
    statut = 'Préparation du classeur…'
    rendre()
    try {
      const membres = await store.listerMembres()
      const { genererClasseur } = await import('../lib/excel.js')
      const tampon = await genererClasseur(membres, {
        onProgression: (fait, total) => {
          statut = `Photos ${fait}/${total}…`
          rendre()
        },
      })
      telecharger(
        new Blob([tampon], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        `Annuaire-JADCI-Bethel-${dateDuJour()}.xlsx`,
      )
      statut = ''
      message = { niveau: 'succes', texte: 'Classeur Excel téléchargé.' }
    } catch (_) {
      statut = ''
      message = { niveau: 'erreur', texte: 'L’export Excel a échoué.' }
    }
    rendre()
  }

  async function lireFichier(fichier) {
    if (!fichier) return
    try {
      const texte = await fichier.text()
      const paquet = JSON.parse(texte)
      const validation = validerPaquet(paquet)
      if (!validation.ok) {
        apercu = null
        message = { niveau: 'erreur', texte: `Fichier refusé : ${validation.erreurs.join(' ')}` }
        rendre()
        return
      }
      const photos = paquet.membres.filter((membre) => typeof membre.photo === 'string' && membre.photo.startsWith('data:')).length
      apercu = { paquet, photos, date: paquet.exporte_le }
      message = null
    } catch (_) {
      apercu = null
      message = { niveau: 'erreur', texte: 'Ce fichier n’est pas un JSON de sauvegarde valide.' }
    }
    rendre()
  }

  async function restaurer(mode) {
    if (!apercu) return
    try {
      const membres = (apercu.paquet.membres ?? []).map((membre) => {
        let photo = null
        if (typeof membre.photo === 'string') photo = dataUrlVersBlob(membre.photo)
        else if (membre.photo instanceof Blob) photo = membre.photo
        return { ...membre, photo }
      })
      const resultat = await store.importerTout({ ...apercu.paquet, membres }, { mode })
      apercu = null
      message = {
        niveau: 'succes',
        texte:
          mode === 'remplacer'
            ? `Restauration terminée : ${resultat.total} fiche${resultat.total > 1 ? 's' : ''}.`
            : `Fusion terminée : ${resultat.ajoutes} ajoutée(s), ${resultat.misAJour} mise(s) à jour, ${resultat.conflits} conflit(s).`,
      }
    } catch (_) {
      message = { niveau: 'erreur', texte: 'Restauration impossible : aucune donnée n’a été écrite.' }
    }
    rendre()
  }

  function demanderReinitialisation() {
    ouvrirModale({
      titre: 'Réinitialiser l’accès de ce navigateur ?',
      description:
        'Seuls le code d’accès, le code de secours et le brouillon de CE navigateur seront effacés. Les fiches des membres restent sur le serveur et ne sont pas touchées.',
      actions: (fermer) => [
        el('button', {
          classe: 'btn btn--secondaire',
          texte: 'Annuler',
          attrs: { type: 'button', onclick: fermer },
        }),
        el('button', {
          classe: 'btn btn--danger',
          texte: 'Tout effacer',
          attrs: {
            type: 'button',
            onclick: async () => {
              try {
                await store.effacerTout()
                verrouillerSession()
                try {
                  sessionStorage.removeItem('jconnect.dernier')
                  sessionStorage.removeItem('jconnect.acces')
                  sessionStorage.removeItem('jconnect.echecsCode')
                  sessionStorage.removeItem('jconnect.attenteCode')
                  sessionStorage.removeItem('jconnect.echecsSecret')
                  sessionStorage.removeItem('jconnect.attenteSecret')
                } catch (_) {
                  /* stockage indisponible */
                }
                fermer()
                naviguer('/admin')
              } catch (_) {
                fermer()
                message = { niveau: 'erreur', texte: 'Effacement impossible.' }
                rendre()
              }
            },
          },
        }),
      ],
    })
  }

  async function charger() {
    try {
      reglages = (await store.lireReglages()) ?? {}
    } catch (_) {
      reglages = {}
    }
    rendre()
  }

  function demanderNouveauCodeSecours() {
    ouvrirModale({
      titre: 'Générer un nouveau code de secours ?',
      description:
        'L’ancien code de secours deviendra invalide immédiatement. Le nouveau s’affichera une seule fois : note-le avant de fermer.',
      actions: (fermer) => [
        el('button', {
          classe: 'btn btn--secondaire',
          texte: 'Annuler',
          attrs: { type: 'button', onclick: fermer },
        }),
        el('button', {
          classe: 'btn',
          texte: 'Générer',
          attrs: {
            type: 'button',
            onclick: async () => {
              fermer()
              try {
                const { code, recuperation } = await activerRecuperation(store)
                reglages = { ...reglages, recuperation }
                panneau = { code, recuperation }
                message = null
              } catch (_) {
                message = { niveau: 'erreur', texte: 'Impossible de générer un code de secours.' }
              }
              rendre()
            },
          },
        }),
      ],
    })
  }

  function carteCodeSecours() {
    const recuperation = reglages?.recuperation
    const enfants = [
      el('h2', { classe: 'section-titre', texte: 'Code de secours' }),
      el('p', {
        classe: 'muet petit',
        texte:
          'Un second secret permet de définir un nouveau code d’accès si tu l’oublies, sans perdre les fiches. Il n’est jamais stocké en clair.',
      }),
    ]

    if (recuperation?.hash) {
      enfants.push(
        el('p', {
          classe: 'alerte alerte--info',
          texte: recuperation.envoye_le
            ? `Un code de secours est actif. Dernier envoi le ${new Date(recuperation.envoye_le).toLocaleString('fr-FR')}.`
            : 'Un code de secours est actif, mais aucun envoi réussi n’a été enregistré.',
        }),
      )
    } else {
      enfants.push(
        el('p', {
          classe: 'alerte alerte--attention',
          texte:
            'Aucun code de secours actif. Si tu oublies ton code d’accès, il faudra effacer les données du navigateur.',
        }),
      )
    }

    enfants.push(
      el('button', {
        classe: 'btn btn--secondaire btn--petit',
        texte: recuperation?.hash ? 'Générer un nouveau code de secours' : 'Générer un code de secours',
        attrs: { type: 'button', style: 'margin-top:0.6rem', onclick: demanderNouveauCodeSecours },
      }),
    )

    return el('section', { classe: 'carte', enfants })
  }

  function blocCode() {
    let actuel = ''
    let nouveau = ''
    let confirmation = ''
    const retour = el('p', { classe: 'muet petit', attrs: { 'aria-live': 'polite' } })

    return el('div', {
      classe: 'pile--serre',
      enfants: [
        champ({
          label: 'Code actuel', nom: 'code-actuel', type: 'password', onInput: (valeur) => { actuel = valeur },
        }),
        el('div', {
          classe: 'grille grille--2',
          enfants: [
            champ({
              label: 'Nouveau code', nom: 'code-nouveau', type: 'password', aide: '4 caractères minimum.',
              onInput: (valeur) => { nouveau = valeur },
            }),
            champ({
              label: 'Confirmer le nouveau code', nom: 'code-confirmation', type: 'password',
              onInput: (valeur) => { confirmation = valeur },
            }),
          ],
        }),
        retour,
        el('button', {
          classe: 'btn btn--secondaire btn--petit',
          attrs: {
            type: 'button',
            onclick: async () => {
              retour.textContent = ''
              if (nouveau.length < 4) {
                retour.textContent = 'Le nouveau code doit contenir au moins 4 caractères.'
                return
              }
              if (nouveau !== confirmation) {
                retour.textContent = 'Les deux nouveaux codes ne correspondent pas.'
                return
              }
              try {
                if (Date.now() < attenteBlocCodeJusqua) {
                  retour.textContent = `Trop de tentatives. Réessaie dans ${Math.ceil((attenteBlocCodeJusqua - Date.now()) / 1000)} s.`
                  return
                }
                const actuels = await store.lireReglages()
                const verrouActuel = actuels?.verrou
                const actuelOk = !verrouActuel || (await verifierCode(actuel, verrouActuel.hash, verrouActuel.sel))
                if (!actuelOk) {
                  echecsBlocCode += 1
                  if (echecsBlocCode >= MAX_ECHECS_CODE) {
                    attenteBlocCodeJusqua = Date.now() + ATTENTE_CODE_MS
                    echecsBlocCode = 0
                    retour.textContent = `Trop de tentatives. Réessaie dans ${Math.ceil(ATTENTE_CODE_MS / 1000)} s.`
                    return
                  }
                  retour.textContent = 'Le code actuel est incorrect.'
                  return
                }
                echecsBlocCode = 0
                const secours = genererCodeSecours()
                const verrou = await definirCode(nouveau)
                const recuperation = await definirRecuperation(secours)
                await store.ecrireReglages({ verrou, recuperation })
                reglages = { ...actuels, verrou, recuperation }
                panneau = { code: secours, recuperation }
                message = {
                  niveau: 'succes',
                  texte: 'Code d’accès mis à jour. Note ton nouveau code de secours.',
                }
                rendre()
              } catch (_) {
                retour.textContent = 'Impossible de mettre à jour le code sur ce navigateur.'
              }
            },
          },
          texte: 'Mettre à jour le code',
        }),
      ],
    })
  }

  /**
   * Changement du mot de passe administrateur, enregistré en base Neon.
   * Exige le mot de passe actuel : une session volée ne suffit pas.
   */
  function carteMotDePasse() {
    let actuel = ''
    let nouveau = ''
    let confirmation = ''
    const retour = el('p', { classe: 'muet petit', attrs: { 'aria-live': 'polite' } })

    return el('section', {
      classe: 'carte',
      enfants: [
        el('h2', { classe: 'section-titre', texte: 'Mot de passe administrateur' }),
        el('p', {
          classe: 'muet petit',
          texte:
            'Ce mot de passe ouvre l’espace responsable sur tous les appareils. Il est stocké sous forme d’empreinte en base, jamais en clair.',
        }),
        el('div', {
          classe: 'pile--serre',
          attrs: { style: 'margin-top:0.85rem' },
          enfants: [
            champ({
              label: 'Mot de passe actuel',
              nom: 'mdp-actuel',
              type: 'password',
              autocomplete: 'current-password',
              onInput: (valeur) => {
                actuel = valeur
              },
            }),
            champ({
              label: 'Nouveau mot de passe',
              nom: 'mdp-nouveau',
              type: 'password',
              autocomplete: 'new-password',
              aide: '8 caractères minimum.',
              onInput: (valeur) => {
                nouveau = valeur
              },
            }),
            champ({
              label: 'Confirme le nouveau mot de passe',
              nom: 'mdp-confirmation',
              type: 'password',
              autocomplete: 'new-password',
              onInput: (valeur) => {
                confirmation = valeur
              },
            }),
            retour,
            el('button', {
              classe: 'btn btn--secondaire btn--petit',
              attrs: {
                type: 'button',
                onclick: async () => {
                  retour.textContent = ''
                  if (nouveau !== confirmation) {
                    retour.textContent = 'Les deux mots de passe ne correspondent pas.'
                    return
                  }
                  const resultat = await changerMotDePasse({ actuel, nouveau, confirmation })
                  if (resultat.ok) {
                    message = { niveau: 'succes', texte: 'Mot de passe administrateur mis à jour.' }
                    rendre()
                    return
                  }
                  retour.textContent = resultat.message ?? 'Changement impossible.'
                },
              },
              texte: 'Changer le mot de passe',
            }),
          ],
        }),
      ],
    })
  }

  function rendre() {
    vider(racine)
    const corps = [
      el('div', {
        enfants: [
          el('h1', { classe: 'section-titre', attrs: { style: 'margin:0' }, texte: 'Réglages de l’annuaire' }),
          el('p', { classe: 'muet petit', texte: 'Sauvegarde, restauration et sécurité de l’espace responsable.' }),
        ],
      }),
      message ? el('div', { classe: `alerte alerte--${message.niveau}`, texte: message.texte }) : null,
      statut ? el('div', { classe: 'alerte alerte--info', texte: statut }) : null,
      el('section', {
        classe: 'carte',
        enfants: [
          el('h2', { classe: 'section-titre', texte: 'Sauvegarde' }),
          el('p', {
            classe: 'muet petit',
            texte: 'Le fichier JSON contient toutes les fiches et les photos. Il ne contient jamais le code d’accès.',
          }),
          el('div', {
            classe: 'ligne',
            attrs: { style: 'margin-top:0.85rem' },
            enfants: [
              el('button', {
                classe: 'btn',
                attrs: { type: 'button', onclick: exporterJSON, disabled: statut ? true : null },
                enfants: [icone('telecharger', 16), 'Télécharger la sauvegarde JSON'],
              }),
              el('button', {
                classe: 'btn btn--secondaire',
                attrs: { type: 'button', onclick: exporterExcel, disabled: statut ? true : null },
                enfants: [icone('excel', 16), 'Exporter en Excel'],
              }),
            ],
          }),
        ],
      }),
      el('section', {
        classe: 'carte',
        enfants: [
          el('h2', { classe: 'section-titre', texte: 'Restaurer une sauvegarde' }),
          el('p', {
            classe: 'muet petit',
            texte: 'Choisis un fichier JSON exporté depuis J-Connect. Rien n’est écrit avant ta confirmation.',
          }),
          el('input', {
            attrs: {
              type: 'file',
              accept: 'application/json,.json',
              'aria-label': 'Fichier de sauvegarde',
              onchange: (evenement) => {
                lireFichier(evenement.target.files?.[0])
                evenement.target.value = ''
              },
            },
          }),
          apercu
            ? el('div', {
                classe: 'pile--serre',
                attrs: { style: 'margin-top:0.85rem' },
                enfants: [
                  el('div', {
                    classe: 'alerte alerte--info',
                    texte: `Fichier lisible : ${apercu.paquet.membres.length} fiche${apercu.paquet.membres.length > 1 ? 's' : ''}, ${apercu.photos} photo${apercu.photos > 1 ? 's' : ''}${apercu.date ? `, exporté le ${new Date(apercu.date).toLocaleString('fr-FR')}` : ''}.`,
                  }),
                  el('div', {
                    classe: 'ligne',
                    enfants: [
                      el('button', {
                        classe: 'btn',
                        texte: 'Remplacer toutes les fiches',
                        attrs: { type: 'button', onclick: () => restaurer('remplacer') },
                      }),
                      el('button', {
                        classe: 'btn btn--secondaire',
                        texte: 'Fusionner avec l’existant',
                        attrs: { type: 'button', onclick: () => restaurer('fusionner') },
                      }),
                      el('button', {
                        classe: 'lien-discret',
                        texte: 'Annuler',
                        attrs: {
                          type: 'button',
                          onclick: () => {
                            apercu = null
                            rendre()
                          },
                        },
                      }),
                    ],
                  }),
                ],
              })
            : null,
        ],
      }),
      el('section', {
        classe: 'carte',
        enfants: [el('h2', { classe: 'section-titre', texte: 'Code d’accès' }), blocCode()],
      }),
      carteMotDePasse(),
      panneau
        ? panneauCodeSecours({
            code: panneau.code,
            dejaEnvoye: Boolean(panneau.recuperation?.envoye_le),
            onEnvoye: async (resultat) => {
              if (!resultat.ok || !panneau) return
              try {
                const maj = await marquerEnvoi(store, panneau.recuperation)
                panneau = { ...panneau, recuperation: maj }
                reglages = { ...reglages, recuperation: maj }
              } catch (_) {
                /* la date d'envoi reste indicative */
              }
            },
            onTermine: () => {
              panneau = null
              message = { niveau: 'succes', texte: 'Nouveau code de secours actif.' }
              rendre()
            },
          })
        : carteCodeSecours(),
      el('section', {
        classe: 'carte',
        enfants: [
          el('h2', { classe: 'section-titre', texte: 'Zone sensible' }),
          el('p', {
            classe: 'muet petit',
            texte:
              'Efface le code d’accès, le code de secours et le brouillon de ce navigateur. Les fiches enregistrées sur le serveur ne sont pas touchées.',
          }),
          el('button', {
            classe: 'btn btn--danger btn--petit',
            texte: 'Réinitialiser l’accès de ce navigateur',
            attrs: { type: 'button', style: 'margin-top:0.6rem', onclick: demanderReinitialisation },
          }),
        ],
      }),
    ]

    monterCoquille({
      racine,
      actions: actionsAdmin({ surVerrouiller: () => naviguer('/admin') }),
      enfants: corps.filter(Boolean),
    })
  }

  charger()
}


