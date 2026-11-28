#!/usr/bin/env node
/**
 * uk tenant — two legacy pages still say the Bolderwood fallow herd is fed daily from April to
 * September. Forestry England's own deer watch trail page now says "there is no longer a deer
 * sanctuary or feeding station at this location" (checked 5 Nov 2026, while fact-checking the dawn
 * deer-watching guest post). Adds one dated update note to each page; the legacy text is kept as is.
 *
 *   node --env-file=.env.local scripts/edit-newforest-bolderwood-feeding-note.mjs [--apply]
 */
import { setDefaultResultOrder } from 'node:dns'; setDefaultResultOrder('ipv4first')
import { mkdirSync, writeFileSync } from 'fs'
import postgres from 'postgres'

const APPLY = process.argv.includes('--apply')
const FE = 'https://www.forestryengland.uk/bolderwood/deer-watch-trail-bolderwood'
const NEW_POST = '/new-forest-campsites-dawn-deer-watching/'
const EDITS = [
  { path: '/bolderwood-deer-sanctuary/',
    // the legacy HTML has non-breaking spaces around <em>isn't</em>, so anchor on the plain-text tail
    find: 'guaranteed but the herd are fed daily by the local New Forest keeper',
    before: true,
    note: `<p><strong>Update, November 2026:</strong> Forestry England now says there is no longer a deer sanctuary or feeding station at Bolderwood, so the daily feed described below no longer takes place. Its <a href="${FE}">deer watch trail</a> still runs from the car park to a viewpoint over the forest and meadows. For where to stay for an early start, see our guide to <a href="${NEW_POST}">New Forest campsites for dawn deer-watching</a>.</p>` },
  { path: '/deer-watching-in-the-new-forest/',
    // non-breaking spaces again; anchor on a run of the paragraph that has none
    find: 'two places are year-round homes to a herd of fallow deer and a herd of red deer',
    before: false,
    note: `<p><strong>Update, November 2026:</strong> Forestry England now says there is no longer a deer sanctuary or feeding station at Bolderwood, so a sighting there is no longer close to guaranteed. Our guide to <a href="${NEW_POST}">campsites for dawn deer-watching</a> covers where to be at first light instead.</p>` },
]

const sql = postgres(process.env.DATABASE_URL, { prepare: false })
const out = []
for (const e of EDITS) {
  const rows = await sql`SELECT id, body_html FROM articles WHERE state_code='uk' AND legacy_path=${e.path}`
  if (rows.length !== 1) { console.error(`${e.path}: ${rows.length} rows (need 1), aborting`); process.exit(1) }
  const b = rows[0].body_html
  if (b.includes('Update, November 2026')) { console.error(`${e.path}: note already present, aborting`); process.exit(1) }
  const n = b.split(e.find).length - 1
  if (n !== 1) { console.error(`${e.path}: anchor matched ${n}x (need exactly 1), aborting`); process.exit(1) }
  const at = b.indexOf(e.find)
  // insert before the <p> that holds the anchor, or after the </p> that closes it
  const pos = e.before ? b.lastIndexOf('<p>', at) : b.indexOf('</p>', at) + 4
  if (e.before ? pos < 0 || b.slice(pos, at).includes('</p>') : pos < 4) { console.error(`${e.path}: no closing </p>, aborting`); process.exit(1) }
  const next = b.slice(0, pos) + e.note + b.slice(pos)
  if (next.length !== b.length + e.note.length || !next.includes(b.slice(0, pos)) || !next.endsWith(b.slice(pos))) { console.error(`${e.path}: splice check failed`); process.exit(1) }
  out.push({ id: rows[0].id, path: e.path, before: b, next })
  console.log(`${e.path}: anchor matched once; note goes ${e.before ? 'before' : 'after'} it (+${e.note.length} chars, nothing removed)`)
}
if (!APPLY) { console.log('\n(dry run — pass --apply)'); await sql.end(); process.exit(0) }
const BK = '/var/www/backups/newforest-bolderwood-note-20261105'
mkdirSync(BK, { recursive: true, mode: 0o700 })
for (const o of out) {
  writeFileSync(`${BK}/${o.path.replace(/\//g, '')}.before.html`, o.before, { mode: 0o600 })
  await sql`UPDATE articles SET body_html=${o.next}, updated_at=now() WHERE id=${o.id}`
  console.log(`applied ${o.path} (previous body in ${BK})`)
}
await sql.end()
