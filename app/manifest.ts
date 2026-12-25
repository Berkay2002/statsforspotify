import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Stats for Spotify',
    short_name: 'Stats',
    description: 'Saves your Spotify top lists every day, and shows who climbed, who fell and who came back.',
    start_url: '/?source=pwa',
    display: 'standalone',
    scope: '/',
    background_color: '#3a0a18',
    theme_color: '#3a0a18',
    icons: [
      {
        src: '/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}
