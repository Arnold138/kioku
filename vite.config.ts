import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// base './' : l'app fonctionne quel que soit le nom du dépôt GitHub Pages
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Kioku 記憶',
        short_name: 'Kioku',
        description: 'Flashcards de japonais, répétition espacée et progression.',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f5f5f7',
        theme_color: '#f5f5f7',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,json,woff2}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        // v1.22 : voix française enregistrée, gardée sur le téléphone au fil de l'écoute (pas tout d'un coup)
        runtimeCaching: [
          { urlPattern: /\/fr\/[0-9a-f]+\.m4a$/, handler: 'CacheFirst', options: { cacheName: 'kioku-voix-fr', expiration: { maxEntries: 10000 } } },
          // v1.28 : voix japonaise enregistrée (VOICEVOX:玄野武宏), nouveau dossier et nouveau cache
          { urlPattern: /\/ja2\/[0-9a-f]+\.m4a$/, handler: 'CacheFirst', options: { cacheName: 'kioku-voix-ja2', expiration: { maxEntries: 10000 } } },
        ]
      }
    })
  ],
  test: { environment: 'node', include: ['src/tests/**/*.test.ts'] }
})
