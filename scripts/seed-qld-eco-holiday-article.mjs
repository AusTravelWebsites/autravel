import { setDefaultResultOrder } from 'node:dns'; setDefaultResultOrder('ipv4first')
import { readFileSync } from 'fs'
import postgres from 'postgres'
// Guest post "3 Steps for Enjoying an Eco-Friendly Holiday in Queensland" (client Google Doc, 19 Nov 2026).
// Client copy kept, with these fact fixes checked 19 Nov: Lady Elliot Island's own site says it AIMS for 100%
// renewables (1,000+ solar panels) and stopped selling single-use plastic water bottles in 2012 (the doc said
// "100% solar" and "bans single-use plastic"); "more than 450 national parks with 10 Great Walks" replaced by the
// Queensland Government's "more than 1,000 national parks and other protected areas"; "Brook Falls" -> Purling Brook
// Falls; Daisy Hill is a koala centre, not a sanctuary. Client link evchargerinstallationgoldcoast.com.au kept as
// supplied (anchor = bare domain), Google redirect stripped. Topped up to ~1,570 words with our checked sections
// (TMR Electric Super Highway, GBRMPA EMC from 1 Apr 2026, Ecotourism Australia levels, park permits, Containers for Change).
const SLUG = 'eco-friendly-holiday-queensland'
const LEGACY = `/${SLUG}/`
const TITLE = '3 Steps for Enjoying an Eco-Friendly Holiday in Queensland'
// autravel ellipsises seo_title over 45 chars (reference_autravel_article_meta_caps). Focus keyword: "eco-friendly holiday".
const SEO_TITLE = 'Eco-Friendly Holiday in Queensland: 3 Steps'
const DESC = 'Plan an eco-friendly holiday in Queensland: EV charging on the Electric Super Highway, certified eco stays, the reef charge and low-impact national parks.'
// og:image / twitter:image: the 1200x630 share JPEG cut from the client's Unsplash photo
const COVER = 'https://media.bugbitten.com/autravel/articles/qld/eco-friendly-holiday-queensland-share-1200x630.jpg'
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
    'Sam Davies', 'sam-davies')
  ON CONFLICT (state_code, slug) DO UPDATE SET
    legacy_path=EXCLUDED.legacy_path, title=EXCLUDED.title, excerpt=EXCLUDED.excerpt,
    body_html=EXCLUDED.body_html, cover_image=EXCLUDED.cover_image, categories=EXCLUDED.categories,
    seo_title=EXCLUDED.seo_title, seo_description=EXCLUDED.seo_description,
    author=EXCLUDED.author, author_slug=EXCLUDED.author_slug, status=EXCLUDED.status, updated_at=now()
  RETURNING slug, legacy_path, published_at`
console.log('article:', row)
await sql.end()
