/**
 * Vérification réelle de la base Neon.
 *
 * Usage : node scripts/verifier-neon.mjs
 * Lit DATABASE_URL dans l'environnement (jamais dans un fichier).
 * Crée le schéma si besoin, insère une fiche de test, la relit, la modifie
 * et la supprime. Sort en code 1 en cas de problème.
 */

import { readFileSync } from 'node:fs'
import { Client } from 'pg'

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL manquante.')
  process.exit(1)
}

const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } })

const ok = (message) => console.log(`  OK  ${message}`)
const echec = (message) => {
  console.error(`KO    ${message}`)
  process.exitCode = 1
}

try {
  await client.connect()
  ok('connexion établie')

  const version = await client.query('SELECT version() AS v')
  ok(version.rows[0].v.split(',')[0])

  // 1. Schéma
  const sql = readFileSync(new URL('../docs/neon-schema.sql', import.meta.url), 'utf8')
  await client.query(sql)
  ok('schéma appliqué (idempotent)')

  const colonnes = await client.query(
    `SELECT column_name, data_type FROM information_schema.columns
      WHERE table_name = 'membres' ORDER BY ordinal_position`,
  )
  ok(`${colonnes.rows.length} colonnes présentes dans « membres »`)

  // 2. Insertion
  const id = crypto.randomUUID()
  const envoi = {
    id,
    nom: 'Test',
    prenoms: 'Vérification Neon',
    sexe: 'F',
    tranche_age: '19-25',
    anniversaire_jour: 1,
    anniversaire_mois: 1,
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
    consentement_version: '2026-12-05',
    cree_le: new Date().toISOString(),
    maj_le: new Date().toISOString(),
  }
  const photo = Buffer.from('photo-de-test')
  const champs = Object.keys(envoi)
  const marqueurs = champs.map((_, i) => `$${i + 1}`)

  const insere = await client.query(
    `INSERT INTO membres (${champs.join(', ')}, photo, photo_type)
     VALUES (${marqueurs.join(', ')}, $${champs.length + 1}, $${champs.length + 2})
     RETURNING numero, code`,
    [...Object.values(envoi), `\\x${photo.toString('hex')}`, 'image/jpeg'],
  )
  ok(`insertion → numero=${insere.rows[0].numero} code=${insere.rows[0].code}`)

  // 3. Lecture + photo
  const lu = await client.query('SELECT code, a_photo FROM (SELECT code, (photo IS NOT NULL) AS a_photo FROM membres WHERE id = $1) t', [id])
  ok(`fiche relue : ${lu.rows[0].code}, photo=${lu.rows[0].a_photo}`)

  const photoLue = await client.query('SELECT photo, photo_type FROM membres WHERE id = $1', [id])
  const octets = Buffer.from(photoLue.rows[0].photo, 'hex')
  ok(`photo relue (${octets.length} octets, ${photoLue.rows[0].photo_type})`)

  // 4. Modification limitée
  const maj = await client.query(
    'UPDATE membres SET quartier = $1, maj_le = now() WHERE id = $2 RETURNING quartier',
    ['Air France', id],
  )
  ok(`modification → quartier=${maj.rows[0].quartier}`)

  // 5. Suppression
  await client.query('DELETE FROM membres WHERE id = $1', [id])
  const reste = await client.query('SELECT count(*)::int AS n FROM membres WHERE id = $1', [id])
  ok(`suppression → lignes restantes : ${reste.rows[0].n}`)

  const total = await client.query('SELECT count(*)::int AS n FROM membres')
  console.log(`\nTotal de fiches en base : ${total.rows[0].n}`)
} catch (erreur) {
  echec(erreur.message)
  if (erreur.code) console.error(`      code SQL : ${erreur.code}`)
} finally {
  await client.end().catch(() => {})
}
