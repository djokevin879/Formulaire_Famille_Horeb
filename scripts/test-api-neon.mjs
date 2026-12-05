/**
 * Test de bout en bout de l'API déployée localement (vercel dev).
 * Usage : node scripts/test-api-neon.mjs
 * Variables : BASE_URL (défaut http://localhost:3000), ADMIN_SECRET.
 */

const BASE = process.env.BASE_URL ?? 'http://localhost:3000'
const SECRET = process.env.ADMIN_SECRET
if (!SECRET) {
  console.error('ADMIN_SECRET manquante.')
  process.exit(1)
}

let cookie = ''
const ok = (m) => console.log(`  OK  ${m}`)
const ko = (m) => {
  console.error(`KO    ${m}`)
  process.exitCode = 1
}

const appel = async (chemin, { method = 'GET', corps } = {}) => {
  const r = await fetch(`${BASE}${chemin}`, {
    method,
    headers: { ...(corps ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
  })
  const setCookie = r.headers.get('set-cookie')
  if (setCookie) cookie = setCookie.split(';')[0]
  const json = await r.json().catch(() => null)
  return { statut: r.status, json, entetes: r.headers }
}

const fiche = (extra = {}) => ({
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
  suggestion: 'Test API réel.',
  consentement: true,
  photo: `data:image/jpeg;base64,${Buffer.from('photo-reelle-api').toString('base64')}`,
  ...extra,
})

// 1. Accès refusé sans session
let r = await appel('/api/membres')
r.statut === 401 ? ok('GET /api/membres sans session → 401') : ko(`GET sans session → ${r.statut}`)

// 2. Mauvais secret
r = await appel('/api/session', { method: 'POST', corps: { secret: 'mauvais' } })
r.statut === 401 ? ok('POST /api/session mauvais secret → 401') : ko(`mauvais secret → ${r.statut}`)

// 3. Bon secret
r = await appel('/api/session', { method: 'POST', corps: { secret: SECRET } })
r.statut === 200 && cookie ? ok('POST /api/session → 200 + cookie') : ko(`connexion → ${r.statut}`)

// 4. Inscription publique
r = await appel('/api/inscription', { method: 'POST', corps: fiche() })
const code1 = r.json?.code
r.statut === 201 ? ok(`POST /api/inscription → 201 (${code1})`) : ko(`inscription → ${r.statut} ${JSON.stringify(r.json)}`)

// 5. Sans consentement → refus
r = await appel('/api/inscription', { method: 'POST', corps: fiche({ consentement: false, photo: fiche().photo }) })
r.statut === 422 ? ok('inscription sans consentement → 422') : ko(`sans consentement → ${r.statut}`)

// 6. Liste admin
r = await appel('/api/membres')
const liste = r.json?.membres ?? []
liste.some((m) => m.code === code1) ? ok(`GET /api/membres → ${liste.length} fiche(s), ${code1} présente`) : ko('fiche absente')
const premiere = liste.find((m) => m.code === code1)
premiere?.a_photo ? ok('drapeau a_photo = true') : ko('a_photo faux')
!('photo' in (premiere ?? {})) ? ok('aucune octet de photo dans le JSON de liste') : ko('photo brute présente dans la liste')

// 7. Photo binaire
const rPhoto = await fetch(`${BASE}/api/photo?id=${premiere.id}`, { headers: { cookie } })
const octets = Buffer.from(await rPhoto.arrayBuffer())
rPhoto.ok && octets.length > 0 ? ok(`photo → ${rPhoto.status}, ${octets.length} octets, ${rPhoto.headers.get('content-type')}`) : ko(`photo → ${rPhoto.status}`)

// 8. Modification
r = await appel(`/api/membres?id=${premiere.id}`, { method: 'PATCH', corps: { quartier: 'Belleville' } })
r.statut === 200 && r.json?.quartier === 'Belleville' ? ok('PATCH → quartier modifié') : ko(`PATCH → ${r.statut}`)

// 9. Champs protégés ignorés
r = await appel(`/api/membres?id=${premiere.id}`, { method: 'PATCH', corps: { numero: 999, code: 'PIRATE' } })
r.json?.numero === premiere.numero && r.json?.code === code1 ? ok('PATCH ignore numero/code protégés') : ko(`numéro/code modifiés : ${JSON.stringify(r.json)}`)

// 10. Suppression
r = await appel(`/api/membres?id=${premiere.id}`, { method: 'DELETE' })
r.statut === 200 ? ok('DELETE → 200') : ko(`DELETE → ${r.statut}`)

r = await appel('/api/membres')
;(r.json?.membres ?? []).some((m) => m.id === premiere.id) ? ko('fiche toujours présente') : ok('fiche supprimée de la liste')

// 11. Déconnexion
r = await appel('/api/session', { method: 'DELETE' })
const cookieAvant = cookie
cookie = cookieAvant
r = await appel('/api/membres')
r.statut === 401 ? ok('après déconnexion → 401') : ko(`après déconnexion → ${r.statut}`)

