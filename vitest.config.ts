import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['testes/**/*.test.ts'],
    setupFiles: ['testes/ambiente.ts'],
    fileParallelism: false,
    testTimeout: 20000,
  },
})
