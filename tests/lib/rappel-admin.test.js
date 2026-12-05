import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DELAI_MIN_MS,
  gardeEnvoi,
  indiceRappel,
  noterEnvoi,
  PLAFOND_JOUR,
  statutEnvoi,
} from '../../src/lib/rappel-admin.js'

const CLE = 'jconnect.test.rappel'

describe('rappel du secret administrateur', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('extrait un indice sans jamais livrer le secret', () => {
    const secret = '8QHkx_AjjbDYSMNs-2iYLrmtEDl1kztDu'
    const indice = indiceRappel(secret)
    expect(indice).toContain('8QHk')
    expect(indice).toContain('ztDu')
    expect(indice).toContain(String(secret.length))
    expect(indice).not.toContain(secret)
    // Le milieu du secret ne doit jamais apparaître.
    expect(indice).not.toContain('DYSMNs')
  })

  it('accepte le premier envoi puis impose un délai', () => {
    const t0 = 1_000_000
    expect(gardeEnvoi(CLE, t0).ok).toBe(true)
    noterEnvoi(CLE, t0)
    const refus = gardeEnvoi(CLE, t0 + 60_000)
    expect(refus.ok).toBe(false)
    expect(refus.raison).toBe('delai')
    expect(refus.restantMs).toBeGreaterThan(0)
    expect(gardeEnvoi(CLE, t0 + DELAI_MIN_MS).ok).toBe(true)
  })

  it('plafonne le nombre d’envois sur 24 h', () => {
    const t0 = 5_000_000
    for (let i = 0; i < PLAFOND_JOUR; i += 1) {
      expect(gardeEnvoi(CLE, t0 + i * (DELAI_MIN_MS + 1)).ok).toBe(true)
      noterEnvoi(CLE, t0 + i * (DELAI_MIN_MS + 1))
    }
    const refus = gardeEnvoi(CLE, t0 + PLAFOND_JOUR * (DELAI_MIN_MS + 1))
    expect(refus.ok).toBe(false)
    expect(refus.raison).toBe('plafond')
    // 24 h plus tard, la fenêtre est libérée.
    expect(gardeEnvoi(CLE, t0 + 25 * 60 * 60 * 1000).ok).toBe(true)
  })

  it('résume le dernier envoi pour l’affichage', () => {
    expect(statutEnvoi(CLE)).toBeNull()
    noterEnvoi(CLE, Date.now())
    const statut = statutEnvoi(CLE)
    expect(statut).not.toBeNull()
    expect(statut.nombre).toBe(1)
    expect(typeof statut.dernier).toBe('string')
  })

  it('ignore une valeur corrompue sans jeter', () => {
    localStorage.setItem(CLE, '{pas du json')
    expect(() => gardeEnvoi(CLE, 1_000_000)).not.toThrow()
    expect(gardeEnvoi(CLE, 1_000_000).ok).toBe(true)
  })

  it('garde le compteur même si la session est effacée (localStorage)', () => {
    noterEnvoi(CLE, 1_000_000)
    sessionStorage.clear()
    vi.resetModules()
    expect(localStorage.getItem(CLE)).toBeTruthy()
  })
})
