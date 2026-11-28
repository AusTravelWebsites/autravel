import { setDefaultResultOrder } from 'node:dns'; setDefaultResultOrder('ipv4first')
import { readFileSync } from 'fs'
import postgres from 'postgres'
// Guest post "Pram or Baby Carrier" (client Google Doc 1fc_w9oD..., 24 Nov 2026). Client links kept exactly as
// supplied, rel untouched: shop.artipoppe.com/au/baby-carrier-denim ("denim baby carrier") and
// shop.artipoppe.com/au/baby-carrier-leopard ("leopard baby carrier"); their own pages confirm woven cotton
// jacquard denim and a woven (not printed) leopard design. Client copy kept word for word except: title trimmed
// 76 -> 68 for the gate; "Rainforest boardwalks in the Daintree" -> "Rainforest walking tracks" (the main
// Daintree boardwalks, e.g. Baral Marrjanga, are graded for strollers); "a shaded spot for naps" -> "for
// supervised naps" (Product Safety Australia / Red Nose safe-sleep guidance). Topped up with our checked
// sections: graded rainforest walks (Qld Parks), TICKS (Product Safety Australia), M position (Healthy Hips
// Australia), Cancer Council UV/sunscreen, Red Nose pram covers, airline prams, Qld child restraint rules, FAQ.
const SLUG = 'pram-or-baby-carrier-queensland-trip'
const LEGACY = `/${SLUG}/`
const TITLE = 'Pram or Baby Carrier: What to Pack for a Queensland Trip with a Baby'
// autravel ellipsises seo_title over 45 chars (reference_autravel_article_meta_caps). Focus keyword: "pram or baby carrier".
const SEO_TITLE = 'Pram or Baby Carrier for a Queensland Trip?'
const DESC = 'Pram or baby carrier for a Queensland trip? How beaches, rainforest tracks and heat decide it, plus safe babywearing, sun rules and hire-car baby seats.'
// og:image / twitter:image: the 1200x630 share JPEG cut from the carrier image (AI-generated, labelled)
const COVER = 'https://media.bugbitten.com/autravel/articles/qld/pram-or-baby-carrier-queensland-trip-share-1200x630.jpg'
const body = readFileSync(process.argv[2], 'utf8').trim()
if (SEO_TITLE.length > 45) { console.error(`seo_title ${SEO_TITLE.length} > 45`); process.exit(1) }
if (DESC.length < 140 || DESC.length > 155) { console.error(`desc ${DESC.length} not 140-155`); process.exit(1) }
if (/\{\{|google\.com\/url/.test(body)) { console.error('body still has a placeholder or a Google redirect link'); process.exit(1) }
if (process.argv[3] === '--check') { console.log('ok', { title: TITLE.length, seo: SEO_TITLE.length, desc: DESC.length }); process.exit(0) }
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
