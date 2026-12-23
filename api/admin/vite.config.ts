import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { TanStackRouterVite } from '@tanstack/router-plugin/vite'

// Each build gets an id, written into the app and into version.json, so an open tab can tell
// when a newer version has gone live (see src/lib/freshness).
const buildId = new Date().toISOString()
const versionFile = {
  name: 'version-file',
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: buildId }) }) },
}

export default defineConfig({
  plugins: [react(), TanStackRouterVite(), versionFile],
  define: { 'import.meta.env.VITE_BUILD_ID': JSON.stringify(buildId) },
  optimizeDeps: {
    exclude: ["tailwindcss-animate"], // Add dependencies causing issues
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
})
