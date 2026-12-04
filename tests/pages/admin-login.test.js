import { beforeEach, describe, expect, it, vi } from 'vitest'
import { verifierSecours } from '../../src/lib/recuperation.js'
import { definirCode, definirRecuperation, genererCodeSecours } from '../../src/lib/verrou.js'
import { monterAdminLogin } from '../../src/pages/admin-login.js'

vi.mock('../../src/lib/email.js', () => ({
  emailConfigure: () => false,
  envoyerCodeSecours: async () => ({ ok: false, raison: 'non-configure' }),
}))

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

const attendre = async (condition, timeout = 5000) => {
  const debut = Date.now()
  while (!condition()) {
    if (Date.now() - debut > timeout) throw new Error('Condition non atteinte dans le délai.')
    await new Promise((r) => setTimeout(r, 10))
  }
}

const remplir = (racine, nom, valeur) => {
  const input = /** @type {HTMLInputElement} */ (racine.querySelector(`[name="${nom}"]`))
  input.value = valeur
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

const bouton = (racine, selecteur) => /** @type {HTMLButtonElement} */ (racine.querySelector(selecteur))
const lien = (racine, selecteur) => /** @type {HTMLAnchorElement} */ (racine.querySelector(selecteur))

const valider = (racine) =>
  /** @type {HTMLFormElement} */ (racine.querySelector('form')).dispatchEvent(
    new Event('submit', { bubbles: true, cancelable: true }),
  )

describe('connexion responsable', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it('crée un code, montre le code de secours, puis ouvre la session', async () => {
    const racine = document.createElement('div')
    const store = fauxStore()
    const onSucces = vi.fn()
    monterAdminLogin({ racine, store, onSucces })
    await attendre(() => racine.querySelector('[name="code"]'))

    remplir(racine, 'code', '1234')
    remplir(racine, 'confirmation', '1234')
    valider(racine)

    await attendre(() => store.etat.reglages.recuperation?.hash)
    await attendre(() => /code de secours/i.test(racine.textContent))
    expect(store.etat.reglages.verrou.hash).toBeTruthy()
    expect(onSucces).not.toHaveBeenCalled()

    const caseACocher = /** @type {HTMLInputElement} */ (racine.querySelector('input[type="checkbox"]'))
    caseACocher.checked = true
    caseACocher.dispatchEvent(new Event('change', { bubbles: true }))
    bouton(racine, 'button[data-action="terminer"]').click()
    expect(onSucces).toHaveBeenCalled()
  })

  it('refuse un code de secours erroné sans toucher à l’empreinte', async () => {
    const racine = document.createElement('div')
    const store = fauxStore()
    monterAdminLogin({ racine, store, onSucces: vi.fn() })
    await attendre(() => racine.querySelector('[name="code"]'))
    remplir(racine, 'code', '1234')
    remplir(racine, 'confirmation', '1234')
    valider(racine)
    await attendre(() => store.etat.reglages.recuperation?.hash)

    const avant = { ...store.etat.reglages.recuperation }
    const racine2 = document.createElement('div')
    monterAdminLogin({ racine: racine2, store, onSucces: vi.fn() })
    await attendre(() => racine2.querySelector('a[data-action="oubli"]'))
    lien(racine2, 'a[data-action="oubli"]').click()
    await attendre(() => racine2.querySelector('[name="secours"]'))

    remplir(racine2, 'secours', 'AAAA-BBBB-CCCC')
    valider(racine2)
    await attendre(() => /incorrect/i.test(racine2.textContent))
    expect(store.etat.reglages.recuperation).toEqual(avant)
  })

  it('impose une attente après cinq codes de secours erronés', async () => {
    const racine = document.createElement('div')
    const store = fauxStore()
    store.etat.reglages = {
      verrou: await definirCode('1234'),
      recuperation: await definirRecuperation(genererCodeSecours()),
    }
    monterAdminLogin({ racine, store, onSucces: vi.fn() })
    await attendre(() => racine.querySelector('a[data-action="oubli"]'))
    lien(racine, 'a[data-action="oubli"]').click()
    await attendre(() => racine.querySelector('[name="secours"]'))

    for (let essai = 0; essai < 5; essai += 1) {
      remplir(racine, 'secours', 'AAAA-BBBB-CCCC')
      valider(racine)
      await attendre(() => /incorrect|Trop de tentatives/i.test(racine.textContent))
      if (essai < 4) {
        await attendre(() => racine.querySelector('[name="secours"]'))
      }
    }
    expect(racine.textContent).toMatch(/Trop de tentatives/i)
    expect(bouton(racine, 'button[type="submit"]').disabled).toBe(true)
  }, 30000)

  it('récupère l’accès avec le code de secours et invalide l’ancien', async () => {
    const racine = document.createElement('div')
    const store = fauxStore()
    const secours = genererCodeSecours()
    store.etat.reglages = {
      verrou: await definirCode('1234'),
      recuperation: await definirRecuperation(secours),
    }

    monterAdminLogin({ racine, store, onSucces: vi.fn() })
    await attendre(() => racine.querySelector('a[data-action="oubli"]'))
    lien(racine, 'a[data-action="oubli"]').click()
    await attendre(() => racine.querySelector('[name="secours"]'))
    remplir(racine, 'secours', secours)
    valider(racine)

    await attendre(() => racine.querySelector('[name="nouveau"]'))
    remplir(racine, 'nouveau', '5678')
    remplir(racine, 'nouveau-confirmation', '5678')
    valider(racine)

    await attendre(() => racine.querySelector('button[data-action="terminer"]'))
    expect(await verifierSecours(store, secours)).toBe(false)
    expect(await verifierSecours(store, 'AAAA-BBBB-CCCC')).toBe(false)
  }, 30000)
})
