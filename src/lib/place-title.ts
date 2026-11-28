/**
 * Old WordPress listing pages were titled with the section word alone ("Accommodation", "Specials", "Travel Guide"),
 * so every town's copy rendered the same <title> and H1: on 1 Nov 2026 NSW Travel had 41 pages titled
 * "Accommodation · NSW Travel", 41 "Specials", 41 "Travel Guide" (830 of 1,480 pages shared a title).
 * When a title is just a section word, prefix the place the URL belongs to: /armidale/accommodation/ ->
 * "Armidale Accommodation". Anything else is returned unchanged.
 */
import { db } from '@/lib/db'
import type { StateCode } from '@/lib/tenants'

// Path segments that group places rather than name one.
const HUBS = new Set(['all-queensland-islands', 'articles', 'directory', 'destinations', 'listing', 'listings', 'category',
  'travel', 'queensland', 'new-south-wales', 'tasmania', 'victoria', 'northern-territory', 'western-australia', 'south-australia'])

const SECTION = new RegExp('^(?:accommodation|specials|travel-guide|guide|events|apartments|real-estate|activities|luxury-holidays|'
  + 'resorts|transfers|attractions|backpackers|backpackers-hostels|cruises|tours|day-tours|hotels|motels|hotels-motels|hotels-and-motels|'
  + 'caravan-parks|camping|restaurants|dining|shopping|weather|maps?|nightlife|car-hire|hire-cars|golf|fishing|holiday-homes|'
  + 'holiday-rentals|bed-and-breakfast|b-b|bed-breakfast|things-to-do|family-holidays|weddings|conferences|spas?|beaches|walks|'
  + 'transport|getting-there|history|information|info|serviced-apartments|cottages|cabins|lodges|farm-stays|retreats|villas|'
  + 'youth-hostels|skiing|snow|wineries|markets|festivals|whale-watching|diving|snorkelling|surfing)$')

const slugify = (s: string) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
const titleCase = (slug: string) => slug.split('-').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ')

export async function placeTitle(title: string, legacyPath: string | null | undefined, state: StateCode | null): Promise<string> {
  if (!title || !legacyPath) return title
  const words = title.trim().split(/\s+/)
  if (words.length > 3 || !SECTION.test(slugify(title))) return title
  const segs = legacyPath.split('/').filter(Boolean).map(s => { try { return decodeURIComponent(s).toLowerCase() } catch { return s.toLowerCase() } })
  if (segs.length < 2) return title
  // Every segment before the page's own, minus hubs and other section words ("accommodation-17" counts as one).
  const cands = segs.slice(0, -1).filter(s => !HUBS.has(s) && !SECTION.test(s.replace(/-\d+$/, '')) && /^[a-z0-9-]+$/.test(s))
  if (!cands.length) return title
  let place = ''
  try {
    const rows = await db<Array<{ slug: string; name: string }>>`
      SELECT slug, name FROM autravel.destinations
       WHERE active = true AND (${state}::text IS NULL OR state_code = ${state}::text) AND slug = ANY(${cands}::text[])`
    const bySlug = new Map(rows.map(r => [r.slug, r.name]))
    for (let i = cands.length - 1; i >= 0; i--) { if (bySlug.has(cands[i])) { place = bySlug.get(cands[i])!; break } }
  } catch { /* fall back to the URL's own words */ }
  if (!place) place = titleCase(cands[cands.length - 1])
  if (!place || title.toLowerCase().includes(place.toLowerCase())) return title
  return `${place} ${title.trim()}`
}
