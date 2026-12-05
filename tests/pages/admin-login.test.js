import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { secretAdminConfigure } from '../../src/lib/admin-secret.js'
import { verifierSecours } from '../../src/lib/recuperation.js'
import { definirCode, definirRecuperation, genererCodeSecours } from '../../src/lib/verrou.js'
import { monterAdminLogin } from '../../src/pages/admin-login.js'

vi.mock('../../src/lib/email.js', () => ({
  emailConfigure: () => false,
  envoyerCodeSecours: async () => ({ ok: false, raison: 'non-configure' }),
}))

// La connexion ouvre aussi une session serveur : on la simule.
vi.mock('../../src/data/adapters/api-client.js', () => ({
  fermerSession: async () => undefined,
  sessionServeur: async () => true,
}))

// Même chose pour le client de compte administrateur.
vi.mock('../../src/data/adapters/compte-admin.js', () => ({
  connecter: async () => ({ ok: true }),
  demanderCodeReinitialisation: async () => ({ ok: true, code: '123456' }),
  reinitialiserMotDePasse: async () => ({ ok: true }),
}))

// PBKDF2 à 150 000 itérations est lent sous jsdom : les tests de parcours
// n'ont pas besoin de la vraie dérivation (couverte par tests/lib/verrou.test.js).
vi.mock('../../src/lib/admin-secret.js', () => ({
  secretAdminConfigure: vi.fn(() => true),
  verifierSecretAdmin: async (saisie) => saisie === 'Secret-Admin-Test-2026!',
  indiceDuSel: () => 'test',
}))

const SECRET = 'Secret-Admin-Test-2026!'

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
  /** @type {{hash: string, sel: string}} */
  let empreinte

  beforeEach(async () => {
    sessionStorage.clear()
    empreinte = await definirCode(SECRET)
    vi.stubEnv('VITE_ADMIN_HASH', empreinte.hash)
    vi.stubEnv('VITE_ADMIN_SEL', empreinte.sel)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('exige le secret partagé sur un appareil sans verrou local — pas d’auto-création', async () => {
    const racine = document.createElement('div')
    const store = fauxStore()
    const onSucces = vi.fn()
    monterAdminLogin({ racine, store, onSucces })
    await attendre(() => racine.querySelector('[name="secret"]'))
    expect(racine.querySelector('[name="confirmation"]')).toBeNull()

    remplir(racine, 'secret', 'mauvais-secret')
    valider(racine)
    await attendre(() => /incorrect/i.test(racine.textContent))
    expect(onSucces).not.toHaveBeenCalled()
    expect(store.etat.reglages.verrou).toBeUndefined()

    remplir(racine, 'secret', SECRET)
    valider(racine)
    await attendre(() => onSucces.mock.calls.length > 0, 10000)
    expect(sessionStorage.getItem('jconnect.acces')).toBeTruthy()
  }, 30000)

  it('échoue fermé si aucun secret admin n’est configuré', async () => {
    vi.mocked(secretAdminConfigure).mockReturnValue(false)
    const racine = document.createElement('div')
    monterAdminLogin({ racine, store: fauxStore(), onSucces: vi.fn() })
    await attendre(() => /non configur/i.test(racine.textContent))
    expect(racine.querySelector('[name="secret"]')).toBeNull()
    expect(racine.querySelector('form')).toBeNull()
    vi.mocked(secretAdminConfigure).mockReturnValue(true)
  })

  it('refuse un code de secours erroné sans toucher à l’empreinte', async () => {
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

    const avant = { ...store.etat.reglages.recuperation }
    remplir(racine, 'secours', 'AAAA-BBBB-CCCC')
    valider(racine)
    await attendre(() => /incorrect/i.test(racine.textContent))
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
      if (essai < 4) await attendre(() => racine.querySelector('[name="secours"]'))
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




