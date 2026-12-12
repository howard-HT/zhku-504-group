import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Electron loads the production build through file://, so every asset URL
  // must stay relative. Do not change this to '/'.
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
  server: {
    // electron/main.ts connects to this exact URL in development.
    port: 5173,
    strictPort: true,
  },
  test: {
    environment: 'node',
    environmentMatchGlobs: [['tests/ui/**', 'jsdom']],
    environmentOptions: {
      jsdom: {
        url: 'http://localhost:5173/',
      },
    },
    setupFiles: ['tests/ui/setup.ts'],
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    // T10 replaced the skeleton's passWithNoTests with real state-machine,
    // save and reducer coverage. A zero-test run is a failure from here on.
  },
})
