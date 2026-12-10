import { compresserImage, estImage, formaterPoids } from '../lib/image.js'
import { el, icone } from './dom.js'

const MESSAGE_ILLISIBLE =
  'Cette image n’a pas pu être lue. Essaie une autre photo (JPEG, PNG ou WebP) ou reprends-la avec l’appareil.'

/**
 * @typedef {object} OptionsChampPhoto
 * @property {Blob|null} [valeur]
 * @property {string} [erreur]
 * @property {(blob: Blob|null) => void} [onPhoto]
 * @property {(message: string) => void} [onErreur]
 */

/**
 * Sélecteur de photo avec aperçu et compression automatique.
 *
 * Deux entrées distinctes, pour ne jamais priver l'utilisateur d'une option :
 *   - « Prendre une photo » → `capture="environment"` : ouvre l'appareil photo.
 *   - « Choisir dans l'appareil » → sélecteur de galerie / fichiers, sans
 *     `capture`, sinon Android et iOS forcent la caméra.
 *
 * Les deux passent par `compresserImage()` : même redimensionnement, même
 * réencodage JPEG, même contrôle de la taille réelle en octets.
 *
 * @param {OptionsChampPhoto} [options]
 * @returns {HTMLElement}
 */
export function champPhoto({ valeur = null, erreur, onPhoto, onErreur } = {}) {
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
  const statut = el('p', { classe: 'muet petit', attrs: { 'aria-live': 'polite' } })

  /** Traitement commun aux deux sources : capturée ou importée. */
  async function traiter(fichier, champ) {
    if (!fichier) return
    statut.textContent = 'Préparation de la photo…'
    try {
      if (!estImage(fichier)) throw new Error('IMAGE_ILLISIBLE')
      const compressee = await compresserImage(fichier)
      onPhoto?.(compressee)
    } catch (_) {
      statut.textContent = ''
      onErreur?.(MESSAGE_ILLISIBLE)
    } finally {
      champ.value = ''
    }
  }

  const idCamera = 'champ-photo-camera'
  const idGalerie = 'champ-photo-galerie'
  const sansCapture = 'image/jpeg,image/png,image/webp,image/heic,image/heif'

  const champCamera = el('input', {
    classe: 'sr-only',
    attrs: { id: idCamera, type: 'file', accept: 'image/*', capture: 'environment' },
  })
  const champGalerie = el('input', {
    classe: 'sr-only',
    attrs: { id: idGalerie, type: 'file', accept: sansCapture },
  })

  champCamera.addEventListener('change', () => traiter(champCamera.files?.[0], champCamera))
  champGalerie.addEventListener('change', () => traiter(champGalerie.files?.[0], champGalerie))

  corps.append(
    el('div', {
      classe: 'ligne',
      enfants: [
        el('label', {
          classe: 'btn btn--secondaire btn--petit',
          attrs: { for: idCamera },
          enfants: [icone('photo', 16), valeur ? 'Reprendre une photo' : 'Prendre une photo'],
        }),
        el('label', {
          classe: 'btn btn--secondaire btn--petit',
          attrs: { for: idGalerie },
          enfants: [icone('telecharger', 16), valeur ? 'Changer d’image' : 'Choisir dans l’appareil'],
        }),
      ],
    }),
    el('p', {
      classe: 'muet petit',
      attrs: { style: 'margin-top:0.45rem' },
      texte: valeur
        ? `${formaterPoids(valeur.size)} — optimisée automatiquement`
        : 'Appareil photo ou galerie. L’image est compressée avant l’envoi.',
    }),
    statut,
    champCamera,
    champGalerie,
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
    el('span', {
      classe: 'champ__label',
      enfants: ['Photo', el('span', { classe: 'champ__requis', texte: '*' })],
    }),
    zone,
  ]
  if (erreur) enfants.push(el('p', { classe: 'champ__erreur', texte: erreur }))

  return el('div', { classe: `champ${erreur ? ' champ--erreur' : ''}`, enfants })
}
