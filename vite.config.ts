import { defineConfig } from 'vitest/config'
import { playwright } from '@vitest/browser-playwright'
import vue from '@vitejs/plugin-vue'
import { getPaperAlias } from './paper.ts'

export default defineConfig({
  plugins: [vue()],
  resolve: { alias: getPaperAlias() },
  // Found before the browser tests start, so that they don't reload:
  optimizeDeps: { include: ['vue', '@vueuse/core'] },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          include: ['tests/**/*.test.ts'],
          exclude: ['tests/scripts/**'],
          setupFiles: ['tests/setup.ts']
        }
      },
      // Core's bundle only loads in a browser's realm:
      {
        extends: true,
        test: {
          name: 'browser',
          include: ['tests/scripts/**/*.test.ts'],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }]
          }
        }
      }
    ]
  }
})
