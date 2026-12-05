/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA, type ManifestOptions } from 'vite-plugin-pwa';

const iconSet = (dir: string): ManifestOptions['icons'] => [
  { src: `${dir}icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: `${dir}icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
  { src: `${dir}icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
];

const manifest: Partial<ManifestOptions> = {
  name: 'MTG Life Counter',
  short_name: 'Life Counter',
  description: 'Lebenspunkte und Zähler für Magic: The Gathering',
  theme_color: '#0f1115',
  background_color: '#0f1115',
  display: 'fullscreen',
  orientation: 'any',
  start_url: './',
  scope: './',
  icons: iconSet(''),
};

// base './' keeps the build portable (GitHub Pages subpath or any static host)
export default defineConfig({
  base: './',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon-32.png', 'favicon-64.png', 'apple-touch-icon.png', 'icons/classic/icon-192.png', 'icons/classic/favicon-*.png'],
      manifest,
    }),
    {
      // same manifest with the classic icons, used when that icon is chosen in the settings
      name: 'manifest-classic',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'manifest-classic.webmanifest',
          source: JSON.stringify({ ...manifest, icons: iconSet('icons/classic/') }),
        });
      },
    },
  ],
  test: { include: ['tests/**/*.test.ts'] },
});
