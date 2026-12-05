/**
 * Routeur par ancre, sans dépendance.
 * Routes exactes (`/admin`) ou paramétrées (`/admin/fiche/:id`).
 */
/** `decodeURIComponent` ne jette jamais. */
function decodeSur(valeur) {
  try {
    return decodeURIComponent(valeur)
  } catch (_) {
    return valeur
  }
}

export function demarrerRouteur({ racine, routes, nonTrouve = () => {}, avantChaqueRoute = null }) {
  const resoudre = () => {
    const brut = location.hash.slice(1) || '/'
    const chemin = (brut.split('?')[0] || '/').replace(/\/+$/, '') || '/'

    // `Object.hasOwn` : pas de routes héritées (`__proto__`, `constructor`, `toString`…).
    if (Object.hasOwn(routes, chemin) && typeof routes[chemin] === 'function') {
      return { route: routes[chemin], parametres: {} }
    }

    const morceaux = chemin.split('/').filter(Boolean)
    for (const [motif, route] of Object.entries(routes)) {
      if (!motif.includes(':') || typeof route !== 'function') continue
      const parties = motif.split('/').filter(Boolean)
      if (parties.length !== morceaux.length) continue
      const parametres = Object.create(null)
      const correspond = parties.every((partie, index) => {
        if (partie.startsWith(':')) {
          parametres[partie.slice(1)] = decodeSur(morceaux[index])
          return true
        }
        return partie === morceaux[index]
      })
      if (correspond) return { route, parametres }
    }

    return { route: nonTrouve, parametres: Object.create(null) }
  }

  /**
   * Résout et monte la route.
   * Les routes protégées sont asynchrones (vérification de session serveur) :
   * une erreur est interceptée ici pour ne jamais laisser `#app` vide.
   */
  const routeur = () => {
    const { route, parametres } = resoudre()
    avantChaqueRoute?.()
    racine.innerHTML = ''
    try {
      const resultat = route({ parametres, chemin: location.hash.slice(1) || '/' })
      if (resultat && typeof resultat.catch === 'function') {
        resultat.catch((cause) => afficherErreur(cause))
      }
    } catch (cause) {
      afficherErreur(cause)
    }
    window.scrollTo?.({ top: 0, behavior: 'smooth' })
  }

  /** Dernier recours : un message lisible plutôt qu'une page blanche. */
  function afficherErreur(cause) {
    console.error('[routeur]', cause)
    racine.innerHTML = ''
    const principal = document.createElement('main')
    principal.className = 'conteneur conteneur--etroit'
    principal.innerHTML = `
      <div class="carte etat-vide">
        <strong>Un problème est survenu</strong>
        <p>Recharge la page. Si le problème persiste, préviens le responsable.</p>
        <a class="btn" href="#/">Revenir à l'accueil</a>
      </div>`
    racine.append(principal)
  }

  routeur()
  window.addEventListener('hashchange', routeur)

  return function arreter() {
    window.removeEventListener('hashchange', routeur)
  }
}

export function naviguer(chemin) {
  const cible = chemin.startsWith('/') ? chemin : `/${chemin}`
  if (location.hash.slice(1) === cible) {
    window.dispatchEvent(new Event('hashchange'))
    return
  }
  location.hash = cible
}

/** Chemin sûr pour un segment d'URL (ex. id de fiche). */
export function cheminSegment(valeur) {
  return encodeURIComponent(String(valeur ?? ''))
}
