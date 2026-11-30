import { describe, it, expect } from 'vitest'
import {
  formaterCode,
  normaliserTelephone,
  formaterTelephone,
  masquerTelephone,
  formaterAnniversaire,
} from '../src/format.js'

describe('code membre', () => {
  it('formate sur 3 chiffres et au-delà', () => {
    expect(formaterCode(1)).toBe('JADCI-001')
    expect(formaterCode(42)).toBe('JADCI-042')
    expect(formaterCode(1042)).toBe('JADCI-1042')
  })
})

describe('téléphone', () => {
  it('accepte toutes les façons d’écrire le même numéro', () => {
    const attendu = '+2250707070707'
    const saisies = [
      '0707070707',
      '07 07 07 07 07',
      '+225 07 07 07 07 07',
      '00225 07.07.07.07.07',
      '07-07-07-07-07',
    ]
    for (const saisie of saisies) {
      expect(normaliserTelephone(saisie), saisie).toBe(attendu)
    }
  })

  it('refuse ce qui n’est pas un numéro ivoirien plausible', () => {
    for (const saisie of ['', '   ', 'abc', '12345', '0707', '+33 6 12 34 56 78']) {
      expect(normaliserTelephone(saisie), saisie).toBe('')
    }
  })

  it('affiche et masque le numéro', () => {
    expect(formaterTelephone('+2250707070707')).toBe('+225 07 07 07 07 07')
    expect(masquerTelephone('+2250707070707')).toBe('+225 07 •• •• •• 07')
    expect(formaterTelephone('')).toBe('')
    expect(masquerTelephone('')).toBe('')
  })
})

describe('anniversaire', () => {
  it('écrit la date en toutes lettres, sans zéro inutile', () => {
    expect(formaterAnniversaire(14, 3)).toBe('14 mars')
    expect(formaterAnniversaire(5, 11)).toBe('5 novembre')
    expect(formaterAnniversaire(1, 1)).toBe('1 janvier')
  })
})
