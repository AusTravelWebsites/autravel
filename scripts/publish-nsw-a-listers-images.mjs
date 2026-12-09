#!/usr/bin/env node
/**
 * Images for the nswtravel guest post "Where Sydney's A-Listers Go When They Need a Weekend Away" (9 Dec 2026) -> R2.
 *  - client photos from the Google Doc: Cape Byron / Wategos aerial (also the share card) and Remarkable Rocks.
 *    The doc's third photo (couple at a clifftop pool under sharp peaks, placed under the qualia section) was NOT
 *    used: its mountains are not Hamilton Island's, so it would mislabel the resort.
 *  - one real Wikimedia Commons photo for Lord Howe Island (credit + licence in XMP and the caption).
 * File names follow the 18 Oct rule: <what-it-shows>-<W>x<H>.<ext>. WebP only where it is lighter than the JPEG.
 * Credit goes in via sharp withXmp (exiftool is not installed on syd1 since the move; the older scripts' exiftool step
 * would fail). Refuses to overwrite an existing key: R2 objects are served immutable. Same pattern as publish-nsw-campervan-images.mjs.
 *
 *   [DRY=1] node scripts/publish-nsw-a-listers-images.mjs <photo-dir>
 *   (photo-dir holds doc-1.jpg, doc-3.jpg from the doc and lord-howe-from-north.jpg from Commons)
 */
import fs from 'node:fs'
import sharp from 'sharp'
import { S3Client, PutObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3'

const [PHOTO_DIR] = process.argv.slice(2)
if (!PHOTO_DIR) { console.error('usage: <photo-dir>'); process.exit(1) }
const env = Object.fromEntries(fs.readFileSync('/var/www/autravel/.env.local', 'utf8')
  .split('\n').filter(l => l && !l.startsWith('#')).map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)] }))
const s3 = new S3Client({ region: 'auto', endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } })
const BUCKET = 'bugbitten-media', DIR = 'autravel/articles/nsw'
const exists = async Key => { try { await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key })); return true } catch { return false } }
const DRY = process.env.DRY === '1' // DRY=1: write the files to <photo-dir>/out for a look, upload nothing
const put = async (Key, Body, ContentType) => {
  if (DRY) { fs.mkdirSync(`${PHOTO_DIR}/out`, { recursive: true }); fs.writeFileSync(`${PHOTO_DIR}/out/${Key.split('/').pop()}`, Body); console.log(`DRY ${Key}  ${Math.round(Body.length / 1024)} KB  exists on R2: ${await exists(Key)}`); return }
  if (await exists(Key)) { console.error(`${Key} already exists, use a new name`); process.exit(3) }
  await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key, Body, ContentType, CacheControl: 'public, max-age=31536000, immutable' }))
  console.log(`${env.R2_PUBLIC_DOMAIN}/${Key}  ${Math.round(Body.length / 1024)} KB`)
}

// Encode at w x h, keep whichever of WebP/JPEG is lighter (XMP credit embedded), return [name, buffer, type].
async function encode(src, base, w, h, xmp) {
  let img = sharp(src).rotate().resize(w, h, { fit: 'cover', position: 'centre' })
  if (xmp) img = img.withXmp(xmp)
  const webp = await img.clone().webp({ quality: 82 }).toBuffer()
  const jpeg = await img.clone().jpeg({ quality: 82, mozjpeg: true }).toBuffer()
  const [ext, buf, type] = webp.length <= jpeg.length ? ['webp', webp, 'image/webp'] : ['jpg', jpeg, 'image/jpeg']
  if (xmp && !(await sharp(buf).metadata()).xmp) { console.error(`${base}: XMP credit did not survive encoding`); process.exit(2) }
  return [`${base}-${w}x${h}.${ext}`, buf, type]
}
const esc = v => String(v).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]))
const credit = (creator, rights, source) => `<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/">
<dc:creator><rdf:Seq><rdf:li>${esc(creator)}</rdf:li></rdf:Seq></dc:creator>
<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${esc(rights)}</rdf:li></rdf:Alt></dc:rights>
<dc:source>${esc(source)}</dc:source>
<photoshop:Credit>${esc(creator)} via Wikimedia Commons</photoshop:Credit>
</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`
const jobs = [
  [`${PHOTO_DIR}/lord-howe-from-north.jpg`, 'lord-howe-island-mount-lidgbird-mount-gower-from-mount-eliza', 1600, 1064,
    credit('Fanny Schertzer', 'CC BY 2.5', 'https://commons.wikimedia.org/wiki/File:Lord_Howe_Island_from_North.jpg')],
  [`${PHOTO_DIR}/doc-1.jpg`, 'cape-byron-lighthouse-wategos-beach-aerial', 1600, 1066, null],
  [`${PHOTO_DIR}/doc-3.jpg`, 'remarkable-rocks-kangaroos-kangaroo-island', 1600, 1066, null],
]
for (const [src, base, w, h, xmp] of jobs) {
  const [name, body, type] = await encode(src, base, w, h, xmp)
  await put(`${DIR}/${name}`, body, type)
}
// og:image / twitter:image: 1200x630 JPEG cut from the client's Cape Byron aerial
const share = await sharp(`${PHOTO_DIR}/doc-1.jpg`).rotate().resize(1200, 630, { fit: 'cover', position: 'centre' }).jpeg({ quality: 84, mozjpeg: true }).toBuffer()
await put(`${DIR}/cape-byron-lighthouse-wategos-beach-aerial-share-1200x630.jpg`, share, 'image/jpeg')
