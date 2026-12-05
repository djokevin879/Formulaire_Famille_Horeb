import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { secretAdminConfigure } from '../../src/lib/admin-secret.js'
import { verifierSecours } from '../../src/lib/recuperation.js'
import { definirCode, definirRecuperation, genererCodeSecours } from '../../src/lib/verrou.js'
import { monterAdminLogin } from '../../src/pages/admin-login.js'

vi.mock('../../src/lib/email.js', () => ({
  emailConfigure: () => false,
  envoyerCodeSecours: async () => ({ ok: false, raison: 'non-configure' }),
  envoyerCodeReinitialisation: async () => ({ ok: true }),
}))

// La connexion s'appuie uniquement sur la session serveur : on la simule.
vi.mock('../../src/data/adapters/api-client.js', () => ({
  fermerSession: async () => undefined,
  sessionServeur: async () => true,
}))

/**
 * Le serveur fait foi. `motDePasseValide` est mutable pour reproduire une
 * réinitialisation en base (le mot de passe change sans changer le build).
 */
const etat = { motDePasseValide: 'MotDePasse-Initial-2026!', appels: 0 }

vi.mock('../../src/data/adapters/compte-admin.js', () => ({
  connecter: async (mdp) => {
    etat.appels += 1
    if (mdp === etat.motDePasseValide) return { ok: true }
    return { ok: false, refus: true, message: 'Mot de passe incorrect.' }
  },
  demanderCodeReinitialisation: async () => ({ ok: true, code: '123456' }),
  reinitialiserMotDePasse: async ({ motDePasse }) => {
    etat.motDePasseValide = motDePasse
    return { ok: true }
  },
}))

vi.mock('../../src/lib/admin-secret.js', () => ({
  secretAdminConfigure: vi.fn(() => true),
}))

const SECRET = 'MotDePasse-Initial-2026!'

const fauxStore = () => {
  const etatStore = { reglages: {} }
  return {
    etat: etatStore,
    async lireReglages() {
      return etatStore.reglages
    },
    async ecrireReglages(patch) {
      etatStore.reglages = { ...etatStore.reglages, ...patch }
      return etatStore.reglages
    },
  }
}

const attendre = async (condition, timeout = 8000) => {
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

const valider = (racine) =>
  /** @type {HTMLFormElement} */ (racine.querySelector('form')).dispatchEvent(
    new Event('submit', { bubbles: true, cancelable: true }),
  )

const bouton = (racine, selecteur) => /** @type {HTMLButtonElement} */ (racine.querySelector(selecteur))
const lien = (racine, selecteur) => /** @type {HTMLAnchorElement} */ (racine.querySelector(selecteur))

describe('connexion responsable', () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
    etat.motDePasseValide = SECRET
    etat.appels = 0
    vi.mocked(secretAdminConfigure).mockReturnValue(true)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('envoie le mot de passe au serveur sans vérification locale', async () => {
    const racine = document.createElement('div')
    const onSucces = vi.fn()
    monterAdminLogin({ racine, store: fauxStore(), onSucces })
    await attendre(() => racine.querySelector('[name="secret"]'))

    remplir(racine, 'secret', SECRET)
    valider(racine)
    await attendre(() => onSucces.mock.calls.length > 0)
    expect(etat.appels).toBe(1)
    expect(sessionStorage.getItem('jconnect.acces')).toBeTruthy()
  })

  it('refuse un mot de passe incorrect sans ouvrir la session', async () => {
    const racine = document.createElement('div')
    const onSucces = vi.fn()
    monterAdminLogin({ racine, store: fauxStore(), onSucces })
    await attendre(() => racine.querySelector('[name="secret"]'))

    remplir(racine, 'secret', 'mauvais')
    valider(racine)
    await attendre(() => /incorrect/i.test(racine.textContent))
    expect(onSucces).not.toHaveBeenCalled()
  })

  /**
   * NON-RÉGRESSION — scénario signalé par le responsable :
   * réinitialisation OTP → déconnexion → reconnexion avec le NOUVEAU mot de passe.
   *
   * Avant correction, le front comparait le mot de passe à `VITE_ADMIN_HASH`
   * figé au build et refusait le nouveau sans jamais appeler le serveur.
   */
  it('NON-RÉGRESSION : réinitialisation OTP puis reconnexion avec le nouveau mot de passe', async () => {
    const racine = document.createElement('div')
    const onSucces = vi.fn()
    monterAdminLogin({ racine, store: fauxStore(), onSucces })
    await attendre(() => racine.querySelector('[name="secret"]'))

    lien(racine, 'a[data-action="rappel"]').click()
    await attendre(() => racine.querySelector('button'))

    const recevoir = [...racine.querySelectorAll('button')].find((b) => /recevoir le code/i.test(b.textContent ?? ''))
    recevoir?.click()
    await attendre(() => racine.querySelector('[name="code-otp"]'), 10000)

    const NOUVEAU = 'Nouveau-Mdp-Scenario-2026!'
    remplir(racine, 'code-otp', '123456')
    remplir(racine, 'nouveau-mdp', NOUVEAU)
    remplir(racine, 'nouveau-mdp-confirmation', NOUVEAU)
    bouton(racine, 'button[type="submit"]').click()
    await attendre(() => onSucces.mock.calls.length > 0, 10000)
    expect(etat.motDePasseValide).toBe(NOUVEAU)

    // Déconnexion : écran de connexion neuf.
    const racine2 = document.createElement('div')
    const onSucces2 = vi.fn()
    monterAdminLogin({ racine: racine2, store: fauxStore(), onSucces: onSucces2 })
    await attendre(() => racine2.querySelector('[name="secret"]'))

    // Reconnexion avec le NOUVEAU mot de passe : doit réussir.
    remplir(racine2, 'secret', NOUVEAU)
    valider(racine2)
    await attendre(() => onSucces2.mock.calls.length > 0)

    // Et l'ancien doit maintenant être refusé.
    const racine3 = document.createElement('div')
    const onSucces3 = vi.fn()
    monterAdminLogin({ racine: racine3, store: fauxStore(), onSucces: onSucces3 })
    await attendre(() => racine3.querySelector('[name="secret"]'))
    remplir(racine3, 'secret', SECRET)
    valider(racine3)
    await attendre(() => /incorrect/i.test(racine3.textContent))
    expect(onSucces3).not.toHaveBeenCalled()
  }, 30000)

  it('échoue fermé si aucun secret admin n’est configuré', async () => {
    vi.mocked(secretAdminConfigure).mockReturnValue(false)
    const racine = document.createElement('div')
    monterAdminLogin({ racine, store: fauxStore(), onSucces: vi.fn() })
    await attendre(() => /non configur/i.test(racine.textContent))
    expect(racine.querySelector('[name="secret"]')).toBeNull()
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
