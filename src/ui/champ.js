import { el } from './dom.js'

/**
 * @typedef {object} OptionsChamp
 * @property {string} label
 * @property {string} nom
 * @property {string} [type] text, tel, number, password, date, select, textarea.
 * @property {string|number|null} [valeur]
 * @property {boolean} [requis]
 * @property {string} [aide]
 * @property {string} [erreur]
 * @property {string} [placeholder]
 * @property {(string|{valeur: string, libelle: string})[]} [options]
 * @property {number} [rows]
 * @property {(valeur: string) => void} [onInput]
 * @property {(valeur: string) => void} [onChange]
 * @property {string} [autocomplete]
 * @property {string} [inputmode]
 * @property {string|number} [min]
 * @property {string|number} [max]
 * @property {string[]} [suggestions]
 * @property {string} [id]
 */

/**
 * Champ étiqueté avec aide et message d'erreur.
 * @param {OptionsChamp} options
 * @returns {HTMLElement & Record<string, any>}
 */
export function champ({
  label,
  nom,
  type = 'text',
  valeur = '',
  requis = false,
  aide,
  erreur,
  placeholder,
  options,
  rows,
  onInput,
  onChange,
  autocomplete,
  inputmode,
  min,
  max,
  suggestions,
  id,
}) {
  const idChamp = id ?? `champ-${nom}`
  const idErreur = `${idChamp}-erreur`
  const idAide = `${idChamp}-aide`

  let controle
  if (type === 'select') {
    controle = el('select', {
      attrs: {
        id: idChamp,
        name: nom,
        'aria-invalid': erreur ? 'true' : null,
        'aria-describedby': erreur ? idErreur : aide ? idAide : null,
      },
    })
    controle.append(el('option', { texte: '— Choisir —', attrs: { value: '' } }))
    for (const option of options ?? []) {
      const valeurOption = typeof option === 'string' ? option : option.valeur
      const libelleOption = typeof option === 'string' ? option : option.libelle
      controle.append(el('option', { texte: libelleOption, attrs: { value: valeurOption } }))
    }
    controle.value = valeur ?? ''
    controle.addEventListener('change', () => onChange?.(controle.value))
  } else if (type === 'textarea') {
    controle = el('textarea', {
      attrs: {
        id: idChamp,
        name: nom,
        rows: rows ?? 4,
        placeholder,
        autocomplete,
        'aria-invalid': erreur ? 'true' : null,
        'aria-describedby': erreur ? idErreur : aide ? idAide : null,
      },
    })
    controle.value = valeur ?? ''
    controle.addEventListener('input', () => onInput?.(controle.value))
  } else {
    controle = el('input', {
      attrs: {
        id: idChamp,
        name: nom,
        type,
        placeholder,
        autocomplete,
        inputmode,
        min,
        max,
        value: valeur ?? '',
        'aria-invalid': erreur ? 'true' : null,
        'aria-describedby': erreur ? idErreur : aide ? idAide : null,
        list: suggestions ? `${idChamp}-liste` : null,
      },
    })
    controle.value = valeur ?? ''
    controle.addEventListener('input', () => onInput?.(controle.value))
    controle.addEventListener('change', () => onChange?.(controle.value))
  }

  const enfants = [
    el('label', {
      classe: 'champ__label',
      attrs: { for: idChamp },
      enfants: [label, requis ? el('span', { classe: 'champ__requis', texte: '*', attrs: { 'aria-hidden': 'true' } }) : null],
    }),
    controle,
  ]

  if (aide) enfants.push(el('p', { classe: 'champ__aide', texte: aide, attrs: { id: idAide } }))
  if (erreur) enfants.push(el('p', { classe: 'champ__erreur', texte: erreur, attrs: { id: idErreur } }))

  const enveloppe = el('div', {
    classe: `champ${erreur ? ' champ--erreur' : ''}`,
    enfants,
  })

  if (suggestions?.length) {
    const liste = el('datalist', { attrs: { id: `${idChamp}-liste` } })
    for (const suggestion of suggestions) liste.append(el('option', { attrs: { value: suggestion } }))
    enveloppe.append(liste)
  }

  enveloppe.controle = controle
  return enveloppe
}
