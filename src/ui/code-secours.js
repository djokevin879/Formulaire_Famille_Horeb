import * as email from '../lib/email.js'
import { copierTexte, el, telecharger } from './dom.js'

/**
 * @typedef {object} OptionsCodeSecours
 * @property {string} code
 * @property {boolean} [dejaEnvoye]
 * @property {(resultat: {ok: boolean}) => void} [onEnvoye]
 * @property {() => void} [onTermine]
 */

/** Codes déjà tentés, pour ne pas renvoyer à chaque reconstruction du panneau. */
const tentatives = new Set()

/**
 * Panneau bloquant d'affichage du code de secours.
 * Le bouton de sortie reste désactivé tant que la case « J'ai noté » n'est pas cochée.
 * @param {OptionsCodeSecours} options
 * @returns {HTMLElement}
 */
export function panneauCodeSecours({ code, dejaEnvoye = false, onEnvoye, onTermine }) {
  const statut = el('p', {
    classe: 'muet petit code-secours__statut',
    attrs: { 'aria-live': 'polite' },
    texte: dejaEnvoye ? 'Code déjà envoyé par email.' : 'Envoi en cours…',
  })

  const boutonTerminer = el('button', {
    classe: 'btn btn--large',
    attrs: { type: 'button', 'data-action': 'terminer', disabled: true },
    texte: 'Entrer dans l’annuaire',
  })

  const caseACocher = el('input', { attrs: { type: 'checkbox' } })
  caseACocher.addEventListener('change', () => {
    boutonTerminer.disabled = !caseACocher.checked
  })
  boutonTerminer.addEventListener('click', () => {
    if (caseACocher.checked) onTermine?.()
  })

  if (!dejaEnvoye && !tentatives.has(code)) {
    tentatives.add(code)
    email
      .envoyerCodeSecours(code)
      .then((resultat) => {
        if (resultat.ok) {
          statut.textContent = 'Code envoyé par email.'
          onEnvoye?.(resultat)
          return
        }
        statut.textContent =
          resultat.raison === 'non-configure'
            ? 'Envoi non configuré : note le code ci-dessous.'
            : resultat.raison === 'destinataire'
              ? 'Envoi impossible : le destinataire n’est pas réglé dans EmailJS. Note le code ci-dessous.'
              : 'Envoi impossible : note le code ci-dessous.'
        onEnvoye?.(resultat)
      })
      .catch(() => {
        statut.textContent = 'Envoi impossible : note le code ci-dessous.'
        onEnvoye?.({ ok: false })
      })
  }

  const panneau = el('section', {
    classe: 'carte code-secours apparait',
    enfants: [
      el('h2', { classe: 'section-titre', texte: 'Ton code de secours' }),
      el('p', {
        classe: 'muet petit',
        texte:
          'Ce code ne sera plus jamais affiché. Note-le hors de l’appareil : il permet de définir un nouveau code d’accès sans perdre les fiches.',
      }),
      el('p', { classe: 'code-secours__valeur', enfants: [el('code', { texte: code })] }),
      el('div', {
        classe: 'ligne code-secours__actions',
        enfants: [
          el('button', {
            classe: 'btn btn--secondaire btn--petit',
            attrs: {
              type: 'button',
              onclick: async () => {
                const ok = await copierTexte(code)
                statut.textContent = ok ? 'Code copié.' : 'Copie impossible : note le code ci-dessous.'
              },
            },
            texte: 'Copier',
          }),
          el('button', {
            classe: 'btn btn--secondaire btn--petit',
            attrs: {
              type: 'button',
              onclick: () => {
                const texte = [
                  'J-Connect — JADCI Béthel',
                  '',
                  'Code de secours de l’espace responsable :',
                  code,
                  '',
                  'Il permet de définir un nouveau code d’accès sans perdre les fiches.',
                  'Ne le partage pas.',
                ].join('\n')
                telecharger(texte, 'J-Connect-code-secours.txt', 'text/plain;charset=utf-8')
              },
            },
            texte: 'Télécharger en .txt',
          }),
        ],
      }),
      statut,
      el('label', {
        classe: 'champ code-secours__confirmation',
        enfants: [caseACocher, el('span', { texte: 'J’ai noté mon code de secours.' })],
      }),
      boutonTerminer,
    ],
  })

  return panneau
}
