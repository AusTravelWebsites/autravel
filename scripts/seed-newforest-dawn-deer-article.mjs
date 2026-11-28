import { setDefaultResultOrder } from 'node:dns'; setDefaultResultOrder('ipv4first')
import { readFileSync } from 'fs'
import postgres from 'postgres'
// Guest post "Where to Pitch Up in the New Forest for Dawn Deer-Watching" (client Google Doc, their
// caravansforsale.co.uk link kept as supplied, plus our fact-checked sections), 5 Nov 2026.
const SLUG = 'new-forest-campsites-dawn-deer-watching'
const LEGACY = `/${SLUG}/`
// The H1 keeps the client's full title; the template does not truncate it.
const TITLE = 'Where to Pitch Up in the New Forest for Dawn Deer-Watching'
// autravel's article template ellipsises seo_title over 45 chars (reference_autravel_article_meta_caps),
// which is stricter than the toolkit's 60. Focus keyword: "dawn deer-watching".
const SEO_TITLE = 'New Forest Campsites for Dawn Deer-Watching'
const DESC = 'Where to camp in the New Forest for dawn deer-watching: the campsites closest to fallow, red and sika deer, gate times, winter sites and campervan rules.'
// og:image / twitter:image: the 1200x630 share JPEG cut from the body's deer image
const COVER = 'https://media.bugbitten.com/autravel/articles/newforest/new-forest-campsites-dawn-deer-watching-share-1200x630.jpg'
const body = readFileSync(process.argv[2], 'utf8').trim()
if (SEO_TITLE.length > 45) { console.error(`seo_title ${SEO_TITLE.length} > 45`); process.exit(1) }
if (DESC.length < 140 || DESC.length > 155) { console.error(`desc ${DESC.length} not 140-155`); process.exit(1) }
if (/\{\{|google\.com\/url/.test(body)) { console.error('body still has a placeholder or a Google redirect link'); process.exit(1) }
const sql = postgres(process.env.DATABASE_URL, { prepare: false })
// Never clobber a different article that already owns this slug or path.
const clash = await sql`SELECT slug, legacy_path, source FROM articles
  WHERE state_code='uk' AND (slug=${SLUG} OR legacy_path=${LEGACY}) AND NOT (slug=${SLUG} AND source='manual')`
if (clash.length) { console.error('slug/path already taken:', clash); await sql.end(); process.exit(2) }
const [row] = await sql`
  INSERT INTO articles (state_code, slug, legacy_path, title, excerpt, body_html, cover_image,
    categories, tags, post_type, status, source, published_at, seo_title, seo_description, author, author_slug)
  VALUES ('uk', ${SLUG}, ${LEGACY}, ${TITLE}, ${DESC}, ${body}, ${COVER},
    ${sql.json(['Guides'])}, ${sql.json([])}, 'post', 'published', 'manual', now(), ${SEO_TITLE}, ${DESC},
    'Beth Hartley', 'beth-hartley')
  ON CONFLICT (state_code, slug) DO UPDATE SET
    legacy_path=EXCLUDED.legacy_path, title=EXCLUDED.title, excerpt=EXCLUDED.excerpt,
    body_html=EXCLUDED.body_html, cover_image=EXCLUDED.cover_image, categories=EXCLUDED.categories,
    seo_title=EXCLUDED.seo_title, seo_description=EXCLUDED.seo_description,
    author=EXCLUDED.author, author_slug=EXCLUDED.author_slug, status=EXCLUDED.status, updated_at=now()
  RETURNING slug, legacy_path, published_at`
console.log('article:', row)
await sql.end()
