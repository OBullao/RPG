import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// base './' para funcionar em qualquer subpasta (GitHub Pages, Netlify)
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})
