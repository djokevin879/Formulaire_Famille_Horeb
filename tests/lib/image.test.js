import { describe, expect, it, vi } from 'vitest'
import { calculerDimensions, compresserImage, estImage, formaterPoids } from '../../src/lib/image.js'

describe('calculerDimensions', () => {
  it('réduit le grand côté sans déformer', () => {
    expect(calculerDimensions(3000, 4000, 900)).toEqual({ largeur: 675, hauteur: 900 })
    expect(calculerDimensions(4000, 3000, 900)).toEqual({ largeur: 900, hauteur: 675 })
  })

  it('n’agrandit jamais une petite image', () => {
    expect(calculerDimensions(300, 200, 900)).toEqual({ largeur: 300, hauteur: 200 })
  })

  it('arrondit sans perdre de pixel', () => {
    expect(calculerDimensions(1000, 1, 900)).toEqual({ largeur: 900, hauteur: 1 })
  })
})

describe('formaterPoids', () => {
  it('affiche des unités lisibles', () => {
    expect(formaterPoids(0)).toBe('0 Ko')
    expect(formaterPoids(214 * 1024)).toBe('214 Ko')
    expect(formaterPoids(1.5 * 1024 * 1024)).toBe('1,5 Mo')
  })
})

describe('estImage — source capturée ou importée', () => {
  it('accepte les types MIME image (photo prise ou fichier de la galerie)', () => {
    expect(estImage(new Blob(['x'], { type: 'image/jpeg' }))).toBe(true)
    expect(estImage(new Blob(['x'], { type: 'image/png' }))).toBe(true)
    expect(estImage(new Blob(['x'], { type: 'image/webp' }))).toBe(true)
    expect(estImage(new Blob(['x'], { type: 'image/heic' }))).toBe(true)
  })

  it('accepte un fichier sans type MIME mais avec une extension d’image', () => {
    const fichier = new File(['x'], 'IMG_2026.HEIC', { type: '' })
    expect(estImage(fichier)).toBe(true)
  })

  it('refuse un fichier qui n’est pas une image', () => {
    expect(estImage(new Blob(['x'], { type: 'application/pdf' }))).toBe(false)
    expect(estImage(new File(['x'], 'notes.txt', { type: 'text/plain' }))).toBe(false)
    expect(estImage(null)).toBe(false)
    expect(estImage(undefined)).toBe(false)
  })
})

describe('compresserImage — même préparation pour les deux sources', () => {
  /** Simule une photo de 9 Mpx, avec un canvas factice. */
  const installerCanvasFactice = () => {
    const toBlob = vi.fn((rappel) => rappel(new Blob([new Uint8Array(120_000)], { type: 'image/jpeg' })))
    const vrai = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag, options) => {
      if (tag !== 'canvas') return vrai(tag, options)
      return /** @type {any} */ ({
        width: 0,
        height: 0,
        getContext: () => ({ fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() }),
        toBlob,
      })
    })
    vi.stubGlobal('createImageBitmap', async () => ({ width: 3000, height: 4000, close: vi.fn() }))
  }

  it('redimensionne une grande photo prise et renvoie un JPEG compact', async () => {
    installerCanvasFactice()
    const photo = new File([new Uint8Array(4_000_000)], 'photo-appareil.jpg', { type: 'image/jpeg' })
    const resultat = await compresserImage(photo)
    expect(resultat.type).toBe('image/jpeg')
    expect(resultat.size).toBeLessThanOrEqual(300_000)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('applique exactement le même traitement à une image importée de la galerie', async () => {
    installerCanvasFactice()
    const image = new File([new Uint8Array(3_000_000)], 'IMG_0001.png', { type: 'image/png' })
    const resultat = await compresserImage(image)
    expect(resultat.type).toBe('image/jpeg')
    expect(resultat.size).toBeLessThanOrEqual(300_000)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('refuse un fichier qui n’est pas une image, sans tenter de le décoder', async () => {
    const pdf = new File([new Uint8Array(10)], 'document.pdf', { type: 'application/pdf' })
    await expect(compresserImage(pdf)).rejects.toThrow('IMAGE_ILLISIBLE')
  })})
