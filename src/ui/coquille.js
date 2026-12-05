import { fermerSession } from '../data/adapters/api-client.js'
import { verrouillerSession } from '../lib/verrou.js'
import { naviguer } from '../router.js'
import { el, icone } from './dom.js'

function entete({ actions = [] } = {}) {
  return el('header', {
    classe: 'app-entete',
    enfants: [
      el('div', {
        classe: 'app-entete__inner',
        enfants: [
          el('a', {
            classe: 'app-marque',
            attrs: { href: '#/' },
            enfants: [
              el('img', { attrs: { src: '/logo.png', alt: '', width: '36', height: '36' } }),
              el('span', {
                enfants: [
                  el('strong', { texte: 'J-Connect' }),
                  el('span', { texte: 'JADCI Béthel · Famille Horeb' }),
                ],
              }),
            ],
          }),
          el('div', { classe: 'app-entete__actions', enfants: actions }),
        ],
      }),
    ],
  })
}

function pied() {
  return el('footer', {
    classe: 'pied',
    enfants: [
      el('p', {
        enfants: [
          'J-Connect — recensement de la jeunesse de la Famille Horeb. ',
          el('a', { texte: 'Espace responsable', attrs: { href: '#/admin' } }),
        ],
      }),
    ],
  })
}

export function monterCoquille({ racine, actions = [], enfants = [], etroit = false }) {
  const principal = el('main', {
    classe: `conteneur${etroit ? ' conteneur--etroit' : ''}`,
    enfants,
  })
  racine.append(entete({ actions }), principal, pied())
  return principal
}

/**
 * @param {{surVerrouiller?: () => void}} [options]
 * @returns {HTMLElement[]}
 */
export function actionsAdmin({ surVerrouiller } = {}) {
  return [
    el('a', {
      classe: 'btn btn--fantome btn--petit',
      attrs: { href: '#/admin' },
      enfants: [icone('retour', 15), 'Annuaire'],
    }),
    el('a', {
      classe: 'btn btn--fantome btn--petit',
      attrs: { href: '#/admin/reglages' },
      texte: 'Réglages',
    }),
    el('button', {
      classe: 'btn btn--secondaire btn--petit',
      attrs: {
        type: 'button',
        onclick: async () => {
          // Ferme AUSSI la session serveur : le cookie HttpOnly ne peut pas
          // être supprimé depuis le JavaScript de la page.
          await fermerSession().catch(() => {})
          verrouillerSession()
          surVerrouiller?.()
          naviguer('/admin')
        },
      },
      enfants: [icone('cadenas', 15), 'Verrouiller'],
    }),
  ]
}
