/**
 * Composant 3D + vectoriel additif, sans dépendance ni CDN.
 *
 * `scene3d()` construit une scène CSS 3D (grille en perspective, orbes
 * `translateZ`, `preserve-3d`) et une couche SVG vectorielle animée
 * (`stroke-dasharray` / `stroke-dashoffset`, `fx-draw`, `fx-dash`,
 * `fx-spin`, `fx-pulse-ring`). Insérée dans `.fond-vivant`.
 *
 * Totalement `aria-hidden`, `pointer-events:none`, désactivée sous
 * `prefers-reduced-motion`. Aucune incidence sur le contenu ni sur les
 * tests. Dimensions explicites sur le SVG (pas de décalage de mise en page).
 */

const SVG_NS = 'http://www.w3.org/2000/svg'

/** @param {string} tag @param {Record<string,string>} attrs @param {string} [d] */
function noeudSvg(tag, attrs, d) {
  const noeud = document.createElementNS(SVG_NS, tag)
  for (const [cle, valeur] of Object.entries(attrs)) noeud.setAttribute(cle, valeur)
  if (d) noeud.setAttribute('d', d)
  return noeud
}

/** Couche SVG vectorielle animée. */
function svgVectoriel() {
  const svg = noeudSvg('svg', {
    class: 'fx-vector-bg',
    viewBox: '0 0 1200 800',
    width: '1200',
    height: '800',
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
    focusable: 'false',
  })

  svg.append(
    noeudSvg('path', { class: 'fx-draw', stroke: 'var(--color-vert)', 'stroke-width': '1.5', fill: 'none', opacity: '0.5' },
      'M-20 700 C 250 560, 450 760, 700 620 S 1150 460, 1240 300'),
    noeudSvg('path', { class: 'fx-draw fx-draw--lent', stroke: 'var(--color-bleu)', 'stroke-width': '1.5', fill: 'none', opacity: '0.4' },
      'M-20 120 C 260 240, 520 40, 760 180 S 1120 300, 1240 150'),
    noeudSvg('circle', { class: 'svg-anim--pulse', cx: '1080', cy: '120', r: '46', fill: 'none', stroke: 'var(--color-orange)', 'stroke-width': '2', opacity: '0.45' }),
    noeudSvg('circle', { class: 'svg-anim--pulse svg-anim--lent', cx: '120', cy: '680', r: '58', fill: 'none', stroke: 'var(--color-vert)', 'stroke-width': '2', opacity: '0.4' }),
  )

  const roue = noeudSvg('g', { class: 'svg-anim--spin', transform: 'translate(1080 660)', opacity: '0.45' })
  roue.append(
    noeudSvg('circle', { r: '34', fill: 'none', stroke: 'var(--color-bleu)', 'stroke-width': '2' }),
    noeudSvg('path', { d: 'M0-34 L0 34 M-34 0 L34 0 M-24-24 L24 24 M-24 24 L24-24', stroke: 'var(--color-bleu)', 'stroke-width': '1.5', fill: 'none' }),
  )
  svg.append(roue)

  return svg
}

/** Scène CSS 3D + vectorielle. */
export function scene3d() {
  const scene = document.createElement('div')
  scene.className = 'fx-3d-scene'
  scene.setAttribute('aria-hidden', 'true')

  const grille = document.createElement('div')
  grille.className = 'fx-3d-grille'

  const orbeA = document.createElement('div')
  orbeA.className = 'fx-3d-orbe fx-3d-orbe--a'

  const orbeB = document.createElement('div')
  orbeB.className = 'fx-3d-orbe fx-3d-orbe--b'

  scene.append(grille, orbeA, orbeB, svgVectoriel())
  return scene
}
