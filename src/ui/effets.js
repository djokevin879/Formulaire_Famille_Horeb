/**
 * Effets visuels additifs, sans dépendance.
 *
 * Deux composants JS, sans modifier aucun nœud rendu par les pages :
 *  - reflet souris : pose `--mx` / `--my` sur `.carte` (lumière + spotlight) ;
 *  - inclinaison 3D : pose `--rx` / `--ry` sur `.fx-3d` (`rotateX`/`rotateY`).
 *
 * Tout est délégué au document. Respecte `prefers-reduced-motion`.
 */

const REDUIT = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const SELECTEUR = '.carte, .fx-3d'

/**
 * Active les effets globaux une seule fois.
 * @returns {() => void} fonction de nettoyage
 */
export function demarrerEffets() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return () => {}

  const racine = document.documentElement
  racine.classList.add('fx-pret')

  /** @param {PointerEvent} evenement */
  const surPointeur = (evenement) => {
    if (REDUIT()) return
    const cible = /** @type {HTMLElement|null} */ (evenement.target instanceof Element ? evenement.target.closest(SELECTEUR) : null)
    if (!cible) return
    const rect = cible.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return
    const px = (evenement.clientX - rect.left) / rect.width
    const py = (evenement.clientY - rect.top) / rect.height
    cible.style.setProperty('--mx', `${px * 100}%`)
    cible.style.setProperty('--my', `${py * 100}%`)
    cible.classList.add('fx-eclaire')
    if (cible.classList.contains('fx-3d')) {
      cible.style.setProperty('--rx', `${(0.5 - py) * 16}deg`)
      cible.style.setProperty('--ry', `${(px - 0.5) * 18}deg`)
      cible.classList.add('fx-3d-actif')
    }
  }

  /** @param {PointerEvent} evenement */
  const sortirPointeur = (evenement) => {
    const cible = /** @type {HTMLElement|null} */ (evenement.target instanceof Element ? evenement.target.closest(SELECTEUR) : null)
    if (!cible) return
    cible.classList.remove('fx-eclaire')
    cible.classList.remove('fx-3d-actif')
    cible.style.setProperty('--rx', '0deg')
    cible.style.setProperty('--ry', '0deg')
  }

  document.addEventListener('pointermove', surPointeur, { passive: true })
  document.addEventListener('pointerout', sortirPointeur, { passive: true })

  return () => {
    document.removeEventListener('pointermove', surPointeur)
    document.removeEventListener('pointerout', sortirPointeur)
    racine.classList.remove('fx-pret')
  }
}
