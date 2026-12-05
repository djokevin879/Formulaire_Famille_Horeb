import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * `src/lib/admin-secret.js` ne fait plus d'authentification : le mot de passe
 * est vérifié par `POST /api/session` contre la table `admin_config`.
 * Il ne reste qu'un drapeau d'affichage.
 */
describe('secret administrateur côté navigateur', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('signale une installation configurée', async () => {
    vi.stubEnv('VITE_ADMIN_HASH', 'empreinte')
    vi.stubEnv('VITE_ADMIN_SEL', 'sel')
    const { secretAdminConfigure } = await import('../../src/lib/admin-secret.js')
    expect(secretAdminConfigure()).toBe(true)
  })

  it('échoue fermé si rien n’est configuré', async () => {
    vi.stubEnv('VITE_ADMIN_HASH', '')
    vi.stubEnv('VITE_ADMIN_SEL', '')
    const { secretAdminConfigure } = await import('../../src/lib/admin-secret.js')
    expect(secretAdminConfigure()).toBe(false)
  })

  it('n’expose plus aucune vérification locale du mot de passe', async () => {
    const module = await import('../../src/lib/admin-secret.js')
    expect('verifierSecretAdmin' in module).toBe(false)
  })
})
