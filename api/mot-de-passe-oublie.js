import { creerCodeOtp } from './_lib/admin-config.js'
import { bridge } from './_lib/bridge.js'
import { erreur, ipClient, json, limiteDebit, methode } from './_lib/http.js'

/** 3 demandes par quart d'heure et par IP : un OTP ne doit pas être un jouet. */
const MAX_DEMANDES_IP = 3
const FENETRE_IP_MS = 15 * 60 * 1000
/** 5 demandes par heure, tous clients confondus. */
const MAX_DEMANDES_GLOBAL = 5
const FENETRE_GLOBALE_MS = 60 * 60 * 1000

/**
 * POST /api/mot-de-passe-oublie — demande un code de réinitialisation.
 *
 * Le code à 6 chiffres est généré côté serveur, son empreinte PBKDF2 est
 * stockée en base, et le code en clair est renvoyé **une seule fois** pour que
 * le client le transmette à EmailJS vers la boîte du responsable.
 *
 * Réponse volontairement identique que l'administrateur soit configuré ou non :
 * un attaquant ne doit pas pouvoir sonder l'état du serveur.
 * @param {Request} requete
 */
async function handler(requete) {
  if (!methode(requete, ['POST'])) return erreur('Méthode non autorisée.', 405)
  if (!process.env.AUTH_SECRET) return erreur('Serveur non configuré.', 503)

  if (!limiteDebit(`oublie:ip:${ipClient(requete)}`, MAX_DEMANDES_IP, FENETRE_IP_MS)) {
    return erreur('Trop de demandes. Réessaie dans quelques minutes.', 429)
  }
  if (!limiteDebit('oublie:global', MAX_DEMANDES_GLOBAL, FENETRE_GLOBALE_MS)) {
    return erreur('Trop de demandes. Réessaie plus tard.', 429)
  }

  try {
    const { obtenirSql } = await import('./_lib/db.js')
    const { code, expireLe } = await creerCodeOtp(obtenirSql())

    // `ADMIN_EMAIL` n'est pas envoyée par le client : c'est le modèle EmailJS
    // qui fixe le destinataire. On la renvoie seulement pour vérification.
    return json({
      ok: true,
      code,
      expire_le: expireLe.toISOString(),
      destinataire: process.env.ADMIN_EMAIL ?? null,
      duree_minutes: 15,
    })
  } catch (cause) {
    console.error('[api/mot-de-passe-oublie]', cause)
    return erreur('Envoi impossible. Réessaie plus tard.', 500)
  }
}

export default bridge(handler)

