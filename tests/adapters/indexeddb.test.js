import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { creerStoreIndexedDB } from '../../src/data/adapters/indexeddb.js'
import { brouillonVide } from '../../src/data/modele.js'

let compteur = 0
let store

beforeEach(async () => {
  compteur += 1
  store = creerStoreIndexedDB({ nomBase: `test-jconnect-${compteur}` })
  await store.init()
})

const fiche = (nom = 'Kouassi') => ({
  ...brouillonVide(),
  nom,
  prenoms: 'Jean',
  sexe: 'M',
  whatsapp: '0707070707',
  quartier: 'Air France',
})

describe('IndexedDB — création et numérotation', () => {
  it('attribue JADCI-001 puis JADCI-002', async () => {
    const a = await store.creerMembre(fiche())
    const b = await store.creerMembre(fiche('Yao'))
    expect(a.code).toBe('JADCI-001')
    expect(b.code).toBe('JADCI-002')
    expect(await store.compterMembres()).toBe(2)
  })

  it('ne réutilise pas un numéro après suppression', async () => {
    const a = await store.creerMembre(fiche())
    await store.supprimerMembre(a.id)
    const b = await store.creerMembre(fiche())
    expect(b.code).toBe('JADCI-002')
  })

  it('ne crée pas de doublon quand trois créations partent ensemble', async () => {
    const [a, b, c] = await Promise.all([
      store.creerMembre(fiche()),
      store.creerMembre(fiche()),
      store.creerMembre(fiche()),
    ])
    const numeros = [a.numero, b.numero, c.numero].sort((x, y) => x - y)
    expect(numeros).toEqual([1, 2, 3])
  })
})

describe('IndexedDB — édition, suppression, réglages et brouillon', () => {
  it('modifie une fiche et met à jour maj_le', async () => {
    const a = await store.creerMembre(fiche())
    await new Promise((resolve) => setTimeout(resolve, 5))
    const b = await store.modifierMembre(a.id, { quartier: 'Koko' })
    expect(b.quartier).toBe('Koko')
    expect(b.code).toBe('JADCI-001')
    expect(b.maj_le > a.maj_le).toBe(true)
  })

  it('supprime réellement la fiche', async () => {
    const a = await store.creerMembre(fiche())
    await store.supprimerMembre(a.id)
    expect(await store.obtenirMembre(a.id)).toBeNull()
  })

  it('garde les réglages entre deux écritures', async () => {
    await store.ecrireReglages({ departements: ['chorale'] })
    const reglages = await store.lireReglages()
    expect(reglages.departements).toEqual(['chorale'])
  })

  it('conserve un brouillon puis l’efface', async () => {
    await store.sauverBrouillon({ ...brouillonVide(), nom: 'Jean' })
    expect((await store.chargerBrouillon()).nom).toBe('Jean')
    await store.effacerBrouillon()
    expect(await store.chargerBrouillon()).toBeNull()
  })
})

describe('IndexedDB — export et import', () => {
  it('exporte puis réimporte les fiches', async () => {
    await store.creerMembre(fiche('Kouassi'))
    await store.creerMembre(fiche('Yao'))
    const paquet = await store.exporterTout()
    expect(paquet.membres).toHaveLength(2)

    await store.importerTout({ version: 1, membres: [] }, { mode: 'remplacer' })
    expect(await store.compterMembres()).toBe(0)

    const resultat = await store.importerTout(paquet, { mode: 'remplacer' })
    expect(resultat.total).toBe(2)
    const liste = await store.listerMembres()
    expect(liste.map((m) => m.code)).toEqual(['JADCI-001', 'JADCI-002'])
  })

  it('fusionne sans écraser une fiche locale plus récente', async () => {
    const local = await store.creerMembre(fiche('Ancien'))
    const paquet = {
      version: 1,
      membres: [
        {
          ...local,
          nom: 'Importé',
          maj_le: '2000-01-01T00:00:00.000Z',
        },
      ],
    }
    const resultat = await store.importerTout(paquet, { mode: 'fusionner' })
    expect(resultat.conflits).toBe(1)
    expect((await store.obtenirMembre(local.id)).nom).toBe('Ancien')
  })
})
