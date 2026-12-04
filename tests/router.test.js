import { describe, expect, it } from 'vitest'
import { demarrerRouteur, naviguer } from '../src/router.js'

describe('routeur', () => {
  it('monte la route correspondante et réagit au changement', () => {
    const racine = document.createElement('div')
    const routes = { '/': () => { racine.textContent = 'accueil' }, '/admin': () => { racine.textContent = 'admin' } }
    demarrerRouteur({ racine, routes, nonTrouve: () => { racine.textContent = '404' } })
    expect(racine.textContent).toBe('accueil')
    naviguer('/admin')
    window.dispatchEvent(new Event('hashchange'))
    expect(racine.textContent).toBe('admin')
    naviguer('/inconnu')
    window.dispatchEvent(new Event('hashchange'))
    expect(racine.textContent).toBe('404')
  })
})