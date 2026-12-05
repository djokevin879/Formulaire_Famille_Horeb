import { verifierMotDePasse } from './_lib/admin-config.js'
import { bridge } from './_lib/bridge.js'
import { erreur, limiteDebit, json } from './_lib/http.js'
import { cookieConnexion, cookieDeconnexion, lireCookieSession, verifierJeton } from './_lib/session.js'

const MAX_ECHECS = 5
const FENETRE_MS = 60_000
const MAX_REQUETES = 20
const FENETRE_REQUETE_MS = 60_000

/**
 * Échange le mot de passe administrateur contre un cookie de session.
 *
 * Le mot de passe est vérifié contre l'empreinte ACTIVE en base (`admin_config`),
 * avec repli sur `ADMIN_HASH` / `ADMIN_SEL` des variables d'environnement tant
 * qu'aucun changement n'a été enregistré.
 *
 * POST /api/session    → connexion
 * DELETE /api/session  → déconnexion
 * GET /api/session     → état de la session
 * @param {Request} requete
 */
async function handler(requete) {
  const secretAuth = process.env.AUTH_SECRET
  if (!secretAuth) return erreur('Serveur non configuré.', 503)

  if (requete.method === 'DELETE') {
    return json({ ok: true }, 200, { 'set-cookie': cookieDeconnexion() })
  }

  if (requete.method === 'GET') {
    const jeton = lireCookieSession(requete.headers.get('cookie') ?? undefined)
    return json({ authentifie: Boolean(await verifierJeton(jeton ?? '', secretAuth)) })
  }

  if (requete.method !== 'POST') return erreur('Méthode non autorisée.', 405)

  if (!limiteDebit('session', MAX_REQUETES, FENETRE_REQUETE_MS)) {
    return erreur('Trop de tentatives. Réessaie dans une minute.', 429)
  }
  if (!limiteDebit('session-echec', MAX_ECHECS, FENETRE_MS)) {
    return erreur('Trop de tentatives. Réessaie dans une minute.', 429)
  }

  let corps
  try {
    corps = await requete.json()
  } catch (_) {
    return erreur('JSON invalide.', 400)
  }
  const motDePasse = typeof corps?.secret === 'string' ? corps.secret : ''
  if (!motDePasse) return erreur('Mot de passe requis.', 400)

  try {
    const { obtenirSql } = await import('./_lib/db.js')
    const ok = await verifierMotDePasse(obtenirSql(), motDePasse)
    if (!ok) return erreur('Mot de passe incorrect.', 401)
    return json({ ok: true }, 200, { 'set-cookie': await cookieConnexion(secretAuth) })
  } catch (cause) {
    console.error('[api/session]', cause)
    return erreur('Connexion impossible. Réessaie dans un instant.', 500)
  }
}

export default bridge(handler)
