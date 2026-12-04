import { vi } from 'vitest'

// jsdom n'implémente ni scrollTo ni scrollIntoView : on les neutralise pour
// garder les sorties de test lisibles.
window.scrollTo = vi.fn()
Element.prototype.scrollIntoView = vi.fn()
