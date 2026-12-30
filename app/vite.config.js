import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  build: { rollupOptions: { input: { main: 'index.html', sacristie: 'sacristie.html' } } },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      injectManifest: { globPatterns: ['**/*.{js,css,html,svg,png}', 'sacristie/*.jpg', '**/*-latin-*.woff2', 'livret/*.ttf'], // Outils lourds (PDF, éditeur du site, MP3, aperçu de démonstration) : pas téléchargés à l'installation,
      // mais au premier usage, puis gardés sur l'appareil (voir « outils-v1 » dans sw.js)
      globIgnores: ['**/{pdf.worker,pdf-,jspdf,index.es-,purify.es-,html2canvas,svg2pdf,lamejs-,SiteTuile-,demo-,UTIF-}*', '{premiere-communion,profession-de-foi,demande-bapteme,demande-mariage,bapteme-adulte,confirmation-adulte,accord-bapteme,certificat-parrain,confirmation-jeunes,depot,fiances,lettre-recommandation,fraternite,rejoindre,retraite,paiement,livres,rendez-vous,40-heures,formulaires}/**'] },
      includeAssets: ['logo.png', 'logo-128.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Secrétariat – La Croix glorieuse',
        short_name: 'Secrétariat',
        description: 'Secrétariat de la paroisse La Croix glorieuse',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#faf7f2',
        theme_color: '#521a22',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ],
        // Raccourcis (appui long sur l'icône, Android)
        shortcuts: [
          { name: 'Bréviaire', short_name: 'Bréviaire', url: './#/breviaire', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Intentions de messe — Aujourd\'hui', short_name: 'Intentions', url: './#/intentions', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Bible', short_name: 'Bible', url: './#/bible', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] }
        ]
      }
    }),
    // sacristie.html garde seulement son propre manifeste (appli « Sacristie » en plein écran)
    { name: 'manifeste-sacristie', enforce: 'post', transformIndexHtml: { order: 'post', handler: (html, ctx) =>
      /sacristie\.html$/.test(ctx.filename || ctx.path || '') ? html.replace(/<link rel="manifest" href="\.\/manifest\.webmanifest"[^>]*>/g, '') : html } }
  ]
})
