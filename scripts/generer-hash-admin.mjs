#!/usr/bin/env node
/**
 * Génère les valeurs à mettre dans VITE_ADMIN_SEL / VITE_ADMIN_HASH.
 *
 * Usage : node scripts/generer-hash-admin.mjs "ma-phrase-secrete-longue"
 * (sans argument : une phrase aléatoire solide est générée et affichée).
 *
 * Paramètres identiques à src/lib/verrou.js : PBKDF2-SHA256, 150 000
 * itérations, 256 bits, sel aléatoire de 16 octets encodé en base64.
 */

import { pbkdf2Sync, randomBytes } from 'node:crypto'

const ITERATIONS = 150_000
const LONGUEUR_CLE = 32

const phrase =
  process.argv[2] ??
  `${randomBytes(12).toString('base64url')}-${randomBytes(12).toString('base64url')}`

if (!phrase || phrase.length < 12) {
  console.error('La phrase secrète doit contenir au moins 12 caractères.')
  process.exit(1)
}

const sel = randomBytes(16).toString('base64')
const hash = pbkdf2Sync(phrase, Buffer.from(sel, 'base64'), ITERATIONS, LONGUEUR_CLE, 'sha256').toString(
  'base64',
)

console.log('Garde la phrase secrète PRIVÉE (elle ne va jamais dans le dépôt) :')
console.log(`PHRASE SECRÈTE = ${phrase}`)
console.log('')
console.log('À copier dans .env.local et dans Vercel (Production + Preview) :')
console.log(`VITE_ADMIN_SEL=${sel}`)
console.log(`VITE_ADMIN_HASH=${hash}`)
