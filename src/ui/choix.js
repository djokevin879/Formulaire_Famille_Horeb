import { el } from './dom.js'

/**
 * @typedef {object} OptionsGroupeChoix
 * @property {string} label
 * @property {string} nom
 * @property {{valeur: string, libelle: string, aide?: string}[]} [options]
 * @property {boolean} [multiple]
 * @property {string|string[]} [valeur]
 * @property {string} [erreur]
 * @property {string|null} [exclusive]
 * @property {boolean} [deuxColonnes]
 * @property {boolean} [requis]
 * @property {(valeur: string|string[]) => void} [onChange]
 */

/**
 * Groupe de radios ou de cases à cocher.
 * `valeur` : chaîne pour un choix unique, tableau pour un choix multiple.
 * `exclusive` : valeur qui exclut toutes les autres (ex. « aucun »).
 * @param {OptionsGroupeChoix} options
 * @returns {HTMLElement}
 */
export function groupeChoix({
  label,
  nom,
  options = [],
  multiple = false,
  valeur,
  erreur,
  exclusive = null,
  deuxColonnes = false,
  requis = true,
  onChange,
}) {
  const idErreur = `groupe-${nom}-erreur`
  const estCoche = (v) => (multiple ? (Array.isArray(valeur) ? valeur.includes(v) : false) : valeur === v)

  const conteneur = el('div', {
    classe: `groupe__options${deuxColonnes ? ' groupe__options--deux' : ''}`,
  })

  const entrees = []

  for (const option of options) {
    const idOption = `choix-${nom}-${option.valeur}`
    const entree = el('input', {
      attrs: {
        id: idOption,
        type: multiple ? 'checkbox' : 'radio',
        name: nom,
        value: option.valeur,
        checked: estCoche(option.valeur),
      },
    })
    entree.checked = estCoche(option.valeur)
    entrees.push(entree)

    const bloc = el('label', {
      classe: `option${estCoche(option.valeur) ? ' option--coche' : ''}`,
      attrs: { for: idOption },
      enfants: [
        entree,
        el('span', {
          classe: 'option__texte',
          enfants: [
            el('span', { texte: option.libelle }),
            option.aide ? el('small', { texte: option.aide }) : null,
          ],
        }),
      ],
    })

    entree.addEventListener('change', () => {
      if (!multiple) {
        onChange?.(option.valeur)
        return
      }

      // « Aucun » est exclusif des autres choix, et inversement.
      if (exclusive) {
        if (option.valeur === exclusive && entree.checked) {
          for (const autre of entrees) if (autre !== entree) autre.checked = false
        } else if (entree.checked) {
          const entreeExclusive = entrees.find((autre) => autre.value === exclusive)
          if (entreeExclusive) entreeExclusive.checked = false
        }
      }

      for (const autre of entrees) {
        autre.closest('.option')?.classList.toggle('option--coche', autre.checked)
      }

      onChange?.(entrees.filter((autre) => autre.checked).map((autre) => autre.value))
    })

    conteneur.append(bloc)
  }

  const fieldset = el('fieldset', {
    classe: 'groupe',
    attrs: { 'aria-invalid': erreur ? 'true' : null, 'aria-describedby': erreur ? idErreur : null },
    enfants: [
      el('legend', { classe: 'groupe__legende', enfants: [label, requis ? el('span', { classe: 'champ__requis', texte: '*', attrs: { 'aria-hidden': 'true' } }) : null] }),
      conteneur,
      erreur ? el('p', { classe: 'champ__erreur', texte: erreur, attrs: { id: idErreur } }) : null,
    ],
  })

  return fieldset
}
