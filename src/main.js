import './styles.css'
import './effets.css'
import { creerStoreApi } from './data/adapters/api.js'
import { sessionServeur } from './data/adapters/api-client.js'
import { setStore } from './data/store.js'
import { estDebloque, toucherSession } from './lib/verrou.js'
import { monterAdminFiche } from './pages/admin-fiche.js'
import { monterAdminListe } from './pages/admin-liste.js'
import { monterAdminLogin } from './pages/admin-login.js'
import { monterAdminReglages } from './pages/admin-reglages.js'
import { monterConfirmation } from './pages/confirmation.js'
import { monterInscription } from './pages/inscription.js'
import { demarrerRouteur, naviguer } from './router.js'
import { demarrerEffets } from './ui/effets.js'
import { scene3d } from './ui/scene3d.js'

const racine = document.getElementById('app')
const store = setStore(creerStoreApi())

// Fond vivant + effets visuels additifs (aucune incidence sur le contenu).
const fondVivant = document.createElement('div')
fondVivant.className = 'fond-vivant'
fondVivant.setAttribute('aria-hidden', 'true')
fondVivant.append(scene3d())
document.body.prepend(fondVivant)
demarrerEffets()

// Prépare la base sans bloquer le premier rendu.
store.init().catch((erreur) => {
  console.error('[J-Connect] Initialisation du stockage impossible :', erreur)
})

/** Enveloppe une page responsable derrière le verrou local. */
function protege(monterPage) {
  return async ({ parametres }) => {
    if (!estDebloque()) {
      monterAdminLogin({
        racine,
        store,
        onSucces: () => window.dispatchEvent(new Event('hashchange')),
      })
      return
    }
    // Le verrou local ne suffit plus : les fiches vivent sur le serveur, qui
    // exige sa propre session. On la vérifie à chaque navigation protégée.
    if (!(await sessionServeur())) {
      monterAdminLogin({
        racine,
        store,
        onSucces: () => window.dispatchEvent(new Event('hashchange')),
      })
      return
    }
    toucherSession()
    monterPage({ parametres })
  }
}

function terminerInscription(membre) {
  try {
    sessionStorage.setItem(
      'jconnect.dernier',
      JSON.stringify({
        id: membre.id,
        code: membre.code,
        nom: membre.nom,
        prenoms: membre.prenoms,
      }),
    )
  } catch (_) {
    /* la confirmation s'affichera sans le nom */
  }
  naviguer('/merci')
}

const routes = {
  '/': () =>
    monterInscription({
      racine,
      store,
      onTermine: terminerInscription,
    }),
  '/merci': () => monterConfirmation({ racine }),
  '/admin': protege(() => monterAdminListe({ racine, store })),
  '/admin/fiche/:id': protege(({ parametres }) =>
    monterAdminFiche({ racine, store, id: parametres.id }),
  ),
  '/admin/reglages': protege(() => monterAdminReglages({ racine, store })),
}

demarrerRouteur({
  racine,
  routes,
  nonTrouve: () => {
    racine.innerHTML = ''
    const principal = document.createElement('main')
    principal.className = 'conteneur conteneur--etroit'
    principal.innerHTML = `
      <div class="carte etat-vide">
        <strong>Page introuvable</strong>
        <p>Le lien demandé n’existe pas ou a changé.</p>
        <a class="btn" href="#/">Revenir au formulaire</a>
      </div>`
    racine.append(principal)
  },
})


