import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reinitialiserSql } from '../../api/_lib/db.js'
import { reinitialiserDebit } from '../../api/_lib/http.js'
import { definirCode } from '../../src/lib/verrou.js'

/**
 * Faux pilote Neon : enregistre les requêtes et renvoie `resultats` à la suite.
 */
const { requetes, resultats } = vi.hoisted(() => ({
  requetes: /** @type {Array<{texte: string, parametres: any[]}>} */ ([]),
  resultats: /** @type {any[]} */ ([]),
}))

vi.mock('@neondatabase/serverless', () => ({
  neon: () => ({
    query: async (texte, parametres = []) => {
      requetes.push({ texte, parametres })
      return resultats.shift() ?? []
    },
  }),
}))

const { default: session } = await import('../../api/session.js')
const { default: inscription } = await import('../../api/inscription.js')
const { default: liste } = await import('../../api/membres/index.js')
const { default: fiche } = await import('../../api/membres/index.js')

const SECRET = 'Secret-Admin-Test-2026!'

const brouillonValide = (extra = {}) => ({
  nom: 'Koffi',
  prenoms: 'Aya Bernard',
  sexe: 'F',
  tranche_age: '19-25',
  anniversaire_jour: 12,
  anniversaire_mois: 5,
  whatsapp: '0707070707',
  quartier: 'Air France',
  presence_bouake: 'resident',
  raison_presence: 'etudes',
  situation_matrimoniale: 'celibataire',
  anciennete: '6mois2ans',
  statut_spirituel: ['baptise_eau'],
  departements: ['chorale'],
  poste_bureau: true,
  poste_bureau_precision: 'Secrétaire',
  situation_pro: 'etudiant',
  niveau_etudes: 'licence',
  filiere: 'Génie logiciel',
  etablissement: 'INPHB',
  competences: ['informatique'],
  frequence: 'regulier',
  activites: ['formations'],
  suggestion: 'Organiser des sorties.',
  consentement: true,
  photo: `data:image/jpeg;base64,${Buffer.from('faux-jpeg').toString('base64')}`,
  ...extra,
})

const requeteJson = (corps, entetes = {}) =>
  new Request('https://exemple.test/api', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.1', ...entetes },
    body: JSON.stringify(corps),
  })

describe('API — session', () => {
  beforeEach(() => {
    requetes.length = 0
    resultats.length = 0
    reinitialiserDebit()
    vi.stubEnv('DATABASE_URL', 'postgres://exemple')
  })

  it('refuse le serveur non configuré', async () => {
    vi.stubEnv('AUTH_SECRET', '')
    const reponse = await session(requeteJson({ secret: SECRET }))
    expect(reponse.status).toBe(503)
  })

  it('refuse un secret erroné', async () => {
    const empreinte = await definirCode(SECRET)
    vi.stubEnv('AUTH_SECRET', 'secret-hmac-de-test')
    vi.stubEnv('ADMIN_HASH', empreinte.hash)
    vi.stubEnv('ADMIN_SEL', empreinte.sel)
    reinitialiserDebit()

    const reponse = await session(requeteJson({ secret: 'mauvais' }))
    expect(reponse.status).toBe(401)
    expect(reponse.headers.get('set-cookie')).toBeNull()
  })

  it('accepte le bon secret et pose un cookie HttpOnly', async () => {
    const empreinte = await definirCode(SECRET)
    vi.stubEnv('AUTH_SECRET', 'secret-hmac-de-test')
    vi.stubEnv('ADMIN_HASH', empreinte.hash)
    vi.stubEnv('ADMIN_SEL', empreinte.sel)
    reinitialiserDebit()

    const reponse = await session(requeteJson({ secret: SECRET }))
    expect(reponse.status).toBe(200)
    const cookie = reponse.headers.get('set-cookie') ?? ''
    expect(cookie).toContain('__Host-jconnect=')
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('Secure')
    expect(cookie).toContain('SameSite=Strict')
  })
})

describe('API — inscription', () => {
  beforeEach(() => {
    requetes.length = 0
    resultats.length = 0
    reinitialiserDebit()
    vi.stubEnv('DATABASE_URL', 'postgres://exemple')
    reinitialiserSql()
  })

  it('rejette une fiche sans consentement ou sans photo', async () => {
    const sansConsentement = await inscription(requeteJson(brouillonValide({ consentement: false })))
    expect(sansConsentement.status).toBe(422)

    reinitialiserDebit()
    const sansPhoto = await inscription(requeteJson(brouillonValide({ photo: null })))
    expect(sansPhoto.status).toBe(422)
  })

  it('rejette une photo d’un type non autorisé', async () => {
    const svg = `data:image/svg+xml;base64,${Buffer.from('<svg/>').toString('base64')}`
    const reponse = await inscription(requeteJson(brouillonValide({ photo: svg })))
    expect(reponse.status).toBe(422)
  })

  it('insère la fiche et renvoie le numéro attribué', async () => {
    resultats.push([{ numero: 7, code: 'JADCI-007' }])
    const reponse = await inscription(requeteJson(brouillonValide()))
    expect(reponse.status).toBe(201)
    expect(await reponse.json()).toEqual({ ok: true, numero: 7, code: 'JADCI-007' })
    expect(requetes).toHaveLength(1)
    expect(requetes[0].texte).toMatch(/^INSERT INTO membres/)
    // La photo est transmise en hexadécimal bytea, jamais en data URL.
    expect(requetes[0].parametres.some((v) => typeof v === 'string' && v.startsWith('\\x'))).toBe(true)
    expect(JSON.stringify(requetes[0].parametres)).not.toContain('data:image')
  })

  it('limite le nombre d’inscriptions par IP', async () => {
    for (let i = 0; i < 10; i += 1) {
      resultats.push([{ numero: i + 1, code: `JADCI-00${i + 1}` }])
      const r = await inscription(requeteJson(brouillonValide()))
      expect(r.status).toBe(201)
    }
    const refus = await inscription(requeteJson(brouillonValide()))
    expect(refus.status).toBe(429)
  })
})

describe('API — routes admin', () => {
  const cookieDeTest = async () => {
    const empreinte = await definirCode(SECRET)
    vi.stubEnv('AUTH_SECRET', 'secret-hmac-de-test')
    vi.stubEnv('ADMIN_HASH', empreinte.hash)
    vi.stubEnv('ADMIN_SEL', empreinte.sel)
    reinitialiserDebit()
    const connexion = await session(requeteJson({ secret: SECRET }))
    return (connexion.headers.get('set-cookie') ?? '').split(';')[0]
  }

  beforeEach(() => {
    requetes.length = 0
    resultats.length = 0
    reinitialiserDebit()
    vi.stubEnv('DATABASE_URL', 'postgres://exemple')
    reinitialiserSql()
  })

  it('refuse la liste sans session', async () => {
    const reponse = await liste(new Request('https://exemple.test/api/membres'))
    expect(reponse.status).toBe(401)
    expect(requetes).toHaveLength(0)
  })

  it('refuse un cookie forgé', async () => {
    vi.stubEnv('AUTH_SECRET', 'secret-hmac-de-test')
    const reponse = await liste(
      new Request('https://exemple.test/api/membres', { headers: { cookie: '__Host-jconnect=faux.jeton' } }),
    )
    expect(reponse.status).toBe(401)
  })

  it('renvoie la liste avec une session valide', async () => {
    const cookie = await cookieDeTest()
    resultats.push([{ id: 'a1bc', numero: 1, code: 'JADCI-001', a_photo: true }])
    const reponse = await liste(new Request('https://exemple.test/api/membres', { headers: { cookie } }))
    expect(reponse.status).toBe(200)
    expect(await reponse.json()).toEqual({ membres: [{ id: 'a1bc', numero: 1, code: 'JADCI-001', a_photo: true }] })
    expect(requetes.at(-1).texte).toContain('ORDER BY numero ASC')
    expect(requetes.at(-1).texte).not.toContain('SELECT *')
  })

  it('supprime une fiche et renvoie 404 si absente', async () => {
    const cookie = await cookieDeTest()
    resultats.push([{ id: 'a1bc' }])
    const ok = await fiche(
      new Request('https://exemple.test/api/membres?id=a1bc', { method: 'DELETE', headers: { cookie } }),
    )
    expect(ok.status).toBe(200)

    resultats.push([])
    const absent = await fiche(
      new Request('https://exemple.test/api/membres?id=b2cd', { method: 'DELETE', headers: { cookie } }),
    )
    expect(absent.status).toBe(404)
  })

  it('rejette un identifiant de routage dangereux', async () => {
    const cookie = await cookieDeTest()
    const reponse = await fiche(
      new Request('https://exemple.test/api/membres?id=..%2Fsecret', { method: 'DELETE', headers: { cookie } }),
    )
    expect(reponse.status).toBe(400)
    expect(requetes.some((r) => r.texte.startsWith('DELETE'))).toBe(false)
  })

  it('met à jour uniquement les champs autorisés', async () => {
    const cookie = await cookieDeTest()
    const existante = {
      id: 'a1bc',
      numero: 1,
      nom: 'Koffi',
      prenoms: 'Aya Bernard',
      sexe: 'F',
      tranche_age: '19-25',
      anniversaire_jour: 12,
      anniversaire_mois: 5,
      whatsapp: '0707070707',
      quartier: 'Air France',
      presence_bouake: 'resident',
      raison_presence: 'etudes',
      situation_matrimoniale: 'celibataire',
      anciennete: '6mois2ans',
      statut_spirituel: ['baptise_eau'],
      departements: ['chorale'],
      poste_bureau: false,
      situation_pro: 'etudiant',
      niveau_etudes: 'licence',
      frequence: 'regulier',
      activites: ['formations'],
      consentement: true,
    }
    resultats.push([existante])
    resultats.push([{ ...existante, quartier: 'Belleville' }])

    const reponse = await fiche(
      new Request('https://exemple.test/api/membres?id=a1bc', {
        method: 'PATCH',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ quartier: 'Belleville', numero: 999, code: 'PIRATE' }),
      }),
    )
    expect(reponse.status).toBe(200)
    const maj = requetes.find((r) => r.texte.startsWith('UPDATE'))
    expect(maj.texte).toContain('quartier = $1')
    expect(maj.texte).not.toContain('numero =')
    expect(maj.texte).not.toContain('code =')
  })
})







