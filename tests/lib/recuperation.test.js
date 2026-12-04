import { describe, expect, it } from 'vitest'
import { activerRecuperation, marquerEnvoi, verifierSecours } from '../../src/lib/recuperation.js'

const fauxStore = () => {
  const etat = { reglages: {} }
  return {
    etat,
    async lireReglages() {
      return etat.reglages
    },
    async ecrireReglages(patch) {
      etat.reglages = { ...etat.reglages, ...patch }
      return etat.reglages
    },
  }
}

describe('récupération', () => {
  it('active un code, l’enregistre haché et invalide l’ancien', async () => {
    const store = fauxStore()
    expect(await verifierSecours(store, 'AAAA-BBBB-CCCC')).toBe(false)

    const premier = await activerRecuperation(store)
    expect(store.etat.reglages.recuperation.hash).toBeTruthy()
    expect(store.etat.reglages.recuperation.hash).not.toContain(premier.code.replace(/-/g, ''))
    expect(await verifierSecours(store, premier.code)).toBe(true)

    const second = await activerRecuperation(store)
    expect(await verifierSecours(store, premier.code)).toBe(false)
    expect(await verifierSecours(store, second.code)).toBe(true)
  })

  it('mémorise la date d’envoi sans perdre l’empreinte', async () => {
    const store = fauxStore()
    const { recuperation } = await activerRecuperation(store)
    const date = new Date('2026-12-02T10:00:00Z')
    const maj = await marquerEnvoi(store, recuperation, date)
    expect(maj.hash).toBe(recuperation.hash)
    expect(maj.sel).toBe(recuperation.sel)
    expect(maj.envoye_le).toBe(date.toISOString())
  })
})
