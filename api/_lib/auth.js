import { erreur, methode } from './http.js'
import { lireCookieSession, verifierJeton } from './session.js'

/**
 * Exige une session administrateur valide.
 * Renvoie `null` si l'accès est accordé, sinon la réponse d'erreur à renvoyer.
 * @param {Request} requete
 */
export async function exigerAdmin(requete) {
  const secret = process.env.AUTH_SECRET
  if (!secret) return erreur('Serveur non configuré.', 503)
  const jeton = lireCookieSession(requete.headers.get('cookie') ?? undefined)
  if (!(await verifierJeton(jeton ?? '', secret))) return erreur('Session expirée. Reconnecte-toi.', 401)
  return null
}

export { erreur, methode }
