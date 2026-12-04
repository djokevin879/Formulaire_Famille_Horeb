import { describe, expect, it } from 'vitest'
import {
  codeSecoursValide,
  definirRecuperation,
  genererCodeSecours,
  normaliserCodeSecours,
  verifierRecuperation,
} from '../../src/lib/verrou.js'

describe('code de secours', () => {
  it('génère 12 symboles non ambigus en trois groupes', () => {
    const code = genererCodeSecours()
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/)
    expect(code).not.toMatch(/[IO01]/)
  })

  it('génère des codes différents', () => {
    const codes = new Set(Array.from({ length: 50 }, () => genererCodeSecours()))
    expect(codes.size).toBe(50)
  })

  it('normalise espaces, tirets et minuscules', () => {
    expect(normaliserCodeSecours(' 7k2m-9qx4 p3td ')).toBe('7K2M9QX4P3TD')
    expect(codeSecoursValide('7k2m 9qx4 p3td')).toBe(true)
    expect(codeSecoursValide('7K2M-9QX4')).toBe(false)
    expect(codeSecoursValide('7K2M-9QX4-P3T1')).toBe(false)
  })

  it('vérifie un code contre son empreinte', async () => {
    const rec = await definirRecuperation('7K2M-9QX4-P3TD')
    expect(await verifierRecuperation('7k2m 9qx4 p3td', rec)).toBe(true)
    expect(await verifierRecuperation('AAAA-BBBB-CCCC', rec)).toBe(false)
    expect(await verifierRecuperation('7K2M-9QX4-P3TD', null)).toBe(false)
  })
})
