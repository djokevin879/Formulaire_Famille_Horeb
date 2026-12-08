import { beforeEach, describe, expect, it } from 'vitest'
import { brouillonVide } from '../../src/data/modele.js'
import { monterInscription } from '../../src/pages/inscription.js'

const fauxStore = (over = {}) => ({
  brouillon: null,
  async chargerBrouillon() {
    return this.brouillon
  },
  async sauverBrouillon(brouillon) {
    this.brouillon = brouillon
  },
  async effacerBrouillon() {
    this.brouillon = null
  },
  appels: 0,
  async creerMembre(brouillon) {
    this.appels += 1
    return { ...brouillon, id: 'a1', numero: 1, code: 'JADCI-001' }
  },
  ...over,
})

let racine
beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>'
  racine = document.getElementById('app')
})

const attendre = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('parcours public d’inscription', () => {
  it('affiche l’étape 1 et la progression', async () => {
    monterInscription({ racine, store: fauxStore(), onTermine: () => {} })
    await attendre()
    expect(racine.textContent).toContain('Étape 1 sur 4')
    expect(racine.textContent).toContain('Nom de famille')
    expect(racine.textContent).toContain('Numéro WhatsApp')
  })

  it('sépare l’anniversaire en deux champs « Jour » et « Mois »', async () => {
    monterInscription({ racine, store: fauxStore(), onTermine: () => {} })
    await attendre()
    const groupe = [...racine.querySelectorAll('fieldset')].find((f) => f.textContent.includes('Anniversaire'))
    expect(groupe).toBeTruthy()
    const libelles = [...groupe.querySelectorAll('label')].map((label) => label.textContent.trim())
    expect(libelles).toEqual(['Jour*', 'Mois*'])
    expect(groupe.querySelector('select[name="anniversaire_jour"]')).toBeTruthy()
    expect(groupe.querySelector('select[name="anniversaire_mois"]')).toBeTruthy()
  })

  it('bloque l’étape 1 tant que les champs obligatoires sont vides', async () => {
    monterInscription({ racine, store: fauxStore(), onTermine: () => {} })
    await attendre()
    const continuer = [...racine.querySelectorAll('button')].find((bouton) => bouton.textContent.includes('Continuer'))
    continuer.click()
    await attendre()
    expect(racine.textContent).toContain('Étape 1 sur 4')
    expect(racine.textContent).toMatch(/Indique ton nom/i)
  })

  it('reprend un brouillon existant', async () => {
    const store = fauxStore()
    store.brouillon = { ...brouillonVide(), nom: 'Kouassi' }
    monterInscription({ racine, store, onTermine: () => {} })
    await attendre()
    expect(racine.textContent).toMatch(/retrouvé une saisie/i)
  })

  it('affiche le vrai message d’erreur quand l’envoi échoue', async () => {
    const store = fauxStore()
    store.sauverBrouillon = async () => {}
    store.creerMembre = async () => {
      throw new Error('Connexion au serveur impossible. Vérifie ta connexion internet puis réessaie.')
    }
    // Fiche complète et valide, prête à l'envoi.
    store.brouillon = {
      ...brouillonVide(),
      nom: 'Koffi',
      prenoms: 'Aya Bernard',
      sexe: 'F',
      tranche_age: '19-25',
      anniversaire_jour: 12,
      anniversaire_mois: 5,
      whatsapp: '0707070707',
      quartier: 'Air France',
      presence_bouake: 'resident',
      raison_presence: 'etudes',
      situation_matrimoniale: 'celibataire',
      anciennete: '6mois2ans',
      statut_spirituel: ['baptise_eau'],
      departements: ['chorale'],
      situation_pro: 'etudiant',
      niveau_etudes: 'licence',
      frequence: 'regulier',
      activites: ['formations'],
      consentement: true,
      photo: new Blob(['x'], { type: 'image/jpeg' }),
    }
    monterInscription({ racine, store, onTermine: () => {} })
    await attendre()
    await new Promise((r) => setTimeout(r, 10))

    for (let i = 0; i < 4; i += 1) {
      const bouton = [...racine.querySelectorAll('button')].find(
        (b) => b.textContent.includes('Continuer') || b.textContent.includes('Valider mon inscription'),
      )
      bouton?.click()
      await new Promise((r) => setTimeout(r, 10))
    }

    // Le message exact du client API doit être visible, pas un texte générique.
    for (let i = 0; i < 30 && !racine.querySelector('.alerte--erreur'); i += 1) {
      await new Promise((r) => setTimeout(r, 10))
    }
    expect(racine.textContent).toContain('Connexion au serveur impossible')
    expect(racine.querySelector('.alerte--erreur')).toBeTruthy()
    await new Promise((r) => setTimeout(r, 20))
  }, 15000)
})
