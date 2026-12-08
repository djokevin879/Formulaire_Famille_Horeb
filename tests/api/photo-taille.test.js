import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Régression : une photo prise au téléphone (grande résolution) était refusée
 * avec « Champ « photo » trop long. » parce que `validerSoumission` appliquait
 * la limite de TEXTE_MAX (chars) à la data URL base64 de la photo.
 *
 * La photo doit être jugée sur sa taille BINAIRE réelle (octets), pas sur la
 * longueur de sa chaîne base64.
 */

const { validerSoumission, analyserPhoto, PHOTO_MAX_OCTETS } = await import('../../api/_lib/validation.js')

const brouillon = (photo) => ({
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
  poste_bureau: false,
  situation_pro: 'etudiant',
  niveau_etudes: 'licence',
  frequence: 'regulier',
  activites: ['formations'],
  consentement: true,
  photo,
})

/** Data URL JPEG d'environ `octets` octets (contenu factice mais taille réelle). */
const dataUrlJpeg = (octets) =>
  `data:image/jpeg;base64,${Buffer.alloc(octets, 0x41).toString('base64')}`

beforeEach(() => {
  vi.useRealTimers()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('photo — taille binaire et non longueur base64', () => {
  it('accepte une photo de 250 Ko dont la data URL fait ~333 000 caractères', () => {
    const photo = dataUrlJpeg(250_000)
    // Preuve du bug : la chaîne dépasse très largement TEXTE_MAX (2000).
    expect(photo.length).toBeGreaterThan(300_000)

    const resultat = validerSoumission(brouillon(photo))
    expect(resultat.ok).toBe(true)
    if (resultat.ok) {
      expect(resultat.photo.buffer.length).toBe(250_000)
      expect(resultat.photo.type).toBe('image/jpeg')
    }
  })

  it('accepte une photo de grande résolution sous le plafond (≈3,9 Mo)', () => {
    const resultat = validerSoumission(brouillon(dataUrlJpeg(3_900_000)))
    expect(resultat.ok).toBe(true)
  })

  it('refuse une photo qui dépasse réellement le plafond, avec un message de taille', () => {
    const resultat = validerSoumission(brouillon(dataUrlJpeg(PHOTO_MAX_OCTETS + 1)))
    expect(resultat.ok).toBe(false)
    if (resultat.ok === false) {
      expect(resultat.erreurs.some((e) => /trop lourde/i.test(e))).toBe(true)
      expect(resultat.erreurs.some((e) => /« photo » trop long/i.test(e))).toBe(false)
    }
  })

  it('analyse correctement les causes de refus', () => {
    /** @param {any} r */
    const raison = (r) => (r.ok === false ? r.raison : 'accepte')
    expect(raison(analyserPhoto(undefined))).toBe('absente')
    expect(raison(analyserPhoto('data:image/svg+xml;base64,PHN2Zy8+'))).toBe('format')
    expect(raison(analyserPhoto(dataUrlJpeg(PHOTO_MAX_OCTETS + 1)))).toBe('taille')
    expect(raison(analyserPhoto(dataUrlJpeg(1000)))).toBe('accepte')
  })

  it('ne confond pas un champ texte trop long avec la photo', () => {
    const photo = dataUrlJpeg(250_000)
    const resultat = validerSoumission({ ...brouillon(photo), suggestion: 'x'.repeat(5000) })
    expect(resultat.ok).toBe(false)
    if (resultat.ok === false) {
      expect(resultat.erreurs.some((e) => /suggestion/i.test(e))).toBe(true)
    }
  })
})
