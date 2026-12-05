/**
 * Adaptateur serveur (Neon via `/api`).
 *
 * Les fiches vivent désormais dans PostgreSQL, pas dans le navigateur : tous
 * les jeunes d'appareils différents apparaissent dans un seul annuaire.
 *
 * Les réglages (verrou local, code de secours) et le brouillon du formulaire
 * restent dans IndexedDB — ils sont propres à l'appareil.
 */

import { blobVersDataUrl } from '../../lib/image.js'
import { construirePaquet, validerPaquet } from '../../lib/sauvegarde.js'
import { chargerPhoto, creerFiche, lireFiche, listerFiches, MIGRATION_CLE, modifierFiche, supprimerFiche } from './api-client.js'
import { creerStoreIndexedDB } from './indexeddb.js'

/**
 * @param {{local?: ReturnType<typeof creerStoreIndexedDB>, fetchImpl?: typeof fetch}} [options]
 */
export function creerStoreApi({ local = creerStoreIndexedDB() } = {}) {
  let migrationTentee = false

  /** Envoie une fiche locale vers le serveur, si elle possède une photo. */
  async function migrerFiche(fiche) {
    if (!fiche.photo) return false
    const dataUrl = await blobVersDataUrl(fiche.photo)
    if (!dataUrl) return false
    const { photo: _photo, ...reste } = fiche
    const reponse = await fetch('/api/inscription', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...reste, photo: dataUrl }),
    })
    return reponse.ok
  }

  /**
   * Migration unique : les fiches déjà saisies dans ce navigateur partent vers
   * le serveur au premier accès administrateur.
   *
   * Les fiches locales sont CONSERVÉES : si l'envoi réseau échoue en cours de
   * route, rien n'est perdu et la migration repart au rechargement suivant.
   */
  async function migrerLocales() {
    if (migrationTentee) return { migrees: 0 }
    migrationTentee = true
    try {
      const locaux = await local.listerMembres()
      const dejaMigrees = new Set(JSON.parse(localStorage.getItem(MIGRATION_CLE) ?? '[]'))
      let migrees = 0
      const faites = new Set(dejaMigrees)
      for (const fiche of locaux) {
        const cle = fiche.id || fiche.code
        if (!cle || dejaMigrees.has(cle)) continue
        try {
          if (await migrerFiche(fiche)) {
            faites.add(cle)
            migrees += 1
          }
        } catch (_) {
          /* rejoué au prochain chargement */
        }
      }
      try {
        localStorage.setItem(MIGRATION_CLE, JSON.stringify([...faites]))
      } catch (_) {
        /* stockage indisponible : la migration sera rejouée */
      }
      return { migrees }
    } catch (_) {
      return { migrees: 0 }
    }
  }

  const mapper = (fiche) =>
    fiche
      ? {
          ...fiche,
          numero: Number(fiche.numero) || 0,
          consentement_le: fiche.consentement_le ?? '',
          poste_bureau: Boolean(fiche.poste_bureau),
          statut_spirituel: Array.isArray(fiche.statut_spirituel) ? fiche.statut_spirituel : [],
          departements: Array.isArray(fiche.departements) ? fiche.departements : [],
          competences: Array.isArray(fiche.competences) ? fiche.competences : [],
          activites: Array.isArray(fiche.activites) ? fiche.activites : [],
        }
      : null

  async function avecPhoto(fiche) {
    const normalisee = mapper(fiche)
    if (!normalisee) return null
    return { ...normalisee, photo: normalisee.a_photo ? await chargerPhoto(normalisee.id) : null }
  }

  return {
    async init() {
      return local.init()
    },

    async listerMembres() {
      await migrerLocales()
      const fiches = await listerFiches()
      return Promise.all(fiches.map(avecPhoto))
    },

    async compterMembres() {
      return (await listerFiches()).length
    },

    async obtenirMembre(id) {
      return lireFiche(id)
    },

    /**
     * Enregistre une nouvelle fiche côté serveur.
     * @param {Record<string, any>} brouillonNormalise
     */
    async creerMembre(brouillonNormalise) {
      const { numero, code } = await creerFiche(brouillonNormalise, brouillonNormalise.photo ?? null)
      return { ...brouillonNormalise, numero, code }
    },

    async modifierMembre(id, champs) {
      const { photo: _photo, ...reste } = champs ?? {}
      const maj = await modifierFiche(id, reste)
      return avecPhoto(maj)
    },

    async supprimerMembre(id) {
      return supprimerFiche(id)
    },

    /** Réglages locaux : verrou, code de secours. */
    async lireReglages() {
      return local.lireReglages()
    },

    async ecrireReglages(patch) {
      return local.ecrireReglages(patch)
    },

    /** Export complet (fiches serveur + photos en data URL). */
    async exporterTout() {
      const brutes = await listerFiches()
      const membres = await Promise.all(
        brutes.map(async (fiche) => ({
          ...fiche,
          photo: fiche.photo ? await blobVersDataUrl(fiche.photo) : null,
        })),
      )
      return construirePaquet({ membres, reglages: await local.lireReglages() })
    },

    /**
     * Restauration : chaque fiche du fichier est renvoyée au serveur.
     * Aucun écrasement de masse : les doublons de code sont conservés tels quels.
     * @param {{membres?: Record<string, any>[]}} paquet
     */
    async importerTout(paquet) {
      const controle = validerPaquet(paquet)
      if (!controle.ok) throw new Error(controle.erreurs.join(' '))
      /** @type {Array<{code: string, [cle: string]: any}>} */
      const importes = await Promise.all(
        (paquet.membres ?? []).map(async (fiche) => ({
          ...fiche,
          code: String(fiche.code ?? ''),
          photo: fiche.photo ? await blobVersDataUrl(fiche.photo) : null,
        })),
      )

      let ajoutes = 0
      let echecs = 0
      const existants = new Set((await listerFiches()).map((fiche) => String(fiche.code ?? '')))
      for (const fiche of importes) {
        if (fiche.code && existants.has(fiche.code)) continue
        try {
          const { photo, ...reste } = fiche
          const reponse = await fetch('/api/inscription', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ ...reste, photo }),
          })
          if (reponse.ok) ajoutes += 1
          else echecs += 1
        } catch (_) {
          echecs += 1
        }
      }
      return { mode: 'fusionner', total: importes.length, ajoutes, misAJour: 0, conflits: echecs }
    },

    /** Brouillon local. */
    async sauverBrouillon(brouillon) {
      return local.sauverBrouillon(brouillon)
    },
    async chargerBrouillon() {
      return local.chargerBrouillon()
    },
    async effacerBrouillon() {
      return local.effacerBrouillon()
    },

    /**
     * Efface uniquement les données de CE navigateur (verrou, brouillon,
     * fiches locales migrées). Les fiches du serveur ne sont jamais touchées.
     */
    async effacerTout() {
      return local.effacerTout()
    },
  }
}
