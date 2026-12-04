import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // El registro lo hace src/components/Pwa.tsx (con workbox-window) para avisar
      // «Hay una versión nueva» en lugar de recargar la página mientras alguien lee.
      injectRegister: false,
      // Los íconos ya entran por globPatterns; así no se duplican en el precache.
      includeManifestIcons: false,
      manifest: {
        name: 'Biblioteca de Marcus',
        short_name: 'Biblioteca',
        description: 'Artículos de física y biblioteca personal. Funciona sin conexión.',
        lang: 'es',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#1e293b',
        background_color: '#ffffff',
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: '/maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Shell de la app (incluye el worker de PDF.js, que es un .mjs) y TODO public/research/
        // (PDFs, portadas, research.json, citations.bib y latex-source.zip).
        globPatterns: ['**/*.{html,js,mjs,css,svg,png,ico}', 'research/**/*.{pdf,webp,png,jpg,jpeg,json,bib,zip}'],
        // Los PDFs de los artículos pesan hasta ~2,5 MB; se deja margen para versiones futuras.
        maximumFileSizeToCacheInBytes: 30 * 1024 * 1024,
        navigateFallback: '/index.html',
        // Abrir directamente un archivo (/research/x.pdf, /sw.js…) no debe devolver la app.
        navigateFallbackDenylist: [/^\/research\//, /\.[a-z0-9]+$/i],
        cleanupOutdatedCaches: true,
        // El service worker nuevo se activa y controla las pestañas abiertas en cuanto termina de
        // precachear: la primera visita ya queda lista para usarse sin conexión.
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  optimizeDeps: { exclude: ['pdfjs-dist'] },
});
