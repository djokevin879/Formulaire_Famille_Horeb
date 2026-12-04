import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as email from '../../src/lib/email.js'
import { panneauCodeSecours } from '../../src/ui/code-secours.js'

describe('panneau code de secours', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('affiche le code, envoie une fois et exige la confirmation', async () => {
    const envoi = vi.spyOn(email, 'envoyerCodeSecours').mockResolvedValue({ ok: true })
    const onTermine = vi.fn()
    const panneau = panneauCodeSecours({ code: '7K2M-9QX4-P3TD', onTermine })
    expect(panneau.textContent).toContain('7K2M-9QX4-P3TD')
    await Promise.resolve()
    expect(envoi).toHaveBeenCalledWith('7K2M-9QX4-P3TD')

    const bouton = /** @type {HTMLButtonElement} */ (panneau.querySelector('button[data-action="terminer"]'))
    expect(bouton.disabled).toBe(true)
    const caseACocher = /** @type {HTMLInputElement} */ (panneau.querySelector('input[type="checkbox"]'))
    caseACocher.checked = true
    caseACocher.dispatchEvent(new Event('change', { bubbles: true }))
    expect(bouton.disabled).toBe(false)
    bouton.click()
    expect(onTermine).toHaveBeenCalled()
  })

  it('n’envoie pas deux fois quand le panneau est reconstruit', () => {
    const envoi = vi.spyOn(email, 'envoyerCodeSecours').mockResolvedValue({ ok: true })
    panneauCodeSecours({ code: 'AAAA-BBBB-CCCC', dejaEnvoye: true, onTermine: () => {} })
    expect(envoi).not.toHaveBeenCalled()
  })

  it('affiche un repli quand l’envoi échoue', async () => {
    vi.spyOn(email, 'envoyerCodeSecours').mockResolvedValue({ ok: false, raison: 'non-configure' })
    const panneau = panneauCodeSecours({ code: 'BBBB-CCCC-DDDD', onTermine: () => {} })
    await Promise.resolve()
    expect(panneau.textContent).toMatch(/non configuré/i)
  })
})
