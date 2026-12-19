import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['firstgear-logo.jpg'],
      manifest: {
        name: 'FirstGear — Driving School Management',
        short_name: 'FirstGear',
        description:
          'Complete Driving School Management System for Office, Learners, Parents, Instructors, and Owners.',
        theme_color: '#2A2D32',
        background_color: '#FFFFFF',
        display: 'standalone',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: '/firstgear-logo.jpg',
            sizes: '565x495',
            type: 'image/jpeg',
            purpose: 'any',
          },
          {
            src: '/firstgear-logo.jpg',
            sizes: '565x495',
            type: 'image/jpeg',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /\/api\/v1\/instructor\/schedule\/today/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'instructor-today-schedule',
              networkTimeoutSeconds: 4,
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
})
