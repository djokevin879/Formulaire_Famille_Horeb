import { describe, expect, it } from 'vitest'
import { COLONNES, construireLignes, texteCellule } from '../../src/lib/excel.js'

const membre = {
  numero: 7,
  code: 'JADCI-007',
  nom: 'Kouassi',
  prenoms: 'Jean',
  sexe: 'M',
  tranche_age: '19-25',
  anniversaire_jour: 14,
  anniversaire_mois: 3,
  whatsapp: '+2250707070707',
  telephone_secondaire: '',
  quartier: 'Air France',
  presence_bouake: 'demenage',
  presence_precision: 'Abidjan',
  raison_presence: 'autre',
  raison_precision: 'Mission',
  situation_matrimoniale: 'celibataire',
  anciennete: 'plus2ans',
  statut_spirituel: ['baptise_eau', 'baptise_esprit'],
  departements: ['chorale', 'media'],
  poste_bureau: true,
  poste_bureau_precision: 'Trésorier',
  situation_pro: 'etudiant',
  niveau_etudes: 'licence',
  filiere: 'Droit',
  etablissement: 'UAO',
  competences: ['informatique'],
  competence_autre: '',
  frequence: 'regulier',
  activites: ['sorties'],
  activite_autre: '',
  suggestion: 'a'.repeat(1200),
  photo: null,
}

const indice = (cle) => COLONNES.findIndex((colonne) => colonne.cle === cle)

describe('colonnes et lignes Excel', () => {
  it('définit 25 colonnes dans l’ordre', () => {
    expect(COLONNES).toHaveLength(25)
    expect(COLONNES[0].cle).toBe('numero')
    expect(COLONNES[24].cle).toBe('suggestion')
  })

  it('produit une ligne par membre, dans l’ordre des colonnes', () => {
    const lignes = construireLignes([membre, { ...membre, numero: 8 }])
    expect(lignes).toHaveLength(2)
    expect(lignes[0]).toHaveLength(25)
    expect(lignes[0][0]).toBe('7')
    expect(lignes[1][0]).toBe('8')
  })

  it('fusionne les précisions dans leur cellule', () => {
    const [ligne] = construireLignes([membre])
    expect(ligne[indice('presence')]).toMatch(/déménagé définitivement de Bouaké.*Abidjan/i)
    expect(ligne[indice('raison')]).toMatch(/Autre.*Mission/i)
    expect(ligne[indice('poste_bureau')]).toMatch(/Oui.*Trésorier/i)
  })

  it('traduit les énumérations en libellés lisibles', () => {
    const [ligne] = construireLignes([membre])
    expect(ligne[indice('sexe')]).toBe('Masculin')
    expect(ligne[indice('departements')]).toMatch(/Chorale.*Média/)
    expect(ligne[indice('statut_spirituel')]).toMatch(/Baptisé.*eau.*Saint-Esprit/i)
    expect(ligne[indice('competences')]).toMatch(/Informatique/i)
  })

  it('tronque le texte libre et laisse la photo vide', () => {
    const [ligne] = construireLignes([membre])
    expect(ligne[indice('suggestion')]).toHaveLength(1000)
    expect(ligne[indice('photo')]).toBeNull()
  })

  it('renvoie une chaîne vide pour une clé inconnue', () => {
    expect(texteCellule(membre, 'inconnue')).toBe('')
  })
})
