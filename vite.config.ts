import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// El repositorio se sirve en https://<usuario>.github.io/notes-app/
// por lo que la base debe coincidir con el nombre del repo.
export default defineConfig({
  base: '/notes-app/',
  optimizeDeps: {
    // sqlite-wasm no debe ser pre-empaquetado por esbuild: rompe la
    // resolución del .wasm. Vite lo sirve tal cual y emite el wasm como asset.
    exclude: ['@sqlite.org/sqlite-wasm'],
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Notes App',
        short_name: 'Notes',
        description: 'Notas con SQLite WASM, sin backend. Funciona offline.',
        theme_color: '#0d0d12',
        background_color: '#0d0d12',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,wasm,svg,png,ico,woff2}'],
        // El binario de SQLite ronda ~1.5 MB; subimos el límite de cacheo.
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],
});
