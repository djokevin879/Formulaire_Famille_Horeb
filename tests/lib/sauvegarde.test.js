import { describe, expect, it } from 'vitest'
import { construirePaquet, fusionner, validerPaquet } from '../../src/lib/sauvegarde.js'

const membre = (over = {}) => ({
  numero: 1,
  code: 'JADCI-001',
  nom: 'Kouassi',
  maj_le: '2026-01-01T10:00:00.000Z',
  ...over,
})

describe('construirePaquet', () => {
  it('versionne le paquet et retire le verrou', () => {
    const paquet = construirePaquet(
      { membres: [membre()], reglages: { departements: ['chorale'], verrou: { hash: 'x', sel: 'y' } } },
      '2026-11-30T00:00:00.000Z',
    )
    expect(paquet.version).toBe(1)
    expect(paquet.exporte_le).toBe('2026-11-30T00:00:00.000Z')
    expect(paquet.reglages.verrou).toBeUndefined()
    expect(paquet.reglages.departements).toEqual(['chorale'])
    expect(JSON.stringify(paquet)).not.toMatch(/hash|sel/)
  })

  it('ne fuit jamais un hash ni un sel placés à la racine des réglages', () => {
    const paquet = construirePaquet({ membres: [], reglages: { hash: 'SECRET', sel: 'SECRET' } })
    expect(JSON.stringify(paquet)).not.toMatch(/SECRET/)
  })

  it('ne laisse jamais fuiter l’empreinte du code de secours', () => {
    const paquet = construirePaquet({
      membres: [],
      reglages: {
        theme: 'vert',
        recuperation: { hash: 'h', sel: 's' },
        verrou: { hash: 'h', sel: 's' },
      },
    })
    expect(paquet.reglages).toEqual({ theme: 'vert' })
  })

  it('accepte un appel sans argument', () => {
    expect(() => construirePaquet()).not.toThrow()
    expect(construirePaquet().membres).toEqual([])
  })
})

describe('validerPaquet', () => {
  it('refuse une autre version ou une forme invalide', () => {
    expect(validerPaquet({ version: 2, membres: [] }).ok).toBe(false)
    expect(validerPaquet({ version: 1, membres: 'nope' }).ok).toBe(false)
    expect(validerPaquet({ version: 1, membres: [{}] }).ok).toBe(false)
    expect(validerPaquet({ version: 1, membres: [membre()] }).ok).toBe(true)
  })

  it('refuse un fichier illisible', () => {
    expect(validerPaquet(null).ok).toBe(false)
    expect(validerPaquet('texte').ok).toBe(false)
  })
})

describe('fusionner', () => {
  it('garde la version la plus récente sur un code en conflit', () => {
    const resultat = fusionner(
      [membre({ nom: 'Ancien', maj_le: '2026-01-01T00:00:00.000Z' })],
      [membre({ nom: 'Récent', maj_le: '2026-02-01T00:00:00.000Z' })],
    )
    expect(resultat.membres[0].nom).toBe('Récent')
    expect(resultat.conflits).toBe(1)
    expect(resultat.misAJour).toBe(1)
  })

  it('garde le local en cas d’égalité', () => {
    const resultat = fusionner([membre({ nom: 'Local' })], [membre({ nom: 'Importé', maj_le: '2026-01-01T10:00:00.000Z' })])
    expect(resultat.membres[0].nom).toBe('Local')
    expect(resultat.misAJour).toBe(0)
  })

  it('ajoute les fiches inconnues à la suite', () => {
    const resultat = fusionner([membre()], [membre({ numero: 2, code: 'JADCI-002', nom: 'Yao' })])
    expect(resultat.membres).toHaveLength(2)
    expect(resultat.ajoutes).toBe(1)
  })

  it('ne casse pas sur une fiche sans numero ni code', () => {
    expect(() => fusionner([{ nom: 'Sans code' }], [{ nom: 'Autre' }])).not.toThrow()
  })
})
