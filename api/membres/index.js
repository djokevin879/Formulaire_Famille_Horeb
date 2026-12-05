import { exigerAdmin, erreur, methode } from '../_lib/auth.js'
import { bridge } from '../_lib/bridge.js'
import { lireFiche, listerFiches, modifierFiche, supprimerFiche } from '../_lib/db.js'
import { json, lireJson } from '../_lib/http.js'
import { CHAMPS_MODIFIABLES, validerSoumission } from '../_lib/validation.js'

/** Identifiant accepté (UUID ou id court). Jamais de segment `..`. */
const ID_VALIDE = /^[A-Za-z0-9_.-]{4,200}$/

/** Corps maximal d'une modification (sans photo). */
const CORPS_MAX = 100_000

/**
 * Traite une requête portant sur une fiche précise.
 * @param {{sql: (t: string, p?: any[]) => Promise<any[]>, id: string, methode: string, requete: Request}} o
 */
async function traiterFiche({ sql, id, methode: m, requete }) {
  if (m === 'GET') {
    const fiche = await lireFiche(sql, id)
    if (!fiche) return erreur('Fiche introuvable.', 404)
    const { photo: _photo, photo_type: _type, ...reste } = fiche
    return json(reste)
  }

  if (m === 'DELETE') {
    const supprimee = await supprimerFiche(sql, id)
    if (!supprimee) return erreur('Fiche introuvable.', 404)
    return json({ ok: true })
  }

  const corps = await lireJson(requete, CORPS_MAX)
  if (!corps.ok) return erreur(corps.trop ? 'Requête trop volumineuse.' : 'JSON invalide.', 413)
  const brut = corps.valeur
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return erreur('JSON invalide.', 400)

  const actuelle = await lireFiche(sql, id)
  if (!actuelle) return erreur('Fiche introuvable.', 404)

  // La photo n'est pas modifiable par cette route : elle reste inchangée.
  // Une image factice valide satisfait la validation, qui l'exige.
  const { photo: _photoActuelle, ...sansPhoto } = { ...actuelle, ...brut }
  const controle = validerSoumission({ ...sansPhoto, photo: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' }, { vue: true })
  if (controle.ok === false) return json({ erreurs: controle.erreurs }, 422)

  const champs = []
  const valeurs = []
  for (const colonne of CHAMPS_MODIFIABLES) {
    if (!Object.prototype.hasOwnProperty.call(brut, colonne)) continue
    const valeur = controle.membre[colonne]
    champs.push(colonne)
    valeurs.push(Array.isArray(valeur) ? valeur : (valeur ?? null))
  }

  const maj = await modifierFiche(sql, id, champs, valeurs)
  if (!maj) return erreur('Fiche introuvable.', 404)
  const { photo: _photoMaj, photo_type: _typeMaj, ...reste } = maj
  return json(reste)
}

/**
 * GET    /api/membres          → liste des fiches (sans octets photo)
 * GET    /api/membres?id=…     → une fiche complète (sans octets photo)
 * PATCH  /api/membres?id=…     → met à jour les champs autorisés
 * DELETE /api/membres?id=…     → supprime la fiche
 * GET    /api/photo?id=…       → flux binaire de la photo
 *
 * Tout l'identifiant passe par la query : une seule route statique, résolue
 * à l'identique en local (`vercel dev`) et en production.
 * @param {Request} requete
 */
async function handler(requete) {
  const m = methode(requete, ['GET', 'PATCH', 'PUT', 'DELETE'])
  if (!m) return erreur('Méthode non autorisée.', 405)
  const refuse = await exigerAdmin(requete)
  if (refuse) return refuse

  const url = new URL(requete.url)
  const id = url.searchParams.get('id')

  try {
    const { obtenirSql } = await import('../_lib/db.js')
    const sql = obtenirSql()

    if (id) {
      if (!ID_VALIDE.test(id) || id.includes('..')) return erreur('Identifiant invalide.', 400)
      return await traiterFiche({ sql, id, methode: m, requete })
    }

    if (m !== 'GET') return erreur('Identifiant manquant.', 400)
    return json({ membres: await listerFiches(sql) })
  } catch (cause) {
    console.error('[api/membres]', cause)
    return erreur('Écriture impossible.', 500)
  }
}

export default bridge(handler)
