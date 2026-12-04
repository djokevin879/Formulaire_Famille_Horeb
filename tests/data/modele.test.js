import { describe, expect, it } from 'vitest'
import { brouillonVide, normaliser, SUGGESTION_MAX, valider } from '../../src/data/modele.js'

const ficheValide = () => ({
  ...brouillonVide(),
  photo: new Blob(['x'], { type: 'image/jpeg' }),
  nom: 'Kouassi',
  prenoms: 'Jean',
  sexe: 'M',
  tranche_age: '19-25',
  anniversaire_jour: 14,
  anniversaire_mois: 3,
  whatsapp: '0707070707',
  quartier: 'Air France',
  presence_bouake: 'resident',
  raison_presence: 'etudes',
  situation_matrimoniale: 'celibataire',
  anciennete: 'plus2ans',
  statut_spirituel: ['baptise_eau'],
  departements: ['chorale'],
  poste_bureau: false,
  situation_pro: 'etudiant',
  niveau_etudes: 'licence',
  frequence: 'regulier',
  consentement: true,
})

describe('valider', () => {
  it('accepte une fiche complète', () => {
    expect(valider(ficheValide())).toEqual({ valide: true, erreurs: {} })
  })

  it('liste ce qui manque sur une fiche vide', () => {
    const { valide, erreurs } = valider(brouillonVide())
    expect(valide).toBe(false)
    for (const champ of ['nom', 'prenoms', 'sexe', 'tranche_age', 'anniversaire_jour', 'whatsapp', 'quartier', 'departements', 'photo', 'consentement']) {
      expect(erreurs[champ], champ).toBeTruthy()
    }
  })

  it('exige une précision quand Déménagé est choisi', () => {
    const r = valider({ ...ficheValide(), presence_bouake: 'demenage' })
    expect(r.valide).toBe(false)
    expect(r.erreurs.presence_precision).toMatch(/précis/i)
    expect(valider({ ...ficheValide(), presence_bouake: 'demenage', presence_precision: 'Abidjan' }).valide).toBe(true)
  })

  it('exige une précision pour « Autre » à la raison de présence', () => {
    const r = valider({ ...ficheValide(), raison_presence: 'autre' })
    expect(r.erreurs.raison_precision).toBeTruthy()
  })

  it('rend « Aucun département » exclusif', () => {
    const r = valider({ ...ficheValide(), departements: ['aucun', 'chorale'] })
    expect(r.valide).toBe(false)
    expect(r.erreurs.departements).toBeTruthy()
    expect(valider({ ...ficheValide(), departements: ['aucun'] }).valide).toBe(true)
  })

  it('exige une photo et le consentement', () => {
    const r = valider({ ...ficheValide(), photo: null, consentement: false })
    expect(r.erreurs.photo).toBeTruthy()
    expect(r.erreurs.consentement).toBeTruthy()
  })

  it('refuse un texte libre trop long', () => {
    const r = valider({ ...ficheValide(), suggestion: 'a'.repeat(SUGGESTION_MAX + 1) })
    expect(r.erreurs.suggestion).toBeTruthy()
    expect(valider({ ...ficheValide(), suggestion: 'a'.repeat(SUGGESTION_MAX) }).valide).toBe(true)
  })

  it('exige la précision d’un « Autre » dans les compétences et activités', () => {
    const r = valider({ ...ficheValide(), competences: ['autre'], activites: ['autre'] })
    expect(r.erreurs.competence_autre).toBeTruthy()
    expect(r.erreurs.activite_autre).toBeTruthy()
  })

  it('refuse un anniversaire impossible', () => {
    expect(valider({ ...ficheValide(), anniversaire_jour: 32 }).erreurs.anniversaire_jour).toBeTruthy()
    expect(valider({ ...ficheValide(), anniversaire_mois: 13 }).erreurs.anniversaire_mois).toBeTruthy()
  })
})

describe('normaliser', () => {
  it('nettoie les espaces et le téléphone', () => {
    const n = normaliser({ ...ficheValide(), nom: '  Kouassi ', prenoms: '  Jean   Paul ', whatsapp: '07 07 07 07 07' })
    expect(n.nom).toBe('Kouassi')
    expect(n.prenoms).toBe('Jean Paul')
    expect(n.whatsapp).toBe('+2250707070707')
  })

  it('dédoublonne les choix multiples', () => {
    const n = normaliser({ ...ficheValide(), departements: ['chorale', 'chorale', 'media'] })
    expect(n.departements).toEqual(['chorale', 'media'])
  })
})
