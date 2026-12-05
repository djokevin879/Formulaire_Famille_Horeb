import { erreur, ipClient, json, limiteDebit, lireJson, methode } from './_lib/http.js'
import { bridge } from './_lib/bridge.js'
import { insererMembre } from './_lib/db.js'
import { CORPS_MAX_OCTETS, validerSoumission } from './_lib/validation.js'
/** 10 inscriptions par IP et par heure : assez pour un groupe, bloquant pour un script. */
const MAX_PAR_IP = 10
const FENETRE_MS = 60 * 60 * 1000

/**
 * POST /api/inscription — soumission publique du formulaire.
 * Aucune authentification : c'est le formulaire ouvert aux jeunes.
 * @param {Request} requete
 */
async function handler(requete) {
  if (!methode(requete, ['POST'])) return erreur('Méthode non autorisée.', 405)

  if (!limiteDebit(`inscription:${ipClient(requete)}`, MAX_PAR_IP, FENETRE_MS)) {
    return erreur('Trop d’envois depuis cet appareil. Réessaie plus tard.', 429)
  }

  const corps = await lireJson(requete, CORPS_MAX_OCTETS)
  if (!corps.ok) {
    return erreur(corps.trop ? 'Photo ou données trop volumineuses.' : 'JSON invalide.', corps.trop ? 413 : 400)
  }

  /** @type {import('./_lib/validation.js').ControleSoumission} */
  const controle = validerSoumission(corps.valeur)
  if (controle.ok === false) return json({ erreurs: controle.erreurs }, 422)

  try {
    const { obtenirSql } = await import('./_lib/db.js')
    const sql = obtenirSql()
    const membre = {
      ...controle.membre,
      id: controle.membre.id || crypto.randomUUID(),
    }
    const ligne = await insererMembre(sql, membre, controle.photo)
    if (!ligne) return erreur('Enregistrement impossible.', 500)
    return json({ ok: true, numero: ligne.numero, code: ligne.code }, 201)
  } catch (cause) {
    console.error('[api/inscription]', cause)
    return erreur('Enregistrement impossible. Réessaie dans un instant.', 500)
  }
}

export default bridge(handler)

