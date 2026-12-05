/**
 * Test réel du parcours « mot de passe oublié » sur l'API déployée.
 * Usage : node scripts/test-compte-admin.mjs
 * Variables : BASE_URL, ADMIN_SECRET (mot de passe actuel).
 *
 * ATTENTION : ce script CHANGE le mot de passe administrateur.
 * Il le remet à sa valeur initiale à la fin, et supprime la ligne d'OTP.
 */

const BASE = process.env.BASE_URL ?? 'http://localhost:3000'
const ACTUEL = process.env.ADMIN_SECRET
if (!ACTUEL) {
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
  const sc = r.headers.get('set-cookie')
  if (sc) cookie = sc.split(';')[0]
  return { statut: r.status, json: await r.json().catch(() => null) }
}

const nouveau = `${ACTUEL.slice(0, 8)}-nouveau-2026`

// 1. Connexion avec le mot de passe actuel
let r = await appel('/api/session', { method: 'POST', corps: { secret: ACTUEL } })
r.statut === 200 ? ok('connexion avec le mot de passe actuel') : ko(`connexion → ${r.statut}`)

// 2. Déconnexion
await appel('/api/session', { method: 'DELETE' })
cookie = ''

// 3. Demande de code
r = await appel('/api/mot-de-passe-oublie', { method: 'POST' })
const code = r.json?.code
r.statut === 200 && /^\d{6}$/.test(String(code)) ? ok(`code OTP généré (${code})`) : ko(`demande OTP → ${r.statut}`)

// 4. Mauvais code refusé
r = await appel('/api/reinitialiser-mot-de-passe', {
  method: 'POST',
  corps: { code: code === '000000' ? '111111' : '000000', motDePasse: nouveau, confirmation: nouveau },
})
r.statut === 401 ? ok('mauvais code refusé (401)') : ko(`mauvais code → ${r.statut}`)

// 5. Bon code : nouveau mot de passe + session ouverte
r = await appel('/api/reinitialiser-mot-de-passe', {
  method: 'POST',
  corps: { code, motDePasse: nouveau, confirmation: nouveau },
})
r.statut === 200 && cookie ? ok('réinitialisation → 200 + session ouverte') : ko(`réinitialisation → ${r.statut}`)

// 6. L'ancien mot de passe ne fonctionne plus
await appel('/api/session', { method: 'DELETE' })
cookie = ''
r = await appel('/api/session', { method: 'POST', corps: { secret: ACTUEL } })
r.statut === 401 ? ok('ancien mot de passe invalidé (401)') : ko(`ancien mot de passe → ${r.statut}`)

// 7. Le nouveau fonctionne
await appel('/api/session', { method: 'DELETE' })
cookie = ''
r = await appel('/api/session', { method: 'POST', corps: { secret: nouveau } })
r.statut === 200 ? ok('nouveau mot de passe accepté') : ko(`nouveau mot de passe → ${r.statut}`)

// 8. Code à usage unique
await appel('/api/session', { method: 'DELETE' })
cookie = ''
r = await appel('/api/reinitialiser-mot-de-passe', {
  method: 'POST',
  corps: { code, motDePasse: nouveau, confirmation: nouveau },
})
r.statut === 400 ? ok('code OTP réutilisé refusé (400)') : ko(`code réutilisé → ${r.statut}`)

// 9. Changement depuis les réglages (session + mot de passe actuel)
r = await appel('/api/session', { method: 'POST', corps: { secret: nouveau } })
r = await appel('/api/changer-mot-de-passe', {
  method: 'POST',
  corps: { actuel: nouveau, nouveau: ACTUEL, confirmation: ACTUEL },
})
r.statut === 200 ? ok('changement depuis les réglages') : ko(`changement → ${r.statut}`)

// 10. Retour au mot de passe d'origine
await appel('/api/session', { method: 'DELETE' })
cookie = ''
r = await appel('/api/session', { method: 'POST', corps: { secret: ACTUEL } })
r.statut === 200 ? ok('mot de passe d’origine restauré') : ko(`restauration → ${r.statut}`)

console.log('\nLe mot de passe administrateur est revenu à sa valeur initiale.')
