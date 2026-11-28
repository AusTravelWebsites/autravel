import { setDefaultResultOrder } from 'node:dns'; setDefaultResultOrder('ipv4first')
import { readFileSync } from 'fs'
import postgres from 'postgres'
// Guest post "What Every Traveller Should Know Before Visiting Remote Destinations" (client Google Doc,
// 17 Nov 2026). Client copy kept, with AU spelling, three typos fixed ("grazing at vistas", "less
// opportunities", "slow paced"), the split "P|apua New Guinea" link joined and the "Endnote" heading renamed.
// Their links are kept as supplied, Google redirects stripped: papuanewguinea.travel, enelgreenpower.com
// and our own nswtravel article. Topped up to ~1,620 words with our sections, checked 17 Nov against
// qld.gov.au (camping permits, Be Crocwise), AMSA beacons, QLDTraffic and Smartraveller (PNG).
const SLUG = 'visiting-remote-destinations-what-to-know'
const LEGACY = `/${SLUG}/`
// The H1 keeps the client's title (AU spelling); the template does not truncate it.
const TITLE = 'What Every Traveller Should Know Before Visiting Remote Destinations'
// autravel ellipsises seo_title over 45 chars (reference_autravel_article_meta_caps). Focus keyword: "remote destinations".
const SEO_TITLE = 'Visiting Remote Destinations: What to Know'
const DESC = 'Heading to remote destinations? What to research, pack and book, plus road, permit, croc and beacon tips for remote Queensland and Papua New Guinea.'
// og:image / twitter:image: the 1200x630 share JPEG cut from the client's Unsplash photo
const COVER = 'https://media.bugbitten.com/autravel/articles/qld/visiting-remote-destinations-what-to-know-share-1200x630.jpg'
const body = readFileSync(process.argv[2], 'utf8').trim()
if (SEO_TITLE.length > 45) { console.error(`seo_title ${SEO_TITLE.length} > 45`); process.exit(1) }
if (DESC.length < 140 || DESC.length > 155) { console.error(`desc ${DESC.length} not 140-155`); process.exit(1) }
if (/\{\{|google\.com\/url/.test(body)) { console.error('body still has a placeholder or a Google redirect link'); process.exit(1) }
const sql = postgres(process.env.DATABASE_URL, { prepare: false })
// Never clobber a different article that already owns this slug or path.
const clash = await sql`SELECT slug, legacy_path, source FROM articles
  WHERE state_code='qld' AND (slug=${SLUG} OR legacy_path=${LEGACY}) AND NOT (slug=${SLUG} AND source='manual')`
if (clash.length) { console.error('slug/path already taken:', clash); await sql.end(); process.exit(2) }
const [row] = await sql`
  INSERT INTO articles (state_code, slug, legacy_path, title, excerpt, body_html, cover_image,
    categories, tags, post_type, status, source, published_at, seo_title, seo_description, author, author_slug)
  VALUES ('qld', ${SLUG}, ${LEGACY}, ${TITLE}, ${DESC}, ${body}, ${COVER},
    ${sql.json(['Travel'])}, ${sql.json([])}, 'post', 'published', 'manual', now(), ${SEO_TITLE}, ${DESC},
    'Jess Rowe', 'jess-rowe')
  ON CONFLICT (state_code, slug) DO UPDATE SET
    legacy_path=EXCLUDED.legacy_path, title=EXCLUDED.title, excerpt=EXCLUDED.excerpt,
    body_html=EXCLUDED.body_html, cover_image=EXCLUDED.cover_image, categories=EXCLUDED.categories,
    seo_title=EXCLUDED.seo_title, seo_description=EXCLUDED.seo_description,
    author=EXCLUDED.author, author_slug=EXCLUDED.author_slug, status=EXCLUDED.status, updated_at=now()
  RETURNING slug, legacy_path, published_at`
console.log('article:', row)
await sql.end()
