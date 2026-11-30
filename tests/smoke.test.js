import { describe, it, expect } from 'vitest'

describe('environnement', () => {
  it('sait monter un élément dans le DOM', () => {
    document.body.innerHTML = '<p>bonjour</p>'
    expect(document.querySelector('p').textContent).toBe('bonjour')
  })
})
