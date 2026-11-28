/**
 * The host whose page is the original for a row.
 *
 * aunztravel.com.au (the aggregator) serves the other sites' articles, destinations, parks, tours and distance
 * pages at the SAME paths, word for word. Until 1 Nov 2026 each copy declared itself canonical, so the network
 * competed with itself in Google (7,315 copies of state pages; 90% of QLD Travel's). Craig approved pointing the
 * copies at the sites that own them: on the aggregator, a page built from another tenant's row (the 7 state sites,
 * Perth Tourism, The Australian Explorer, New Forest) gets that site's host as canonical. Elsewhere: own host.
 */
import { TENANTS, type StateCode } from '@/lib/tenants'

/** Tenant codes that own their rows on their own host (everything except the aggregator). */
export const OWNER_SITE_CODES: StateCode[] = (Object.keys(TENANTS) as StateCode[]).filter(c => !TENANTS[c].aggregator)

export function canonicalHost(tenant: { host: string; aggregator?: boolean }, rowState: string | null | undefined): string {
  if (tenant.aggregator && rowState && (OWNER_SITE_CODES as string[]).includes(rowState)) return TENANTS[rowState as StateCode].host
  return tenant.host
}
