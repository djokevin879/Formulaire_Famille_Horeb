import { enregistrerMotDePasse, verifierMotDePasse } from './_lib/admin-config.js'
import { exigerAdmin } from './_lib/auth.js'
import { bridge } from './_lib/bridge.js'
import { erreur, json, limiteDebit, methode } from './_lib/http.js'
import { controlerMotDePasse } from './_lib/motdepasse.js'

/**
 * POST /api/changer-mot-de-passe — changement depuis les réglages.
 *
 * Exige une session admin valide ET le mot de passe actuel : une session
 * volée ne suffit pas à changer le mot de passe.
 * @param {Request} requete
 */
async function handler(requete) {
  if (!methode(requete, ['POST'])) return erreur('Méthode non autorisée.', 405)
  const refuse = await exigerAdmin(requete)
  if (refuse) return refuse
  if (!limiteDebit('changer-mdp', 5, 10 * 60 * 1000)) {
    return erreur('Trop de tentatives. Réessaie dans quelques minutes.', 429)
  }

  let corps
  try {
    corps = await requete.json()
  } catch (_) {
    return erreur('JSON invalide.', 400)
  }
  const actuel = typeof corps?.actuel === 'string' ? corps.actuel : ''
  const nouveau = typeof corps?.nouveau === 'string' ? corps.nouveau : ''
  const confirmation = typeof corps?.confirmation === 'string' ? corps.confirmation : ''

  const invalide = controlerMotDePasse(nouveau)
  if (invalide) return erreur(invalide, 400)
  if (nouveau !== confirmation) return erreur('Les deux mots de passe ne correspondent pas.', 400)

  try {
    const { obtenirSql } = await import('./_lib/db.js')
    const sql = obtenirSql()
    if (!(await verifierMotDePasse(sql, actuel))) return erreur('Mot de passe actuel incorrect.', 401)
    await enregistrerMotDePasse(sql, nouveau)
    return json({ ok: true })
  } catch (cause) {
    console.error('[api/changer-mot-de-passe]', cause)
    return erreur('Changement impossible. Réessaie plus tard.', 500)
  }
}

export default bridge(handler)

