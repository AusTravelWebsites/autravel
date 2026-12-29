import { setDefaultResultOrder } from 'node:dns'; setDefaultResultOrder('ipv4first')
import { readFileSync } from 'fs'
import postgres from 'postgres'
// Guest post "How to Plan a Hunter Valley Day Trip From Sydney for a Group" (client .docx on Google Drive 1hnU4a20...,
// supplied by Craig 29 Dec 2026) on nswtravel.com.au. Client copy kept word for word, with the four client links exactly
// as supplied, rel untouched: winecountry.com.au how-to-get-here, buscharter.com.au/bus-hire-sydney/, nhvr.gov.au
// work-and-rest, our own nswtravel /hunter-valley/attractions/. Client facts checked against the Hunter Valley Wine and
// Tourism Association, NHVR, Tyrrell's, Audrey Wilkinson and Destination NSW. Topped up with our checked sections:
// turn-offs (diagram), venues that publish group terms, FAQ x7. Images: 3 OpenAI images (labelled, no people) + diagram
// + share JPEG under autravel/articles/nsw/. Built in /root/autravel-guest/nsw-hunter-valley-group/.
const SLUG = 'hunter-valley-day-trip-from-sydney-for-groups'
const LEGACY = `/${SLUG}/`
const TITLE = 'How to Plan a Hunter Valley Day Trip From Sydney for a Group'
// autravel ellipsises seo_title over 45 chars. Focus keyword: "Hunter Valley day trip".
const SEO_TITLE = 'Hunter Valley Day Trip From Sydney for Groups'
const DESC = 'Planning a Hunter Valley day trip from Sydney for a group? How to time the drive, sort transport, find wineries that seat everyone and book lunch first.'
// og:image / twitter:image: 1200x630 share JPEG cut from the coach-by-the-vines image (AI-generated, labelled)
const COVER = 'https://media.bugbitten.com/autravel/articles/nsw/hunter-valley-day-trip-from-sydney-for-groups-share-1200x630.jpg'
const body = readFileSync(process.argv[2], 'utf8').trim()
if (SEO_TITLE.length > 45) { console.error(`seo_title ${SEO_TITLE.length} > 45`); process.exit(1) }
if (DESC.length < 140 || DESC.length > 155) { console.error(`desc ${DESC.length} not 140-155`); process.exit(1) }
if (/\{[A-Z_]+\}|google\.com\/url/.test(body)) { console.error('body still has a placeholder or a Google redirect link'); process.exit(1) }
const sql = postgres(process.env.DATABASE_URL, { prepare: false })
// Never clobber a different article that already owns this slug or path, on this tenant or any other.
const clash = await sql`SELECT state_code, slug, legacy_path, source FROM articles
  WHERE (slug=${SLUG} OR legacy_path=${LEGACY}) AND NOT (state_code='nsw' AND slug=${SLUG} AND source='manual')`
if (clash.length) { console.error('slug/path already taken:', clash); await sql.end(); process.exit(2) }
if (process.argv[3] === '--check') { console.log('ok', { title: TITLE.length, seo: SEO_TITLE.length, desc: DESC.length, body: body.length }); await sql.end(); process.exit(0) }
const [row] = await sql`
  INSERT INTO articles (state_code, slug, legacy_path, title, excerpt, body_html, cover_image,
    categories, tags, post_type, status, source, published_at, seo_title, seo_description, author, author_slug)
  VALUES ('nsw', ${SLUG}, ${LEGACY}, ${TITLE}, ${DESC}, ${body}, ${COVER},
    ${sql.json(['Travel'])}, ${sql.json([])}, 'post', 'published', 'manual', now(), ${SEO_TITLE}, ${DESC},
    'Mick Gallagher', 'mick-gallagher')
  ON CONFLICT (state_code, slug) DO UPDATE SET
    legacy_path=EXCLUDED.legacy_path, title=EXCLUDED.title, excerpt=EXCLUDED.excerpt,
    body_html=EXCLUDED.body_html, cover_image=EXCLUDED.cover_image, categories=EXCLUDED.categories,
    seo_title=EXCLUDED.seo_title, seo_description=EXCLUDED.seo_description,
    author=EXCLUDED.author, author_slug=EXCLUDED.author_slug, status=EXCLUDED.status, updated_at=now()
  RETURNING id, slug, legacy_path, published_at`
console.log('article:', row)
await sql.end()
