import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    rollupOptions: {
      onwarn(warning, defaultHandler) {
        // Client-only bundle, no React server component boundary.
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.message.includes('use client')) return
        defaultHandler(warning)
      },
    },
  },
})
