import { describe, expect, it, vi } from 'vitest'
import { monterAdminReglages } from '../../src/pages/admin-reglages.js'

vi.mock('../../src/lib/email.js', () => ({
  emailConfigure: () => false,
  envoyerCodeSecours: async () => ({ ok: false, raison: 'non-configure' }),
}))

const fauxStore = () => {
  const etat = { reglages: {}, membres: [] }
  return {
    etat,
    async lireReglages() {
      return etat.reglages
    },
    async ecrireReglages(patch) {
      etat.reglages = { ...etat.reglages, ...patch }
      return etat.reglages
    },
    async listerMembres() {
      return etat.membres
    },
    async exporterTout() {
      return { membres: [], reglages: etat.reglages }
    },
    async importerTout() {
      return { total: 0, ajoutes: 0, misAJour: 0, conflits: 0 }
    },
    async effacerTout() {
      etat.reglages = {}
      etat.membres = []
    },
  }
}

const attendre = async (condition, timeout = 5000) => {
  const debut = Date.now()
  while (!condition()) {
    if (Date.now() - debut > timeout) throw new Error('Condition non atteinte dans le délai.')
    await new Promise((r) => setTimeout(r, 10))
  }
}

describe('réglages', () => {
  it('propose de générer un code de secours et l’enregistre', async () => {
    const racine = document.createElement('div')
    const store = fauxStore()
    monterAdminReglages({ racine, store })

    await attendre(() => {
      const bouton = /** @type {HTMLButtonElement|undefined} */ (
        [...racine.querySelectorAll('button')].find((b) => /code de secours/i.test(b.textContent))
      )
      return Boolean(bouton)
    })

    const bouton = /** @type {HTMLButtonElement} */ (
      [...racine.querySelectorAll('button')].find((b) => /code de secours/i.test(b.textContent))
    )
    bouton.click()
    await attendre(() => document.querySelector('.modale'))
    const confirmer = /** @type {HTMLButtonElement} */ (
      [...document.querySelectorAll('.modale button')].find((b) => /générer/i.test(b.textContent))
    )
    confirmer.click()

    await attendre(() => store.etat.reglages.recuperation?.hash)
    await attendre(() => racine.querySelector('.code-secours__valeur'))
    expect(store.etat.reglages.recuperation.sel).toBeTruthy()
    expect(racine.textContent).toMatch(/code de secours/i)
  })
})
