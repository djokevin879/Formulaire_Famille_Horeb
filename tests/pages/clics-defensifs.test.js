import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const lire = (chemin) => readFileSync(resolve(process.cwd(), chemin), 'utf8')

const ACCES_CLIQUES = ['e.currentTarget', 'event.currentTarget', 'evt.currentTarget', 'evenement.currentTarget']

/**
 * Garde-fou : un gestionnaire qui lit `currentTarget` sans recevoir l'événement
 * provoque un `TypeError` — et un rendu qui échoue laisse une page blanche.
 */
describe('gestionnaires de clic — pas de currentTarget sur un événement absent', () => {
  const fichiers = [
    'src/pages/admin-login.js',
    'src/pages/admin-liste.js',
    'src/pages/admin-fiche.js',
    'src/pages/admin-reglages.js',
    'src/pages/ecran-rappel.js',
  ]

  for (const fichier of fichiers) {
    it(`${fichier} ne lit pas currentTarget d’un événement non reçu`, () => {
      const source = lire(fichier)
      for (const motif of ACCES_CLIQUES) expect(source).not.toContain(motif)
    })
  }
})
