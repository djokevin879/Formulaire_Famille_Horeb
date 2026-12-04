import { formaterCode } from '../../format.js'
import { construireMembre, identifiantAleatoire, idSeur, normaliser } from '../modele.js'

const MAGASINS = {
  membres: { keyPath: 'id' },
  meta: { keyPath: 'cle' },
  brouillon: { keyPath: 'id' },
}

const promesse = (requete) =>
  new Promise((resolve, reject) => {
    requete.onsuccess = () => resolve(requete.result)
    requete.onerror = () => reject(requete.error)
  })

/**
 * Adaptateur IndexedDB (mode atelier).
 * Aucune dépendance de test : `fake-indexeddb/auto` doit être importé par le
 * fichier de test, jamais par ce module de production.
 */
function creerStoreIndexedDB({ nomBase = 'jconnect', fabrique = globalThis.indexedDB } = {}) {
  let db = null

  async function init() {
    if (db) return db
    db = await new Promise((resolve, reject) => {
      const requete = fabrique.open(nomBase, 1)
      requete.onupgradeneeded = () => {
        const base = requete.result
        if (!base.objectStoreNames.contains('membres')) {
          const membres = base.createObjectStore('membres', MAGASINS.membres)
          membres.createIndex('numero', 'numero', { unique: true })
        }
        if (!base.objectStoreNames.contains('meta')) base.createObjectStore('meta', MAGASINS.meta)
        if (!base.objectStoreNames.contains('brouillon')) base.createObjectStore('brouillon', MAGASINS.brouillon)
      }
      requete.onsuccess = () => resolve(requete.result)
      requete.onerror = () => reject(requete.error)
      requete.onblocked = () => reject(new Error('IndexedDB est bloquée par un autre onglet.'))
    })
    return db
  }

  function lire(magasin, cle) {
    return db.transaction(magasin, 'readonly').objectStore(magasin).get(cle)
  }

  return {
    async init() {
      return init()
    },

    async listerMembres() {
      await init()
      const liste = await promesse(db.transaction('membres', 'readonly').objectStore('membres').getAll())
      return liste.sort((a, b) => (a.numero ?? 0) - (b.numero ?? 0))
    },

    async compterMembres() {
      await init()
      return promesse(db.transaction('membres', 'readonly').objectStore('membres').count())
    },

    async obtenirMembre(id) {
      await init()
      return (await promesse(lire('membres', id))) ?? null
    },

    /**
     * Attribue le numéro et insère la fiche dans une seule transaction
     * `readwrite` couvrant `membres` et `meta` : deux créations simultanées
     * obtiennent deux numéros distincts.
     */
    async creerMembre(brouillon) {
      await init()
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['membres', 'meta'], 'readwrite')
        const membres = tx.objectStore('membres')
        const meta = tx.objectStore('meta')
        let cree = null

        meta.get('prochain_numero').onsuccess = (evenement) => {
          const enregistrement = evenement.target.result
          const numero = enregistrement ? Number(enregistrement.valeur) : 1
          cree = construireMembre(brouillon, { numero })
          membres.add(cree)
          meta.put({ cle: 'prochain_numero', valeur: numero + 1 })
        }

        tx.oncomplete = () => resolve(cree)
        tx.onerror = () => reject(tx.error ?? new Error('Écriture impossible.'))
        tx.onabort = () => reject(tx.error ?? new Error('Écriture annulée.'))
      })
    },

    async modifierMembre(id, champs) {
      await init()
      return new Promise((resolve, reject) => {
        const tx = db.transaction('membres', 'readwrite')
        const magasin = tx.objectStore('membres')
        let resultat = null

        magasin.get(id).onsuccess = (evenement) => {
          const actuel = evenement.target.result
          if (!actuel) return
          const fusion = normaliser({
            ...actuel,
            ...champs,
            id: actuel.id,
            numero: actuel.numero,
            code: actuel.code,
            cree_le: actuel.cree_le,
          })
          resultat = { ...fusion, maj_le: new Date().toISOString() }
          magasin.put(resultat)
        }

        tx.oncomplete = () => resolve(resultat)
        tx.onerror = () => reject(tx.error ?? new Error('Modification impossible.'))
        tx.onabort = () => reject(tx.error ?? new Error('Modification annulée.'))
      })
    },

    async supprimerMembre(id) {
      await init()
      return new Promise((resolve, reject) => {
        const tx = db.transaction('membres', 'readwrite')
        tx.objectStore('membres').delete(id)
        tx.oncomplete = () => resolve(undefined)
        tx.onerror = () => reject(tx.error ?? new Error('Suppression impossible.'))
        tx.onabort = () => reject(tx.error ?? new Error('Suppression annulée.'))
      })
    },

    async lireReglages() {
      await init()
      const enregistrement = await promesse(lire('meta', 'reglages'))
      return enregistrement?.valeur ?? {}
    },

    async ecrireReglages(patch) {
      await init()
      const actuel = await this.lireReglages()
      const valeur = { ...actuel, ...patch }
      return new Promise((resolve, reject) => {
        const tx = db.transaction('meta', 'readwrite')
        tx.objectStore('meta').put({ cle: 'reglages', valeur })
        tx.oncomplete = () => resolve(valeur)
        tx.onerror = () => reject(tx.error ?? new Error('Réglages non enregistrés.'))
      })
    },

    async exporterTout() {
      const membres = await this.listerMembres()
      const reglages = await this.lireReglages()
      return {
        version: 1,
        exporte_le: new Date().toISOString(),
        reglages,
        membres,
      }
    },

    /**
     * Importe un paquet validé.
     * - `remplacer` : repart du fichier, renumérote les doublons.
     * - `fusionner` : arbitre par `maj_le` sur le code, renumérote les collisions.
     */
    async importerTout(paquet, { mode = 'remplacer' } = {}) {
      await init()
      const importes = Array.isArray(paquet?.membres) ? paquet.membres : []
      const locaux = await this.listerMembres()
      const maintenant = new Date().toISOString()

      let liste
      let conflits = 0
      let ajoutes = 0
      let misAJour = 0

      const cleDe = (m) => m.code ?? (m.numero != null ? `N-${m.numero}` : m.id)

      if (mode === 'fusionner') {
        const parCle = new Map()
        for (const local of locaux) parCle.set(cleDe(local), local)
        for (const brut of importes) {
          const importe = normaliser({ ...brut, id: idSeur(brut.id) || identifiantAleatoire() })
          const cle = cleDe(importe)
          const existant = parCle.get(cle)
          if (!existant) {
            parCle.set(cle, importe)
            ajoutes += 1
          } else {
            conflits += 1
            if (String(importe.maj_le ?? '') > String(existant.maj_le ?? '')) {
              parCle.set(cle, importe)
              misAJour += 1
            }
          }
        }
        liste = Array.from(parCle.values())
      } else {
        liste = importes.map((brut) => normaliser({ ...brut, id: idSeur(brut.id) || identifiantAleatoire() }))
        ajoutes = liste.length
      }

      // Numérotation : conserve les numéros valides, attribue les suivants libres.
      const utilises = new Set()
      let prochain = 1
      for (const membre of liste) {
        if (Number.isInteger(membre.numero) && membre.numero > 0) {
          prochain = Math.max(prochain, membre.numero + 1)
        }
      }

      const final = liste.map((membre) => {
        let numero = membre.numero
        if (!Number.isInteger(numero) || numero < 1 || utilises.has(numero)) {
          while (utilises.has(prochain)) prochain += 1
          numero = prochain
          prochain += 1
        }
        utilises.add(numero)
        return {
          ...membre,
          numero,
          code: formaterCode(numero),
          cree_le: membre.cree_le || maintenant,
          maj_le: membre.maj_le || maintenant,
        }
      })

      await new Promise((resolve, reject) => {
        const tx = db.transaction(['membres', 'meta'], 'readwrite')
        const membres = tx.objectStore('membres')
        membres.clear()
        for (const membre of final) membres.put(membre)
        const max = final.reduce((valeur, membre) => Math.max(valeur, membre.numero), 0)
        tx.objectStore('meta').put({ cle: 'prochain_numero', valeur: max + 1 })
        tx.oncomplete = () => resolve(undefined)
        tx.onerror = () => reject(tx.error ?? new Error('Import impossible.'))
        tx.onabort = () => reject(tx.error ?? new Error('Import annulé.'))
      })

      return { mode, total: final.length, ajoutes, misAJour, conflits }
    },

    async sauverBrouillon(brouillon) {
      await init()
      return new Promise((resolve, reject) => {
        const tx = db.transaction('brouillon', 'readwrite')
        tx.objectStore('brouillon').put({ ...brouillon, id: 'courant' })
        tx.oncomplete = () => resolve(undefined)
        tx.onerror = () => reject(tx.error ?? new Error('Brouillon non enregistré.'))
      })
    },

    async chargerBrouillon() {
      await init()
      const enregistrement = await promesse(lire('brouillon', 'courant'))
      if (!enregistrement) return null
      const { id: _id, ...reste } = enregistrement
      return reste
    },

    async effacerBrouillon() {
      await init()
      return new Promise((resolve, reject) => {
        const tx = db.transaction('brouillon', 'readwrite')
        tx.objectStore('brouillon').delete('courant')
        tx.oncomplete = () => resolve(undefined)
        tx.onerror = () => reject(tx.error ?? new Error('Brouillon non effacé.'))
      })
    },

    /** Efface toutes les données (utilisé par « Réinitialiser le verrou »). */
    async effacerTout() {
      await init()
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['membres', 'meta', 'brouillon'], 'readwrite')
        tx.objectStore('membres').clear()
        tx.objectStore('meta').clear()
        tx.objectStore('brouillon').clear()
        tx.oncomplete = () => resolve(undefined)
        tx.onerror = () => reject(tx.error ?? new Error('Effacement impossible.'))
      })
    },

    async _prochainNumero() {
      await init()
      const enregistrement = await promesse(lire('meta', 'prochain_numero'))
      return enregistrement ? Number(enregistrement.valeur) : 1
    },
  }
}

export { creerStoreIndexedDB }

