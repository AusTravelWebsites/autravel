import { setDefaultResultOrder } from 'node:dns'; setDefaultResultOrder('ipv4first')
import { readFileSync } from 'fs'
import postgres from 'postgres'
// Guest post "Yarra Valley, Phillip Island or the Great Ocean Road: Which Melbourne Day Trip Suits Your Group?"
// (client Google Doc 1beDg9KY..., supplied by Craig 29 Dec 2026) on aunztravel.com.au (state_code aunz, so it is
// canonical on the aggregator). Client copy kept word for word, with the four client links exactly as supplied
// (Google redirect wrapper removed), rel untouched: buscharter.com.au/bus-hire-melbourne/, penguins.org.au Penguin
// Parade, our own aunztravel /phillip-island/activities/, twelveapostles.org.au. Every client fact was checked against
// Phillip Island Nature Parks, the Twelve Apostles booking site, Visit Great Ocean Road, Zoos Victoria and the NHVR.
// Topped up with our checked sections before the client's "How to decide": penguin arrival times by month (diagram),
// fire danger + closures (Parks Victoria 29 Dec 2026), FAQ x7. Images: 3 OpenAI images (labelled, no people) + diagram
// + share JPEG under autravel/articles/aunz/. Built in /root/autravel-guest/aunz-melbourne-day-trips/.
const SLUG = 'which-melbourne-day-trip-suits-your-group'
const LEGACY = `/${SLUG}/`
const TITLE = 'Yarra Valley, Phillip Island or the Great Ocean Road: Which Melbourne Day Trip Suits Your Group?'
// autravel ellipsises seo_title over 45 chars (reference_autravel_article_meta_caps). Focus keyword: "Melbourne day trip".
const SEO_TITLE = 'Which Melbourne Day Trip Suits Your Group?'
const DESC = 'Yarra Valley, Phillip Island or the Great Ocean Road? Compare drive times, late nights and bookings to choose the Melbourne day trip that suits your group.'
// og:image / twitter:image: the 1200x630 share JPEG cut from the coach-at-the-lookout image (AI-generated, labelled)
const COVER = 'https://media.bugbitten.com/autravel/articles/aunz/which-melbourne-day-trip-suits-your-group-share-1200x630.jpg'
const body = readFileSync(process.argv[2], 'utf8').trim()
if (SEO_TITLE.length > 45) { console.error(`seo_title ${SEO_TITLE.length} > 45`); process.exit(1) }
if (DESC.length < 140 || DESC.length > 155) { console.error(`desc ${DESC.length} not 140-155`); process.exit(1) }
if (/\{[A-Z_]+\}|google\.com\/url/.test(body)) { console.error('body still has a placeholder or a Google redirect link'); process.exit(1) }
if (process.argv[3] === '--check') { console.log('ok', { title: TITLE.length, seo: SEO_TITLE.length, desc: DESC.length, body: body.length }); process.exit(0) }
const sql = postgres(process.env.DATABASE_URL, { prepare: false })
// Never clobber a different article that already owns this slug or path, on this tenant or any other
// (the aggregator serves every tenant's legacy paths).
const clash = await sql`SELECT state_code, slug, legacy_path, source FROM articles
  WHERE (slug=${SLUG} OR legacy_path=${LEGACY}) AND NOT (state_code='aunz' AND slug=${SLUG} AND source='manual')`
if (clash.length) { console.error('slug/path already taken:', clash); await sql.end(); process.exit(2) }
const [row] = await sql`
  INSERT INTO articles (state_code, slug, legacy_path, title, excerpt, body_html, cover_image,
    categories, tags, post_type, status, source, published_at, seo_title, seo_description, author, author_slug)
  VALUES ('aunz', ${SLUG}, ${LEGACY}, ${TITLE}, ${DESC}, ${body}, ${COVER},
    ${sql.json(['Travel', 'Travel Tips'])}, ${sql.json([])}, 'post', 'published', 'manual', now(), ${SEO_TITLE}, ${DESC},
    'Mick Gallagher', 'mick-gallagher')
  ON CONFLICT (state_code, slug) DO UPDATE SET
    legacy_path=EXCLUDED.legacy_path, title=EXCLUDED.title, excerpt=EXCLUDED.excerpt,
    body_html=EXCLUDED.body_html, cover_image=EXCLUDED.cover_image, categories=EXCLUDED.categories,
    seo_title=EXCLUDED.seo_title, seo_description=EXCLUDED.seo_description,
    author=EXCLUDED.author, author_slug=EXCLUDED.author_slug, status=EXCLUDED.status, updated_at=now()
  RETURNING id, slug, legacy_path, published_at`
console.log('article:', row)
await sql.end()
