import { DEPARTEMENTS, libelle } from '../data/referentiels.js'

const COLLATEUR = new Intl.Collator('fr', { sensitivity: 'base', numeric: true })

/**
 * Minuscules, sans accent, sans ponctuation, espaces réduits.
 * @param {string} texte
 */
export function normaliserTexte(texte) {
  return String(texte ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim()
}

/** Le texte cherché apparaît-il dans l'un des champs interrogeables ? */
/** @param {Record<string, any>} membre @param {string} requete */
function correspond(membre, requete) {
  if (!requete) return true
  const champs = [
    membre.nom,
    membre.prenoms,
    membre.code,
    membre.quartier,
    membre.filiere,
    membre.etablissement,
    membre.whatsapp,
    membre.telephone_secondaire,
    ...(membre.departements ?? []).map((v) => libelle(DEPARTEMENTS, v)),
    ...(membre.departements ?? []),
  ]
  return champs.some((champ) => normaliserTexte(champ).includes(requete))
}

/**
 * Filtre la liste. Chaque critère absent (null / '') n'est pas appliqué.
 * @param {Record<string, any>[]} membres
 * @param {{recherche?: string, departement?: string|null, presence?: string|null, sexe?: string|null, situationPro?: string|null}} criteres
 */
export function filtrer(membres, criteres = {}) {
  const recherche = normaliserTexte(criteres.recherche ?? '')
  const { departement = null, presence = null, sexe = null, situationPro = null } = criteres

  return membres.filter((membre) => {
    if (!correspond(membre, recherche)) return false
    if (departement && !(membre.departements ?? []).includes(departement)) return false
    if (presence && membre.presence_bouake !== presence) return false
    if (sexe && membre.sexe !== sexe) return false
    if (situationPro && membre.situation_pro !== situationPro) return false
    return true
  })
}

/**
 * Renvoie une copie triée : par numéro, ou alphabétiquement par nom puis prénom.
 * @param {Record<string, any>[]} membres
 * @param {string} [tri]
 */
export function trier(membres, tri = 'numero') {
  const copie = [...membres]
  if (tri === 'alpha') {
    return copie.sort(
      (a, b) => COLLATEUR.compare(a.nom ?? '', b.nom ?? '') || COLLATEUR.compare(a.prenoms ?? '', b.prenoms ?? ''),
    )
  }
  return copie.sort((a, b) => (a.numero ?? 0) - (b.numero ?? 0))
}
