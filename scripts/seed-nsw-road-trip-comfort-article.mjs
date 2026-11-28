import { setDefaultResultOrder } from 'node:dns'; setDefaultResultOrder('ipv4first')
import { readFileSync } from 'fs'
import postgres from 'postgres'
// Guest post "How to Make Your Next Long-Distance Road Trip More Comfortable" (client Google Doc 1cdx0TJn..., 24 Nov 2026).
// Client links kept exactly as supplied, rel untouched: our own nswtravel /from-cairns-to-new-south-wales/ (absolute URL),
// cntraveler.com/story/road-trip-snacks ("road trip snacks") and swagcampertrailers.com.au ("quality hybrid caravans";
// their site confirms towed hybrid caravans with beds, ensuite, kitchen). Client photo: Uriel Mont via Pexels, credited.
// Client copy kept except AU fixes (miles -> kilometres, diner -> cafe, cozy -> cosy), "Endnote" H2 renamed, stray "\!"
// escape dropped. Topped up with our checked sections: NSW rest areas every two hours + rest area map + not for camping
// (nsw.gov.au / Service NSW), Driver Reviver, dawn/dusk wildlife (TfNSW), Healthdirect DVT advice, NSW towing rules
// (brakes > 750 kg, breakaway > 2 t, 5-10% coupling load, 100 km/h over 4.5 t GCM, safety chains, L/P1 limits), FAQ.
const SLUG = 'long-distance-road-trip-comfort-tips'
const LEGACY = `/${SLUG}/`
const TITLE = 'How to Make Your Next Long-Distance Road Trip More Comfortable'
// autravel ellipsises seo_title over 45 chars (reference_autravel_article_meta_caps). Focus keyword: "long-distance road trip".
const SEO_TITLE = 'Long-Distance Road Trip Comfort Tips for NSW'
const DESC = 'Make your next long-distance road trip more comfortable: rest stops every two hours, comfy clothes, snacks, good sleep, plus NSW fatigue and towing tips.'
// og:image / twitter:image: the 1200x630 share JPEG cut from the client's Pexels photo (Uriel Mont)
const COVER = 'https://media.bugbitten.com/autravel/articles/nsw/long-distance-road-trip-comfort-tips-share-1200x630.jpg'
const body = readFileSync(process.argv[2], 'utf8').trim()
if (SEO_TITLE.length > 45) { console.error(`seo_title ${SEO_TITLE.length} > 45`); process.exit(1) }
if (DESC.length < 140 || DESC.length > 155) { console.error(`desc ${DESC.length} not 140-155`); process.exit(1) }
if (/\{\{|google\.com\/url/.test(body)) { console.error('body still has a placeholder or a Google redirect link'); process.exit(1) }
if (process.argv[3] === '--check') { console.log('ok', { title: TITLE.length, seo: SEO_TITLE.length, desc: DESC.length }); process.exit(0) }
const sql = postgres(process.env.DATABASE_URL, { prepare: false })
// Never clobber a different article that already owns this slug or path.
const clash = await sql`SELECT slug, legacy_path, source FROM articles
  WHERE state_code='nsw' AND (slug=${SLUG} OR legacy_path=${LEGACY}) AND NOT (slug=${SLUG} AND source='manual')`
if (clash.length) { console.error('slug/path already taken:', clash); await sql.end(); process.exit(2) }
const [row] = await sql`
  INSERT INTO articles (state_code, slug, legacy_path, title, excerpt, body_html, cover_image,
    categories, tags, post_type, status, source, published_at, seo_title, seo_description, author, author_slug)
  VALUES ('nsw', ${SLUG}, ${LEGACY}, ${TITLE}, ${DESC}, ${body}, ${COVER},
    ${sql.json(['Travel'])}, ${sql.json([])}, 'post', 'published', 'manual', now(), ${SEO_TITLE}, ${DESC},
    'Beth Hartley', 'beth-hartley')
  ON CONFLICT (state_code, slug) DO UPDATE SET
    legacy_path=EXCLUDED.legacy_path, title=EXCLUDED.title, excerpt=EXCLUDED.excerpt,
    body_html=EXCLUDED.body_html, cover_image=EXCLUDED.cover_image, categories=EXCLUDED.categories,
    seo_title=EXCLUDED.seo_title, seo_description=EXCLUDED.seo_description,
    author=EXCLUDED.author, author_slug=EXCLUDED.author_slug, status=EXCLUDED.status, updated_at=now()
  RETURNING slug, legacy_path, published_at`
console.log('article:', row)
await sql.end()
