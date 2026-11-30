import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  base: '/',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'robots.txt', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Vitastar Records',
        short_name: 'Vitastar',
        description: 'Patient records, billing and practice records for Vitastar Medical Centre',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#071232',
        theme_color: '#0d2364',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App shell only. Patient data always comes from Supabase over the network and is never cached by the service worker.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: [
          '**/sora-{latin-ext}-*',
          '**/fraunces-{cyrillic,cyrillic-ext,vietnamese,latin-ext}-*',
          // jsPDF's optional HTML-rendering helpers: never used by the app
          '**/html2canvas-*',
          '**/purify.es-*',
          '**/index.es-*',
        ],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
  },
});
