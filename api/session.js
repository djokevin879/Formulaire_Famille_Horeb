import { verifierCode } from '../src/lib/verrou.js'
import { bridge } from './_lib/bridge.js'
import { erreur, limiteDebit, json } from './_lib/http.js'
import { cookieConnexion, cookieDeconnexion, lireCookieSession, verifierJeton } from './_lib/session.js'

const MAX_ECHECS = 5
const FENETRE_MS = 30_000
const MAX_REQUETES = 20
const FENETRE_REQUETE_MS = 60_000

/**
 * Échange le secret administrateur contre un cookie de session.
 *
 * Le secret est vérifié avec la MÊME empreinte PBKDF2 que le client, mais
 * lue depuis des variables serveur (`ADMIN_HASH`, `ADMIN_SEL`) — jamais
 * `VITE_`, donc jamais dans le bundle.
 *
 * POST /api/session    → connexion
 * DELETE /api/session  → déconnexion
 * GET /api/session     → état de la session
 * @param {Request} requete
 */
async function handler(requete) {
  const secretAuth = process.env.AUTH_SECRET
  const hash = process.env.ADMIN_HASH
  const sel = process.env.ADMIN_SEL

  if (!secretAuth || !hash || !sel) return erreur('Serveur non configuré.', 503)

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
    return erreur('Trop de tentatives. Réessaie dans 30 secondes.', 429)
  }

  let corps
  try {
    corps = await requete.json()
  } catch (_) {
    return erreur('JSON invalide.', 400)
  }
  const secret = typeof corps?.secret === 'string' ? corps.secret : ''
  if (!secret) return erreur('Secret requis.', 400)

  const ok = await verifierCode(secret, hash, sel)
  if (!ok) return erreur('Secret incorrect.', 401)

  return json({ ok: true }, 200, { 'set-cookie': await cookieConnexion(secretAuth) })
}

export default bridge(handler)

