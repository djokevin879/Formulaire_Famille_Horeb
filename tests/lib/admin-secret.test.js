import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { definirCode } from '../../src/lib/verrou.js'

describe('secret administrateur partagé', () => {
  /** @type {{hash: string, sel: string}} */
  let empreinte

  beforeEach(async () => {
    empreinte = await definirCode('Secret-Admin-Test-2026!')
    vi.stubEnv('VITE_ADMIN_HASH', empreinte.hash)
    vi.stubEnv('VITE_ADMIN_SEL', empreinte.sel)
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('accepte le bon secret et refuse un secret erroné', async () => {
    const { secretAdminConfigure, verifierSecretAdmin } = await import('../../src/lib/admin-secret.js')
    expect(secretAdminConfigure()).toBe(true)
    expect(await verifierSecretAdmin('Secret-Admin-Test-2026!')).toBe(true)
    expect(await verifierSecretAdmin('mauvais')).toBe(false)
  })

  it('échoue fermé si le secret n’est pas configuré', async () => {
    vi.stubEnv('VITE_ADMIN_HASH', '')
    vi.stubEnv('VITE_ADMIN_SEL', '')
    const { secretAdminConfigure, verifierSecretAdmin } = await import('../../src/lib/admin-secret.js')
    expect(secretAdminConfigure()).toBe(false)
    expect(await verifierSecretAdmin('Secret-Admin-Test-2026!')).toBe(false)
  })
})
