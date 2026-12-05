import { enregistrerMotDePasse, invaliderOtp, verifierCodeOtp } from './_lib/admin-config.js'
import { bridge } from './_lib/bridge.js'
import { erreur, json, limiteDebit, methode } from './_lib/http.js'
import { controlerMotDePasse } from './_lib/motdepasse.js'
import { cookieConnexion } from './_lib/session.js'

/**
 * POST /api/reinitialiser-mot-de-passe — termine la récupération.
 *
 * Vérifie le code OTP (5 essais maximum, 15 minutes), enregistre le nouveau
 * mot de passe en base, invalide le code, puis ouvre une session admin.
 * @param {Request} requete
 */
async function handler(requete) {
  if (!methode(requete, ['POST'])) return erreur('Méthode non autorisée.', 405)
  if (!limiteDebit('reinit', 10, 15 * 60 * 1000)) {
    return erreur('Trop de tentatives. Réessaie dans quelques minutes.', 429)
  }

  let corps
  try {
    corps = await requete.json()
  } catch (_) {
    return erreur('JSON invalide.', 400)
  }
  const code = typeof corps?.code === 'string' ? corps.code : ''
  const motDePasse = typeof corps?.motDePasse === 'string' ? corps.motDePasse : ''
  const confirmation = typeof corps?.confirmation === 'string' ? corps.confirmation : ''

  if (!/^\d{6}$/.test(code.replace(/\D/g, ''))) return erreur('Le code doit contenir 6 chiffres.', 400)
  const invalide = controlerMotDePasse(motDePasse)
  if (invalide) return erreur(invalide, 400)
  if (motDePasse !== confirmation) return erreur('Les deux mots de passe ne correspondent pas.', 400)

  try {
    const { obtenirSql } = await import('./_lib/db.js')
    const sql = obtenirSql()
    const verdict = await verifierCodeOtp(sql, code)

    if (verdict === 'absent') return erreur('Aucun code actif. Demande un nouveau code.', 400)
    if (verdict === 'expire') return erreur('Ce code a expiré. Demande un nouveau code.', 400)
    if (verdict === 'trop') return erreur('Trop d’essais. Demande un nouveau code.', 429)
    if (verdict === 'invalide') return erreur('Code incorrect.', 401)

    await enregistrerMotDePasse(sql, motDePasse)
    await invaliderOtp(sql)

    return json({ ok: true }, 200, { 'set-cookie': await cookieConnexion(String(process.env.AUTH_SECRET)) })
  } catch (cause) {
    console.error('[api/reinitialiser-mot-de-passe]', cause)
    return erreur('Réinitialisation impossible. Réessaie plus tard.', 500)
  }
}

export default bridge(handler)

