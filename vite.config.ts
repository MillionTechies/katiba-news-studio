import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Same variable and path list as the production server (server.mjs): the browser only
// talks to this origin, and these backend paths are forwarded to Django.
const backend = process.env.BACKEND_URL || 'http://127.0.0.1:8000'
const toBackend = { target: backend, changeOrigin: true }

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    // 5173 is the public site (katiba-news-fe), so both can run side by side.
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': toBackend,
      '^/admin(?:/|$)': toBackend,
      '/media': toBackend,
      '/static': toBackend,
    },
  },
})
