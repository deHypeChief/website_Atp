import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
// Each build gets an id, written into the app and into version.json, so an open tab can tell
// when a newer version has gone live (see src/lib/freshness).
const buildId = new Date().toISOString()
const versionFile = {
  name: 'version-file',
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: buildId }) }) },
}

export default defineConfig({
  plugins: [react(), versionFile],
  define: { 'import.meta.env.VITE_BUILD_ID': JSON.stringify(buildId) },
  // Relative asset paths, so the same build works at the root of its own address or under a path such as /shop.
  base: './',
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3002',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/api/, ''),
      },
    },
  },
})
