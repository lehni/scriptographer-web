import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { getPaperAlias } from './paper.ts'

export default defineConfig({
  plugins: [vue()],
  resolve: { alias: getPaperAlias() },
  test: {
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts']
  }
})
