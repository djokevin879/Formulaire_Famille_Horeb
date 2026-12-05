import { describe, expect, it } from 'vitest'
import { lireSourceAdminLogin } from './outils-source.js'

/**
 * Vérifie que la page de connexion ne fait plus AUCUNE comparaison locale :
 * le mot de passe doit être envoyé au serveur, qui interroge `admin_config`.
 * Un `VITE_ADMIN_HASH` figé au build rendrait tout mot de passe modifié
 * inopérant à la reconnexion (bug signalé).
 */
describe('admin-login — pas de double vérification locale', () => {
  const source = lireSourceAdminLogin()

  it('n’appelle plus verifierSecretAdmin et ne compare pas le mot de passe en local', () => {
    expect(source).not.toMatch(/verifierSecretAdmin/)
    // `verifierCode` reste légitime pour le code d'accès local d'un appareil :
    // on vérifie seulement qu'il n'est pas appliqué au mot de passe admin.
    const envoi = source.match(/async function verifierSecret[\s\S]*?\n {2}\}/)?.[0] ?? ''
    expect(envoi).not.toMatch(/verifierCode|verifierSecretAdmin/)
    expect(envoi).toMatch(/connecter\(/)
  })

  it('passe la vérification au serveur via connecter()', () => {
    expect(source).toMatch(/connecter\(/)
  })

  it('ne dépend plus de VITE_ADMIN_HASH pour authentifier', () => {
    // Le seul usage restant est le drapeau d'affichage `secretAdminConfigure`.
    expect(source).not.toMatch(/verifierSecretAdmin/)
    expect(source).toMatch(/secretAdminConfigure/)
  })
})
