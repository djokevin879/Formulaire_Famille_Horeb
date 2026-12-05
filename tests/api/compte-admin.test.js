import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reinitialiserDebit } from '../../api/_lib/http.js'
import { deriver } from '../../api/_lib/motdepasse.js'

/**
 * Base simulée : `admin_config` (une ligne) + compteur de requêtes.
 */
const { requetes, etat } = vi.hoisted(() => ({
  requetes: /** @type {Array<{texte: string, parametres: any[]}>} */ ([]),
  etat: {
    config: /** @type {any} */ (null),
  },
}))

vi.mock('@neondatabase/serverless', () => ({
  neon: () => ({
    query: async (texte, parametres = []) => {
      requetes.push({ texte, parametres })
      const t = texte.replace(/\s+/g, ' ').trim()

      if (t.startsWith('SELECT mdp_hash')) {
        return etat.config ? [etat.config] : []
      }
      // Un seul INSERT ... ON CONFLICT dans le module, avec deux usages :
      //   - 2 paramètres + `SET mdp_hash` → amorçage ou changement de mot de passe ;
      //   - 3 paramètres + `SET reset_hash` → pose d'un OTP.
      if (t.startsWith('INSERT INTO admin_config')) {
        const estMotDePasse = t.includes('SET mdp_hash = EXCLUDED.mdp_hash')
        if (estMotDePasse) {
          etat.config = {
            mdp_hash: parametres[0] ?? '',
            mdp_sel: parametres[1] ?? '',
            reset_hash: null,
            reset_sel: null,
            reset_expire_le: null,
            reset_tentatives: 0,
          }
        } else {
          etat.config = {
            mdp_hash: etat.config?.mdp_hash ?? '',
            mdp_sel: etat.config?.mdp_sel ?? '',
            reset_hash: parametres[0],
            reset_sel: parametres[1],
            reset_expire_le: parametres[2],
            reset_tentatives: 0,
          }
        }
        return []
      }
      if (t.startsWith('UPDATE admin_config SET reset_tentatives')) {
        if (etat.config) etat.config.reset_tentatives += 1
        return []
      }
      if (t.startsWith('UPDATE admin_config') && t.includes('SET reset_hash = NULL')) {
        if (etat.config) {
          etat.config.reset_hash = null
          etat.config.reset_sel = null
          etat.config.reset_expire_le = null
          etat.config.reset_tentatives = 0
        }
        return []
      }
      return []
    },
  }),
}))

const { default: session } = await import('../../api/session.js')
const { default: oublie } = await import('../../api/mot-de-passe-oublie.js')
const { default: reinitialiser } = await import('../../api/reinitialiser-mot-de-passe.js')
const { default: changer } = await import('../../api/changer-mot-de-passe.js')

const SECRET = 'MotDePasse-Initial-2026!'

/** Requête JSON, avec cookie optionnel. */
const requete = (
  corps,
  /** @type {{method?: string, cookie?: string}} */ { method = 'POST', cookie } = {},
) =>
  new Request('https://exemple.test/api', {
    method,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  })

/** Cookie posé par une connexion réussie. */
const cookievalide = async () => {
  const r = await session(requete({ secret: SECRET }))
  return (r.headers.get('set-cookie') ?? '').split(';')[0]
}

describe('compte administrateur — mot de passe en base', () => {
  beforeEach(async () => {
    requetes.length = 0
    reinitialiserDebit()
    vi.stubEnv('DATABASE_URL', 'postgres://exemple')
    vi.stubEnv('AUTH_SECRET', 'secret-hmac-de-test')
    const hash = await deriver(SECRET, 'c2VsLWRlLXRlc3QtMTYtb2N0ZXRz')
    etat.config = null
    vi.stubEnv('ADMIN_HASH', hash)
    vi.stubEnv('ADMIN_SEL', 'c2VsLWRlLXRlc3QtMTYtb2N0ZXRz')
  })

  it('accepte le mot de passe d’environnement au premier démarrage', async () => {
    const r = await session(requete({ secret: SECRET }))
    expect(r.status).toBe(200)
    expect(r.headers.get('set-cookie')).toContain('__Host-jconnect=')
    // La ligne d'amorçage a bien été écrite en base.
    expect(requetes.some((q) => q.texte.includes('INSERT INTO admin_config'))).toBe(true)
  })

  it('refuse un mot de passe incorrect', async () => {
    reinitialiserDebit()
    const r = await session(requete({ secret: 'faux' }))
    expect(r.status).toBe(401)
  })

  it('génère un OTP à 6 chiffres, stocké haché, jamais en clair en base', async () => {
    const r = await oublie(requete({}))
    expect(r.status).toBe(200)
    const corps = await r.json()
    expect(corps.code).toMatch(/^\d{6}$/)
    expect(etat.config.reset_hash).toBeTruthy()
    expect(etat.config.reset_hash).not.toBe(corps.code)
    expect(new Date(etat.config.reset_expire_le).getTime()).toBeGreaterThan(Date.now())
  })

  it('réinitialise le mot de passe avec un OTP valide, puis ouvre une session', async () => {
    reinitialiserDebit()
    const r1 = await oublie(requete({}))
    const { code } = await r1.json()

    const r2 = await reinitialiser(
      requete({ code, motDePasse: 'Nouveau-Mot-De-Passe-2026!', confirmation: 'Nouveau-Mot-De-Passe-2026!' }),
    )
    expect(r2.status).toBe(200)
    expect(r2.headers.get('set-cookie')).toContain('__Host-jconnect=')

    // L'ancien mot de passe ne fonctionne plus.
    reinitialiserDebit()
    const ancien = await session(requete({ secret: SECRET }))
    expect(ancien.status).toBe(401)

    // Le nouveau fonctionne.
    reinitialiserDebit()
    const nouveau = await session(requete({ secret: 'Nouveau-Mot-De-Passe-2026!' }))
    expect(nouveau.status).toBe(200)

    // Le code est à usage unique.
    expect(etat.config.reset_hash).toBeNull()
  })

  it('refuse un OTP erroné et compte les essais', async () => {
    reinitialiserDebit()
    const r1 = await oublie(requete({}))
    const { code } = await r1.json()
    const faux = code === '000000' ? '111111' : '000000'

    const r2 = await reinitialiser(
      requete({ code: faux, motDePasse: 'Autre-Mot-De-Passe-2026!', confirmation: 'Autre-Mot-De-Passe-2026!' }),
    )
    expect(r2.status).toBe(401)
    expect(etat.config.reset_tentatives).toBe(1)
  })

  it('renvoie 404 logique si aucun code actif', async () => {
    etat.config = { mdp_hash: 'x', mdp_sel: 'y', reset_hash: null, reset_sel: null, reset_expire_le: null, reset_tentatives: 0 }
    reinitialiserDebit()
    const r = await reinitialiser(
      requete({ code: '123456', motDePasse: 'Autre-Mot-De-Passe-2026!', confirmation: 'Autre-Mot-De-Passe-2026!' }),
    )
    expect(r.status).toBe(400)
  })

  it('refuse un nouveau mot de passe trop court', async () => {
    reinitialiserDebit()
    const r = await reinitialiser(requete({ code: '123456', motDePasse: 'court', confirmation: 'court' }))
    expect(r.status).toBe(400)
  })

  it('change le mot de passe depuis les réglages (session + mot de passe actuel)', async () => {
    reinitialiserDebit()
    const cookie = await cookievalide()

    const sansSession = await changer(
      requete({ actuel: SECRET, nouveau: 'Encore-Un-Autre-2026!', confirmation: 'Encore-Un-Autre-2026!' }),
    )
    expect(sansSession.status).toBe(401)

    reinitialiserDebit()
    const mauvais = await changer(
      requete(
        { actuel: 'faux', nouveau: 'Encore-Un-Autre-2026!', confirmation: 'Encore-Un-Autre-2026!' },
        { cookie },
      ),
    )
    expect(mauvais.status).toBe(401)

    reinitialiserDebit()
    const ok = await changer(
      requete(
        { actuel: SECRET, nouveau: 'Encore-Un-Autre-2026!', confirmation: 'Encore-Un-Autre-2026!' },
        { cookie },
      ),
    )
    expect(ok.status).toBe(200)

    reinitialiserDebit()
    expect((await session(requete({ secret: 'Encore-Un-Autre-2026!' }))).status).toBe(200)
  })
})

