import { describe, expect, it, vi } from 'vitest'
import { champPhoto } from '../../src/ui/photo.js'

/**
 * Régression : `capture="user"` sur un seul champ forçait l'appareil photo sur
 * mobile et rendait la galerie inaccessible. Les deux entrées doivent exister,
 * et seule celle de la caméra doit porter `capture`.
 */
describe('champ photo — caméra et galerie', () => {
  it('expose deux entrées : appareil photo et sélecteur d’image', () => {
    const zone = champPhoto({ valeur: null })
    const inputs = [...zone.querySelectorAll('input[type="file"]')]
    expect(inputs).toHaveLength(2)

    const camera = inputs.find((i) => i.getAttribute('capture'))
    const galerie = inputs.find((i) => !i.getAttribute('capture'))
    expect(camera).toBeTruthy()
    expect(galerie).toBeTruthy()

    // La caméra ouvre l'arrière de l'appareil ; la galerie n'impose pas de capture.
    expect(camera.getAttribute('capture')).toBe('environment')
    expect(galerie.hasAttribute('capture')).toBe(false)
  })

  it('propose des libellés explicites pour les deux sources', () => {
    const zone = champPhoto({ valeur: null })
    expect(zone.textContent).toMatch(/Prendre une photo/)
    expect(zone.textContent).toMatch(/Choisir dans l’appareil/)
  })

  it('accepte les images dans les deux sélecteurs', () => {
    const zone = champPhoto({ valeur: null })
    const inputs = [...zone.querySelectorAll('input[type="file"]')]
    for (const input of inputs) {
      const accept = input.getAttribute('accept') ?? ''
      expect(accept).toContain('image/')
    }
  })

  it('affiche l’aperçu et le poids quand une photo est déjà choisie', () => {
    const photo = new Blob([new Uint8Array(2048)], { type: 'image/jpeg' })
    const zone = champPhoto({ valeur: photo })
    expect(zone.querySelector('img')).toBeTruthy()
    expect(zone.textContent).toMatch(/2 Ko/)
  })

  it('permet de retirer la photo', () => {
    const onPhoto = vi.fn()
    const photo = new Blob([new Uint8Array(10)], { type: 'image/jpeg' })
    const zone = champPhoto({ valeur: photo, onPhoto })
    const retirer = [...zone.querySelectorAll('button')].find((b) => /Retirer/.test(b.textContent ?? ''))
    expect(retirer).toBeTruthy()
    retirer?.click()
    expect(onPhoto).toHaveBeenCalledWith(null)
  })
})
