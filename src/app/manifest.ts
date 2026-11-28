import type { MetadataRoute } from 'next'
import { getTenant } from '@/lib/get-tenant'

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const tenant = await getTenant()
  const scope = tenant.aggregator ? 'Australia' : tenant.stateName
  return {
    name: `${tenant.name} — Tours, caravan parks & destination guides for ${scope}`,
    short_name: tenant.name,
    description: tenant.tagline,
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f3f4f6',
    theme_color: tenant.state_code === 'perth' || tenant.state_code === 'auex' ? '#b45309' : '#0d9488',
    lang: 'en-AU',
    categories: ['travel', 'lifestyle'],
    icons: tenant.brandDir
      ? [
          { src: `${tenant.brandDir}/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: `${tenant.brandDir}/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
        ]
      : [{ src: tenant.ogImage, sizes: '1200x630', type: 'image/webp', purpose: 'any' }],
    shortcuts: [
      { name: 'Destinations', short_name: 'Destinations', url: '/destinations/' },
      { name: 'Caravan parks', short_name: 'Parks', url: '/parks/' },
      { name: 'Tours', short_name: 'Tours', url: '/tours/' },
    ],
  }
}
