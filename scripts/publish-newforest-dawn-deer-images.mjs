#!/usr/bin/env node
/**
 * Images for the New Forest dawn deer-watching guest post (5 Nov 2026) -> R2.
 *  - two ChatGPT-connector images (the client's doc had none), AI provenance stamped as XMP
 *  - one 1200x630 share JPEG for og:image / twitter:image, cut from the deer image
 *  - the toolkit diagram (SVG, site teal palette)
 * File names follow the 18 Oct rule: <what-it-shows>-<W>x<H>.<ext>. WebP only where it is
 * lighter than the JPEG. Refuses to overwrite an existing key: R2 objects are served immutable.
 * Same pattern as publish-newforest-mobile-signal-images.mjs.
 *
 *   node scripts/publish-newforest-dawn-deer-images.mjs <ai-png-dir> <diagram.svg>
 */
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import sharp from 'sharp'
import { S3Client, PutObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3'

const [AI_DIR, DIAGRAM] = process.argv.slice(2)
if (!AI_DIR || !DIAGRAM) { console.error('usage: <ai-png-dir> <diagram.svg>'); process.exit(1) }
const env = Object.fromEntries(fs.readFileSync('/var/www/autravel/.env.local', 'utf8')
  .split('\n').filter(l => l && !l.startsWith('#')).map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)] }))
const s3 = new S3Client({ region: 'auto', endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } })
const BUCKET = 'bugbitten-media', DIR = 'autravel/articles/newforest'
const SLUG = 'new-forest-campsites-dawn-deer-watching'
const exists = async Key => { try { await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key })); return true } catch { return false } }
const put = async (Key, Body, ContentType) => {
  if (await exists(Key)) { console.error(`${Key} already exists, use a new name`); process.exit(3) }
  await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key, Body, ContentType, CacheControl: 'public, max-age=31536000, immutable' }))
  console.log(`${env.R2_PUBLIC_DOMAIN}/${Key}  ${Math.round(Body.length / 1024)} KB`)
}
const tmp = fs.mkdtempSync('/tmp/nf-dawn-deer-')
const AI_XMP = ['-XMP-iptcExt:DigitalSourceType=trainedAlgorithmicMedia',
  '-XMP-dc:Creator=AI-generated (OpenAI gpt-image)', '-XMP-dc:Rights=AI-generated image']
const stamp = file => {
  const r = spawnSync('exiftool', ['-overwrite_original', ...AI_XMP, file], { encoding: 'utf8' })
  if (r.status !== 0) { console.error(`exiftool failed on ${file}: ${(r.stderr || '').trim()}`); process.exit(2) }
}

// Encode at W x H, keep whichever of WebP/JPEG is lighter (or JPEG only), stamp XMP, upload.
async function publish(src, base, w, h, jpegOnly = false) {
  const img = sharp(src).resize(w, h, { fit: 'cover', position: 'center' })
  const jpeg = await img.clone().jpeg({ quality: 82, mozjpeg: true }).toBuffer()
  const webp = jpegOnly ? null : await img.clone().webp({ quality: 82 }).toBuffer()
  const [ext, buf, type] = webp && webp.length <= jpeg.length ? ['webp', webp, 'image/webp'] : ['jpg', jpeg, 'image/jpeg']
  const name = `${base}-${w}x${h}.${ext}`
  const file = `${tmp}/${name}`
  fs.writeFileSync(file, buf)
  stamp(file)
  console.log(`  ${base}: ${webp ? `webp ${Math.round(webp.length / 1024)} KB vs ` : ''}jpeg ${Math.round(jpeg.length / 1024)} KB`)
  await put(`${DIR}/${name}`, fs.readFileSync(file), type)
}

const DEER = `${AI_DIR}/fallow-deer-at-dawn-on-misty-new-forest-heath.png`
await publish(DEER, 'dawn-deer-watching-fallow-deer-misty-new-forest-heath', 1600, 900)
await publish(`${AI_DIR}/campervan-pitched-under-beech-trees-at-dawn.png`, 'dawn-deer-watching-campervan-pitched-under-beech-trees', 1600, 900)
// og:image / twitter:image: JPEG, because Facebook and LinkedIn handle WebP unreliably (image standard item 4)
await publish(DEER, `${SLUG}-share`, 1200, 630, true)

const svg = fs.readFileSync(DIAGRAM)
const m = svg.toString().match(/<svg[^>]*\bwidth="(\d+)" height="(\d+)"/)
if (!m) { console.error('diagram has no width/height'); process.exit(2) }
await put(`${DIR}/new-forest-deer-how-many-and-where-to-look-at-dawn-diagram-${m[1]}x${m[2]}.svg`, svg, 'image/svg+xml')
fs.rmSync(tmp, { recursive: true, force: true })
