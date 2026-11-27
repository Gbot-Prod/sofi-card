import { defineConfig } from 'vitest/config'

// Separate from vite.config.ts: tests cover shared/ and server/, which don't need the React or Tailwind plugins.
export default defineConfig({
  test: {
    environment: 'node',
    // Route tests share one local database.
    fileParallelism: false,
    include: ['shared/**/*.test.ts', 'server/**/*.test.ts'],
  },
})
