import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    maxWorkers: 2,
    globals: true
  },
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared'),
      '@renderer': resolve(__dirname, 'src/platform/renderer'),
      '@tools': resolve(__dirname, 'src/app'),
      '@main': resolve(__dirname, 'src/main')
    }
  }
})
