import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Caminhos relativos: o mesmo build funciona na raiz do Pages e em /pr-N/.
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1500 },
})
