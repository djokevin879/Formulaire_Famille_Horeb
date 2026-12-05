import { champ } from '../ui/champ.js'
import { el } from '../ui/dom.js'

/**
 * Écran « Mot de passe oublié », en deux temps :
 *   1. demander le code (il part par email via EmailJS) ;
 *   2. saisir le code reçu, le nouveau mot de passe et sa confirmation.
 *
 * Sécurité : le code n'est JAMAIS affiché à l'écran. Il n'existe que dans
 * l'email envoyé au responsable.
 *
 * @param {object} o
 * @param {{niveau: 'info'|'succes'|'erreur', texte: string}|null} o.retour
 * @param {boolean} o.codeDemande
 * @param {string} o.codeOtp
 * @param {string} o.nouveau
 * @param {string} o.confirmation
 * @param {() => void} o.demander
 * @param {(valeur: string) => void} o.surCode
 * @param {(valeur: string) => void} o.surNouveau
 * @param {(valeur: string) => void} o.surConfirmation
 * @param {Node[]} o.liens
 * @returns {HTMLElement}
 */
export function ecranRappel({
  retour,
  codeDemande,
  codeOtp,
  nouveau,
  confirmation,
  demander,
  surCode,
  surNouveau,
  surConfirmation,
  liens,
}) {
  const corps = el('div', { classe: 'pile--serre' })

  if (retour) corps.append(el('div', { classe: `alerte alerte--${retour.niveau}`, texte: retour.texte }))

  if (!codeDemande) {
    corps.append(
      el('p', {
        classe: 'muet petit',
        texte: 'Un code à 6 chiffres sera envoyé sur l’adresse email du responsable.',
      }),
      el('button', {
        classe: 'btn btn--large',
        attrs: { type: 'button', style: 'margin-top:0.5rem', onclick: demander },
        texte: 'Recevoir le code par email',
      }),
    )
  } else {
    corps.append(
      champ({
        label: 'Code reçu par email',
        nom: 'code-otp',
        inputmode: 'numeric',
        valeur: codeOtp,
        requis: true,
        autocomplete: 'one-time-code',
        placeholder: '123456',
        aide: 'Six chiffres, valables 15 minutes.',
        onInput: surCode,
      }),
      champ({
        label: 'Nouveau mot de passe',
        nom: 'nouveau-mdp',
        type: 'password',
        valeur: nouveau,
        requis: true,
        autocomplete: 'new-password',
        aide: '8 caractères minimum.',
        onInput: surNouveau,
      }),
      champ({
        label: 'Confirme le nouveau mot de passe',
        nom: 'nouveau-mdp-confirmation',
        type: 'password',
        valeur: confirmation,
        requis: true,
        autocomplete: 'new-password',
        onInput: surConfirmation,
      }),
      el('button', {
        classe: 'btn btn--large',
        attrs: { type: 'submit', style: 'margin-top:1rem' },
        texte: 'Définir le mot de passe et entrer',
      }),
    )
  }

  corps.append(
    el('div', {
      classe: 'alerte alerte--attention',
      attrs: { style: 'margin-top:1rem' },
      texte: 'Le code expire après 15 minutes, ne sert qu’une fois, et accepte 5 essais maximum.',
    }),
    ...liens,
  )

  return el('div', { classe: 'pile--serre', enfants: [corps] })
}
