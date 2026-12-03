import type { MetadataRoute } from 'next';

/**
 * Web app manifest, so Ember can be added to the home screen and opens like an app (no browser
 * bars). The icons are full-bleed squares; the platform rounds the corners.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Ember',
    short_name: 'Ember',
    description: 'Fast calorie and macro tracking',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#e9edeb',
    theme_color: '#e9edeb',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
