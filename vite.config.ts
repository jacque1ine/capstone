/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// SCOUT runs full screen on one iPad, landscape only. See docs/specs.md §9.
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'SCOUT',
        short_name: 'SCOUT',
        description: 'Robot control for Waterloo Fire Rescue',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#F5F7FA',
        theme_color: '#111827',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
  server: { port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    globals: false,
  },
})
