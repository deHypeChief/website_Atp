import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
// Each build gets an id, written into the app and into version.json, so an open tab can tell
// when a newer version has gone live (see src/libs/freshness).
const buildId = new Date().toISOString()
const versionFile = {
  name: 'version-file',
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: buildId }) }) },
}

export default defineConfig({
  plugins: [react(), versionFile],
  define: { 'import.meta.env.VITE_BUILD_ID': JSON.stringify(buildId) },
})
