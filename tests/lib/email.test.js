import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { envoyer } = vi.hoisted(() => ({ envoyer: vi.fn() }))
vi.mock('@emailjs/browser', () => ({ default: { send: envoyer } }))

const { emailConfigure, envoyerCodeSecours } = await import('../../src/lib/email.js')

describe('envoi du code de secours', () => {
  beforeEach(() => {
    envoyer.mockReset()
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('signale une configuration absente sans lever d’erreur', async () => {
    vi.stubEnv('VITE_EMAILJS_SERVICE_ID', '')
    vi.stubEnv('VITE_EMAILJS_TEMPLATE_ID', '')
    vi.stubEnv('VITE_EMAILJS_PUBLIC_KEY', '')
    expect(emailConfigure()).toBe(false)
    expect(await envoyerCodeSecours('7K2M-9QX4-P3TD')).toEqual({ ok: false, raison: 'non-configure' })
    expect(envoyer).not.toHaveBeenCalled()
  })

  it('envoie les deux variables attendues et la clé publique', async () => {
    vi.stubEnv('VITE_EMAILJS_SERVICE_ID', 'service_test')
    vi.stubEnv('VITE_EMAILJS_TEMPLATE_ID', 'template_test')
    vi.stubEnv('VITE_EMAILJS_PUBLIC_KEY', 'cle_test')
    envoyer.mockResolvedValue({ status: 200 })
    expect(await envoyerCodeSecours('7K2M-9QX4-P3TD', new Date('2026-12-02T10:00:00Z'))).toEqual({ ok: true })
    const [service, modele, parametres, options] = envoyer.mock.calls[0]
    expect(service).toBe('service_test')
    expect(modele).toBe('template_test')
    expect(parametres.code_secours).toBe('7K2M-9QX4-P3TD')
    expect(parametres.date_envoi).toMatch(/2026/)
    expect(options).toEqual({ publicKey: 'cle_test' })
  })

  it('traduit un échec réseau en raison lisible', async () => {
    vi.stubEnv('VITE_EMAILJS_SERVICE_ID', 'service_test')
    vi.stubEnv('VITE_EMAILJS_TEMPLATE_ID', 'template_test')
    vi.stubEnv('VITE_EMAILJS_PUBLIC_KEY', 'cle_test')
    envoyer.mockRejectedValue(new Error('offline'))
    expect(await envoyerCodeSecours('7K2M-9QX4-P3TD')).toEqual({ ok: false, raison: 'reseau' })
  })

  it('envoie un rappel sans jamais transmettre le secret', async () => {
    vi.stubEnv('VITE_EMAILJS_SERVICE_ID', 'service_test')
    vi.stubEnv('VITE_EMAILJS_TEMPLATE_ID', 'template_test')
    vi.stubEnv('VITE_EMAILJS_PUBLIC_KEY', 'cle_test')
    envoyer.mockResolvedValue({ status: 200 })
    const { envoyerRappelSecret } = await import('../../src/lib/email.js')
    const indice = 'Il commence par « 8QHk », se termine par « ztDu » et compte 33 caractères.'
    expect(await envoyerRappelSecret(indice)).toEqual({ ok: true })
    const [, , parametres] = envoyer.mock.calls[0]
    expect(parametres.code_secours).toBe(indice)
    expect(parametres.rappel).toBe('oui')
    expect(JSON.stringify(parametres)).not.toContain('8QHkx_AjjbDYSMNs')
  })

  it('signale un destinataire absent dans le modèle EmailJS', async () => {
    vi.stubEnv('VITE_EMAILJS_SERVICE_ID', 'service_test')
    vi.stubEnv('VITE_EMAILJS_TEMPLATE_ID', 'template_test')
    vi.stubEnv('VITE_EMAILJS_PUBLIC_KEY', 'cle_test')
    envoyer.mockRejectedValue({ status: 422, text: 'The recipients address is empty' })
    expect(await envoyerCodeSecours('7K2M-9QX4-P3TD')).toEqual({ ok: false, raison: 'destinataire' })
  })
})
