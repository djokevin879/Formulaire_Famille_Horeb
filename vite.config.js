import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [tailwindcss()],
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.js'],
    setupFiles: ['tests/setup.js'],
    // PBKDF2 (150 000 itérations) est lent quand les 17 fichiers tournent en parallèle.
    testTimeout: 20000,
  },
})
