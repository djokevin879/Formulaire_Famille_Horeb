import { describe, expect, it } from 'vitest'
import { filtrer, normaliserTexte, trier } from '../../src/lib/recherche.js'

const membre = (over = {}) => ({
  numero: 1,
  code: 'JADCI-001',
  nom: 'Kouassi',
  prenoms: 'Jean',
  quartier: 'Air France',
  whatsapp: '+2250707070707',
  telephone_secondaire: '',
  departements: ['chorale'],
  presence_bouake: 'resident',
  sexe: 'M',
  situation_pro: 'etudiant',
  filiere: 'Droit',
  etablissement: '',
  ...over,
})

describe('normaliserTexte', () => {
  it('ignore accents, casse et espaces multiples', () => {
    expect(normaliserTexte('Élève  à  Bouaké')).toBe('eleve a bouake')
  })
})

describe('filtrer', () => {
  const liste = [
    membre(),
    membre({ numero: 2, code: 'JADCI-002', nom: 'Yao', prenoms: 'Élodie', quartier: 'Koko', departements: ['media'] }),
  ]

  it('trouve par prénom accentué, par quartier, par téléphone et par code', () => {
    expect(filtrer(liste, { recherche: 'elodie' })).toHaveLength(1)
    expect(filtrer(liste, { recherche: 'koko' })).toHaveLength(1)
    expect(filtrer(liste, { recherche: '0707' })).toHaveLength(2)
    expect(filtrer(liste, { recherche: 'JADCI-002' })).toHaveLength(1)
    expect(filtrer(liste, { recherche: 'droit' })).toHaveLength(2)
  })

  it('trouve par libellé de département', () => {
    expect(filtrer(liste, { recherche: 'communication' })).toHaveLength(1)
  })

  it('combine les filtres avec ET', () => {
    const trois = [...liste, membre({ numero: 3, code: 'JADCI-003', sexe: 'F', presence_bouake: 'demenage' })]
    expect(filtrer(trois, { presence: 'demenage' })).toHaveLength(1)
    expect(filtrer(trois, { presence: 'demenage', sexe: 'M' })).toHaveLength(0)
    expect(filtrer(trois, { departement: 'media' })).toHaveLength(1)
  })

  it('renvoie tout quand rien n’est demandé', () => {
    expect(filtrer(liste, {})).toHaveLength(2)
  })
})

describe('trier', () => {
  const liste = [
    membre({ numero: 3, nom: 'Zadi' }),
    membre({ numero: 1, nom: 'Kouassi' }),
    membre({ numero: 2, nom: 'Éboué' }),
  ]

  it('trie par numéro croissant', () => {
    expect(trier(liste, 'numero').map((m) => m.numero)).toEqual([1, 2, 3])
  })

  it('trie par nom en ignorant les accents', () => {
    expect(trier(liste, 'alpha').map((m) => m.nom)).toEqual(['Éboué', 'Kouassi', 'Zadi'])
  })

  it('ne mute pas l’entrée', () => {
    trier(liste, 'numero')
    expect(liste.map((m) => m.numero)).toEqual([3, 1, 2])
  })

  it('départage deux noms identiques par le prénom', () => {
    const jumeaux = [
      membre({ numero: 1, nom: 'Kouassi', prenoms: 'Zoé' }),
      membre({ numero: 2, nom: 'Kouassi', prenoms: 'Alain' }),
    ]
    expect(trier(jumeaux, 'alpha').map((m) => m.prenoms)).toEqual(['Alain', 'Zoé'])
  })
})
