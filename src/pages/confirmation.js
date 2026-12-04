import { naviguer } from '../router.js'
import { monterCoquille } from '../ui/coquille.js'
import { copierTexte, el, vider } from '../ui/dom.js'

/**
 * Affiche la confirmation d'inscription.
 * @param {{racine: HTMLElement, membre?: Record<string, any>|null}} options
 */
export function monterConfirmation({ racine, membre }) {
  let fiche = membre
  if (!fiche) {
    try {
      fiche = JSON.parse(sessionStorage.getItem('jconnect.dernier') ?? 'null')
    } catch (_) {
      fiche = null
    }
  }

  vider(racine)

  if (!fiche?.code) {
    monterCoquille({
      racine,
      etroit: true,
      enfants: [
        el('div', {
          classe: 'carte etat-vide',
          enfants: [
            el('strong', { texte: 'Aucune inscription récente' }),
            el('p', { texte: 'Remplis le formulaire pour obtenir ton numéro de membre.' }),
            el('a', { classe: 'btn', texte: 'Aller au formulaire', attrs: { href: '#/' } }),
          ],
        }),
      ],
    })
    return
  }

  const retour = el('p', { classe: 'muet petit', attrs: { 'aria-live': 'polite' } })

  const copier = el('button', {
    classe: 'btn',
    attrs: {
      type: 'button',
      onclick: async () => {
        const ok = await copierTexte(fiche.code)
        retour.textContent = ok ? 'Numéro copié dans le presse-papiers.' : 'Copie impossible : sélectionne le numéro à la main.'
      },
    },
    enfants: ['Copier mon numéro'],
  })

  monterCoquille({
    racine,
    etroit: true,
    enfants: [
      el('section', {
        classe: 'carte confirmation apparait',
        enfants: [
          el('img', { attrs: { src: '/logo.png', alt: '', width: '72', height: '72' } }),
          el('h1', { texte: 'Inscription enregistrée' }),
          el('p', {
            classe: 'muet',
            texte: `Merci ${fiche.prenoms ?? ''} ${fiche.nom ?? ''}. Ton numéro de membre est :`.replace(/\s+/g, ' ').trim(),
          }),
          el('div', { classe: 'confirmation__code', texte: fiche.code, attrs: { tabindex: '0' } }),
          el('p', {
            classe: 'muet petit',
            texte: 'Note-le ou fais une capture d’écran : il te sera demandé auprès des responsables.',
          }),
          el('div', {
            classe: 'ligne',
            attrs: { style: 'justify-content:center;margin-top:0.5rem' },
            enfants: [
              copier,
              el('button', {
                classe: 'btn btn--secondaire',
                texte: 'Terminer',
                attrs: { type: 'button', onclick: () => naviguer('/') },
              }),
            ],
          }),
          retour,
        ],
      }),
    ],
  })
}
