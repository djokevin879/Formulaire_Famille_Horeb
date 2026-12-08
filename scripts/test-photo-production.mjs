/**
 * Vérifie en production qu'une photo volumineuse (simulant une photo prise)
 * est acceptée, et qu'une photo hors plafond reçoit un message de TAILLE clair.
 * Usage : node scripts/test-photo-production.mjs
 */

const BASE = process.env.BASE_URL ?? 'https://famille-horeb-formulaire.vercel.app'

const base = (photo) => ({
  nom: 'Test',
  prenoms: 'Photo Production',
  sexe: 'F',
  tranche_age: '19-25',
  anniversaire_jour: 1,
  anniversaire_mois: 6,
  whatsapp: '0707070707',
  quartier: 'Belleville',
  presence_bouake: 'resident',
  raison_presence: 'etudes',
  situation_matrimoniale: 'celibataire',
  anciennete: '6mois2ans',
  statut_spirituel: ['baptise_eau'],
  departements: ['chorale'],
  poste_bureau: false,
  situation_pro: 'etudiant',
  niveau_etudes: 'licence',
  frequence: 'regulier',
  activites: ['formations'],
  consentement: true,
  photo,
})

const dataUrl = (octets) => `data:image/jpeg;base64,${Buffer.alloc(octets, 0x42).toString('base64')}`

const envoyer = async (fiche, etiquette) => {
  const r = await fetch(`${BASE}/api/inscription`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(fiche),
  })
  const corps = await r.json().catch(() => null)
  console.log(`${etiquette} → ${r.status} ${JSON.stringify(corps).slice(0, 160)}`)
  return { statut: r.status, corps }
}

// 1. Photo « prise » volumineuse : 1,5 Mo binaires (~2 Mo en base64).
const grosse = await envoyer(base(dataUrl(1_500_000)), 'photo 1,5 Mo')
if (grosse.statut === 201) console.log('  code attribué :', grosse.corps?.code)

// 2. Photo au-delà du plafond serveur (5 Mo binaires).
const trop = await envoyer(base(dataUrl(5_000_000)), 'photo 5 Mo (hors plafond)')
if (trop.statut === 422) {
  const messages = Array.isArray(trop.corps?.erreurs) ? trop.corps.erreurs : []
  const taille = messages.find((m) => /trop lourde/i.test(m))
  const fauxPositif = messages.find((m) => /champ .* trop long/i.test(m))
  console.log('  message de taille :', taille ?? 'ABSENT')
  console.log('  faux positif "champ trop long" :', fauxPositif ?? 'aucun')
}
