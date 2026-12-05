import { exigerAdmin, erreur, methode } from './_lib/auth.js'
import { bridge } from './_lib/bridge.js'
import { lirePhoto } from './_lib/db.js'

/** Identifiant accepté (UUID ou id court). Jamais de segment `..`. */
const ID_VALIDE = /^[A-Za-z0-9_.-]{4,200}$/

/**
 * GET /api/photo?id=… → flux binaire de la photo d'une fiche.
 * Route statique (l'id passe par la query) : elle résout sur Vercel comme
 * en développement local.
 * @param {Request} requete
 */
async function handler(requete) {
  if (!methode(requete, ['GET'])) return erreur('Méthode non autorisée.', 405)
  const refuse = await exigerAdmin(requete)
  if (refuse) return refuse

  const id = new URL(requete.url).searchParams.get('id') ?? ''
  if (!ID_VALIDE.test(id) || id.includes('..')) return erreur('Identifiant invalide.', 400)

  try {
    const { obtenirSql } = await import('./_lib/db.js')
    const sql = obtenirSql()
    const ligne = await lirePhoto(sql, id)
    if (!ligne?.photo) return erreur('Photo absente.', 404)
    return new Response(Buffer.from(ligne.photo, 'hex'), {
      status: 200,
      headers: {
        'content-type': String(ligne.photo_type ?? 'image/jpeg'),
        'cache-control': 'private, max-age=300',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'",
      },
    })
  } catch (cause) {
    console.error('[api/photo]', cause)
    return erreur('Lecture impossible.', 500)
  }
}

export default bridge(handler)
