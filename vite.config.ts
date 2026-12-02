/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base './' keeps the build portable (GitHub Pages subpath or any static host)
export default defineConfig({
  base: './',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'MTG Life Counter',
        short_name: 'Life Counter',
        description: 'Lebenspunkte und Zähler für Magic: The Gathering',
        theme_color: '#0f1115',
        background_color: '#0f1115',
        display: 'fullscreen',
        orientation: 'any',
        start_url: './',
        scope: './',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
});
