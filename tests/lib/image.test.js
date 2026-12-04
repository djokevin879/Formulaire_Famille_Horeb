import { describe, expect, it } from 'vitest'
import { calculerDimensions, formaterPoids } from '../../src/lib/image.js'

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
