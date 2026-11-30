import { describe, it, expect } from 'vitest'
import {
  DEPARTEMENTS,
  SEXES,
  STATUTS_SPIRITUELS,
  ACTIVITES,
  MOIS,
  CONSENTEMENT_TEXTE,
  CONSENTEMENT_VERSION,
  libelle,
} from '../../src/data/referentiels.js'

const LISTES = [DEPARTEMENTS, SEXES, STATUTS_SPIRITUELS, ACTIVITES]

describe('listes de référence', () => {
  it('chaque liste a des valeurs uniques et un libellé', () => {
    for (const liste of LISTES) {
      const valeurs = liste.map((o) => o.valeur)
      expect(new Set(valeurs).size).toBe(valeurs.length)
      expect(liste.every((o) => o.libelle.length > 0)).toBe(true)
    }
  })

  it('libelle retrouve le texte et retombe sur la valeur brute', () => {
    expect(libelle(SEXES, 'F')).toBe('Féminin')
    expect(libelle(SEXES, 'inconnu')).toBe('inconnu')
  })

  it('le consentement cite les mineurs et porte une version', () => {
    expect(CONSENTEMENT_TEXTE).toMatch(/mineurs/i)
    expect(CONSENTEMENT_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('les mois sont en français', () => {
    expect(MOIS).toHaveLength(12)
    expect(MOIS[2]).toBe('mars')
  })
})
