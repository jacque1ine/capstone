/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// SCOUT runs full screen on one iPad, landscape only. See docs/specs.md §9.
// GitHub Pages serves a project site from /<repo>/, so assets must be
// requested from there, not from /. BASE_PATH is set by the deploy workflow;
// locally and on the iPad over Wi-Fi it stays '/'.
const base = process.env.BASE_PATH ?? '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // Without these, a new deploy keeps serving the old build until every
      // tab is closed: the first visit after a push showed the previous UI.
      // The iPad is added to the home screen and rarely "closed", so an
      // update that waits for that is an update that never lands.
      workbox: {
        clientsClaim: true,
        skipWaiting: true,
        cleanupOutdatedCaches: true,
      },
      manifest: {
        name: 'SCOUT',
        short_name: 'SCOUT',
        description: 'Robot control for Waterloo Fire Rescue',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#F5F7FA',
        theme_color: '#111827',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    strictPort: true,
    // tokens.json lives in docs/, outside this package: let Vite read it.
    fs: { allow: ['..', '../..'] },
  },
  test: {
    environment: 'jsdom',
    globals: false,
  },
})
