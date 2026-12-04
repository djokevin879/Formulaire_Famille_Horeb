import { compresserImage, formaterPoids } from '../lib/image.js'
import { el, icone } from './dom.js'

const MESSAGE_ILLISIBLE =
  'Cette photo n’a pas pu être lue. Essaie une autre image ou reprends la photo.'

/** Sélecteur de photo avec aperçu et compression automatique. */
export function champPhoto({ valeur, erreur, onPhoto, onErreur }) {
  const identifiant = 'champ-photo'
  const zone = el('div', { classe: 'photo-zone' })

  if (valeur) {
    const url = URL.createObjectURL(valeur)
    const image = el('img', {
      classe: 'photo-zone__apercu',
      attrs: { src: url, alt: 'Aperçu de ta photo' },
    })
    image.addEventListener('load', () => URL.revokeObjectURL(url))
    zone.append(image)
  } else {
    zone.append(el('div', { classe: 'photo-zone__vide', enfants: [icone('photo', 28)] }))
  }

  const corps = el('div', { classe: 'photo-zone__corps' })
  const input = el('input', {
    classe: 'sr-only',
    attrs: { id: identifiant, type: 'file', accept: 'image/*', capture: 'user' },
  })

  input.addEventListener('change', async () => {
    const fichier = input.files?.[0]
    if (!fichier) return
    try {
      const compressee = await compresserImage(fichier)
      onPhoto?.(compressee)
    } catch (_) {
      onErreur?.(MESSAGE_ILLISIBLE)
    } finally {
      input.value = ''
    }
  })

  corps.append(
    el('label', {
      classe: 'btn btn--secondaire btn--petit',
      attrs: { for: identifiant },
      enfants: [icone('photo', 16), valeur ? 'Changer la photo' : 'Ajouter ma photo'],
    }),
    el('p', {
      texte: valeur
        ? `${formaterPoids(valeur.size)} — optimisée automatiquement`
        : 'Photo récente, visage bien visible. Elle est compressée avant l’envoi.',
    }),
    input,
  )

  if (valeur) {
    corps.append(
      el('button', {
        classe: 'lien-discret',
        texte: 'Retirer la photo',
        attrs: { type: 'button', onclick: () => onPhoto?.(null) },
      }),
    )
  }

  zone.append(corps)

  const enfants = [
    el('span', { classe: 'champ__label', enfants: ['Photo', el('span', { classe: 'champ__requis', texte: '*' })] }),
    zone,
  ]
  if (erreur) enfants.push(el('p', { classe: 'champ__erreur', texte: erreur }))

  return el('div', { classe: `champ${erreur ? ' champ--erreur' : ''}`, enfants })
}
