import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '#shared': resolve(__dirname, './shared'),
      '~~': resolve(__dirname, '.'),
      '~': resolve(__dirname, './app'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
})
