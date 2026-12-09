import { setDefaultResultOrder } from 'node:dns'; setDefaultResultOrder('ipv4first')
import { readFileSync } from 'fs'
import postgres from 'postgres'
// Guest post "Where Sydney's A-Listers Go When They Need a Weekend Away" (client Google Doc 1BG_ce2F..., 9 Dec 2026).
// Client links kept exactly as supplied, rel untouched: aircharterservice.com.au ("charter a plane"), australia.com Lord
// Howe guide ("World Heritage-listed island"), raes.com.au, nationalparks.nsw.gov.au Wategos Beach, hamiltonisland.com.au
// qualia. Client copy kept except the H2 typo "Quite" -> "Quiet". Facts checked against the lodges' own sites, the Lord
// Howe Island Board, Lord Howe Island Tourism, Ballina Byron and Hamilton Island airports and the SA Tourism Commission.
// Client photos: Cape Byron aerial + Remarkable Rocks; their third photo (pool under peaks that are not Hamilton Island)
// left out. Lord Howe photo: Fanny Schertzer, Wikimedia Commons, CC BY 2.5. Topped up with our checked sections: at-a-
// glance table, flying in (LHIB entry + 888 m daylight runway + levy, Ballina itinerant bays, Hamilton, Kingscote 2018),
// Mt Gower guide rule / Mt Eliza closure / Cape Byron track, FAQ x6. Images: publish-nsw-a-listers-images.mjs.
const SLUG = 'sydney-a-listers-weekend-away'
const LEGACY = `/${SLUG}/`
const TITLE = "Where Sydney's A-Listers Go When They Need a Weekend Away"
// autravel ellipsises seo_title over 45 chars (reference_autravel_article_meta_caps). Focus keyword: "weekend away".
const SEO_TITLE = "Where Sydney's A-Listers Spend a Weekend Away"
// the client's own meta description, 152 chars
const DESC = "Discover where Sydney's A-listers go for a weekend away, from Byron Bay's most discreet hotel to Lord Howe Island, where privacy is the ultimate luxury."
// og:image / twitter:image: the 1200x630 share JPEG cut from the client's Cape Byron aerial
const COVER = 'https://media.bugbitten.com/autravel/articles/nsw/cape-byron-lighthouse-wategos-beach-aerial-share-1200x630.jpg'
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
    'Sam Davies', 'sam-davies')
  ON CONFLICT (state_code, slug) DO UPDATE SET
    legacy_path=EXCLUDED.legacy_path, title=EXCLUDED.title, excerpt=EXCLUDED.excerpt,
    body_html=EXCLUDED.body_html, cover_image=EXCLUDED.cover_image, categories=EXCLUDED.categories,
    seo_title=EXCLUDED.seo_title, seo_description=EXCLUDED.seo_description,
    author=EXCLUDED.author, author_slug=EXCLUDED.author_slug, status=EXCLUDED.status, updated_at=now()
  RETURNING slug, legacy_path, published_at`
console.log('article:', row)
await sql.end()
