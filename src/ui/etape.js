import { el } from './dom.js'

const TITRES = ['Identité', 'Vie chrétienne', 'Études et compétences', 'Participation']

function barreProgression({ numero, total = 4, titres = TITRES }) {
  const pourcentage = Math.round((numero / total) * 100)
  return el('div', {
    classe: 'progression',
    enfants: [
      el('div', {
        classe: 'progression__texte',
        enfants: [
          el('span', { texte: `Étape ${numero} sur ${total}` }),
          el('span', { texte: titres[numero - 1] ?? '' }),
        ],
      }),
      el('div', {
        classe: 'progression__piste',
        attrs: {
          role: 'progressbar',
          'aria-valuemin': '0',
          'aria-valuemax': String(total),
          'aria-valuenow': String(numero),
          'aria-label': `Étape ${numero} sur ${total}`,
        },
        enfants: [el('div', { classe: 'progression__barre', attrs: { style: `width:${pourcentage}%` } })],
      }),
    ],
  })
}

export function coquilleEtape({ numero, total, titre, intro, contenu, actions }) {
  return el('section', {
    classe: 'carte apparait',
    attrs: { 'aria-labelledby': 'titre-etape' },
    enfants: [
      barreProgression({ numero, total }),
      el('div', {
        classe: 'carte__titre',
        enfants: [
          el('div', {
            enfants: [
              el('h2', { texte: titre, attrs: { id: 'titre-etape' } }),
              intro ? el('p', { texte: intro }) : null,
            ],
          }),
        ],
      }),
      contenu,
      actions,
    ],
  })
}
