import type { MetadataRoute } from 'next'
import { APP_DESCRIPTION, APP_NAME, BACKGROUND } from '@/lib/constants'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: APP_DESCRIPTION,
    start_url: '/?source=pwa',
    display: 'standalone',
    scope: '/',
    background_color: BACKGROUND.dark,
    theme_color: BACKGROUND.dark,
    icons: [
      // Browsers only offer to install an app that also has an icon for "any" purpose
      { src: '/icon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icon-maskable-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icon-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}
