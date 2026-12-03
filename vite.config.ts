import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['grimoire.svg'],
      manifest: {
        name: 'Grimório do Mundo',
        short_name: 'Grimório',
        description: 'Worldbuilding guiado e mesa digital offline-first para campanhas de RPG de mesa (D&D).',
        theme_color: '#0d0d12',
        background_color: '#0d0d12',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        icons: [
          // Ícones em SVG: sem ferramenta de conversão de imagem no ambiente de build para
          // gerar PNGs 192/512. Cobre "Adicionar à Tela de Início" no Chrome/Android; PNG
          // ficaria melhor para iOS Safari — gerar futuramente se isso virar prioridade.
          { src: 'grimoire.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'grimoire.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Inclui os retratos de avatar (jpg) no precache — offline-first também para a
        // galeria de avatares; wa-sqlite.wasm (~560 KB) fica sob o limite de 2 MB do Workbox
        globPatterns: ['**/*.{js,css,html,wasm,svg,jpg,jpeg,png,webp}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
          {
            // Faixas de áudio bundled (public/audio) — cache-first: raramente mudam e
            // o app precisa tocá-las mesmo offline/sem sessão ativa
            urlPattern: /\/audio\/.*\.(mp3|ogg|wav)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'grimorio-audio-bundle',
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 90 },
            },
          },
        ],
      },
    }),
  ],
  server: {
    host: true, // expõe em 0.0.0.0 — acessível por outros dispositivos na rede local
  },
  optimizeDeps: {
    // wa-sqlite uses WASM and ESM features incompatible with Vite's pre-bundler
    exclude: ['wa-sqlite'],
  },
})
