/** Petits utilitaires DOM, sans framework. */

/** `href`/`src` sûr : pas de `javascript:`, `vbscript:`, `data:` non-image. */
function urlSure(valeur) {
  const v = valeur.trim().toLowerCase()
  if (v.startsWith('javascript:') || v.startsWith('vbscript:')) return false
  if (v.startsWith('data:') && !/^data:image\/(png|jpe?g|webp|gif);/.test(v)) return false
  return true
}

/**
 * @typedef {object} OptionsEl
 * @property {string} [classe] Classes CSS appliquées à l'élément.
 * @property {string|number} [texte] Contenu texte (échappé).
 * @property {Record<string, any>} [attrs] Attributs et écouteurs `on*`.
 * @property {(Node|string|number|null|undefined|false)[]} [enfants] Enfants.
 */

/**
 * Crée un élément DOM à partir d'options déclaratives.
 * @param {string} tag
 * @param {OptionsEl} [options]
 * @returns {HTMLElement & Record<string, any>}
 */
export function el(tag, { classe, texte, attrs, enfants } = {}) {
  const noeud = /** @type {HTMLElement & Record<string, any>} */ (document.createElement(tag))
  if (classe) noeud.className = classe
  if (texte !== undefined && texte !== null) noeud.textContent = String(texte)
  if (attrs) {
    for (const [cle, valeur] of Object.entries(attrs)) {
      if (valeur === undefined || valeur === null || valeur === false) continue
      if (cle === 'value') {
        noeud.value = valeur
        continue
      }
      if (cle.startsWith('on')) {
        // Uniquement `addEventListener` avec une fonction ; jamais `setAttribute('on*')`.
        if (typeof valeur === 'function') noeud.addEventListener(cle.slice(2).toLowerCase(), valeur)
        continue
      }
      const valeurChaine = valeur === true ? '' : String(valeur)
      if ((cle === 'href' || cle === 'src') && !urlSure(valeurChaine)) continue
      noeud.setAttribute(cle, valeurChaine)
      if (cle === 'target' && valeurChaine === '_blank') noeud.setAttribute('rel', 'noopener noreferrer')
    }
  }
  for (const enfant of enfants ?? []) {
    if (enfant === null || enfant === undefined || enfant === false) continue
    noeud.append(enfant instanceof Node ? enfant : document.createTextNode(String(enfant)))
  }
  return noeud
}

export function vider(racine) {
  while (racine.firstChild) racine.removeChild(racine.firstChild)
}

export function icone(nom, taille = 18) {
  const traits = {
    plus: 'M12 5v14M5 12h14',
    fleche: 'M5 12h14M13 6l6 6-6 6',
    retour: 'M19 12H5M11 18l-6-6 6-6',
    recherche: 'M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z',
    copier: 'M9 9h10v10H9zM5 15V5h10',
    poubelle: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14',
    cadenas: 'M6 11h12v9H6zM8 11V7a4 4 0 018 0v4',
    excel: 'M4 4h16v16H4zM8 8l8 8M16 8l-8 8',
    telecharger: 'M12 3v12M7 10l5 5 5-5M4 21h16',
    photo: 'M4 5h16v14H4zM8 11a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM4 17l5-5 4 4 3-3 4 4',
    check: 'M4 12l5 5L20 6',
    fermer: 'M6 6l12 12M18 6L6 18',
  }
  const chemin = traits[nom] ?? traits.check
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', String(taille))
  svg.setAttribute('height', String(taille))
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '2')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  const trait = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  trait.setAttribute('d', chemin)
  svg.append(trait)
  return svg
}

export function telecharger(donnees, nomFichier, type = 'application/octet-stream') {
  const blob = donnees instanceof Blob ? donnees : new Blob([donnees], { type })
  const url = URL.createObjectURL(blob)
  const lien = document.createElement('a')
  lien.href = url
  lien.download = nomFichier
  document.body.append(lien)
  lien.click()
  lien.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export async function copierTexte(texte) {
  try {
    await navigator.clipboard.writeText(texte)
    return true
  } catch (_) {
    try {
      const zone = document.createElement('textarea')
      zone.value = texte
      zone.setAttribute('readonly', '')
      zone.style.position = 'fixed'
      zone.style.opacity = '0'
      document.body.append(zone)
      zone.select()
      const ok = document.execCommand('copy')
      zone.remove()
      return ok
    } catch (_) {
      return false
    }
  }
}

/**
 * @typedef {object} OptionsModale
 * @property {string} titre
 * @property {string} [description]
 * @property {Node} [corps]
 * @property {(fermer: () => void) => Node[]} [actions]
 */

/**
 * Ouvre une modale centrée. `actions` reçoit une fonction `fermer`.
 * @param {OptionsModale} options
 * @returns {() => void} fermeture
 */
export function ouvrirModale({ titre, description, corps, actions }) {
  const contenu = el('div', { classe: 'modale', attrs: { role: 'dialog', 'aria-modal': 'true' } })
  const fermer = () => voile.remove()
  contenu.append(
    el('h3', { texte: titre }),
    description ? el('p', { texte: description }) : null,
  )
  if (corps) contenu.append(corps)
  const barre = el('div', { classe: 'modale__actions' })
  for (const action of actions?.(fermer) ?? []) barre.append(action)
  contenu.append(barre)

  const voile = el('div', {
    classe: 'voile',
    attrs: {
      onclick: (evenement) => {
        if (evenement.target === voile) fermer()
      },
      onkeydown: (evenement) => {
        if (evenement.key === 'Escape') fermer()
      },
    },
    enfants: [contenu],
  })
  document.body.append(voile)
  const premier = /** @type {HTMLElement|null} */ (contenu.querySelector('input, button, select, textarea'))
  premier?.focus()
  return fermer
}

export function alerte(niveau, texte) {
  const classes = {
    info: 'alerte alerte--info',
    succes: 'alerte alerte--succes',
    erreur: 'alerte alerte--erreur',
    attention: 'alerte alerte--attention',
  }
  return el('div', {
    classe: classes[niveau] ?? classes.info,
    attrs: { role: niveau === 'erreur' ? 'alert' : 'status' },
    texte,
  })
}
