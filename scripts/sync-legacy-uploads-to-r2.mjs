#!/usr/bin/env node
// Copy a tenant's legacy WordPress uploads dir to R2 so the local copy can be
// trimmed. Objects land at media.bugbitten.com/autravel/legacy-wp/<state>/<path>
// — the fallback in src/app/wp-content/uploads/[...path]/route.ts serves them
// for any file no longer on disk.
//
//   node scripts/sync-legacy-uploads-to-r2.mjs qld            # upload missing
//   node scripts/sync-legacy-uploads-to-r2.mjs qld --verify   # compare only, writes manifest
//   ... --only <list.txt>                                      # just the paths in the list
//
// Idempotent: lists the prefix once and skips keys whose size already matches.
// --verify writes /root/autravel-legacy-r2/<state>-verified.txt (one relative
// path per line) listing every local file confirmed present in R2 at the same size.
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'fs'
import { readdir, readFile } from 'fs/promises'
import { join, extname } from 'path'
import { S3Client, PutObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3'

const DIRS = {
  qld: '/home/qldtravel/public_html/wp-content/uploads',
  nsw: '/home/nswtravel/public_html/wp-content/uploads',
  nt: '/home/nttravel/public_html/wp-content/uploads',
  wa: '/home/western/public_html/wp-content/uploads',
  sa: '/home/satravel/public_html/wp-content/uploads',
  tas: '/home/tastravel/public_html/wp-content/uploads',
  vic: '/home/victravel/public_html/wp-content/uploads',
  aunz: '/home/aunztravelcom/public_html/wp-content/uploads',
  uk: '/home/newforest/public_html/wp-content/uploads',
  perth: '/home/perth/public_html/wp-content/uploads',
  auex: '/home/theaustralian/public_html/wp-content/uploads',
}
const MIME = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.avif': 'image/avif', '.ico': 'image/x-icon', '.bmp': 'image/bmp',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf',
  '.json': 'application/json', '.txt': 'text/plain', '.css': 'text/css',
  '.woff': 'font/woff', '.woff2': 'font/woff2',
}
// Never publish server-side code or config from the old WP tree.
const SKIP_EXT = new Set(['.php', '.htaccess', '.html', '.htm', '.ini', '.log', '.sql', '.zip', '.gz'])

const state = process.argv[2]
const verifyOnly = process.argv.includes('--verify')
const base = DIRS[state]
if (!base) { console.error(`usage: sync-legacy-uploads-to-r2.mjs <${Object.keys(DIRS).join('|')}> [--verify]`); process.exit(1) }

const env = Object.fromEntries(
  readFileSync('/var/www/autravel/.env.local', 'utf8')
    .split('\n').filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, '')] })
)
const BUCKET = env.R2_BUCKET_NAME || 'bugbitten-media'
const PREFIX = `autravel/legacy-wp/${state}/`
const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
})

async function walk(dir, rel = '', out = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name
    if (e.isDirectory()) await walk(join(dir, e.name), r, out)
    else if (e.isFile() && !SKIP_EXT.has(extname(e.name).toLowerCase()) && !e.name.startsWith('.')) out.push(r)
  }
  return out
}

console.log(`[${state}] listing R2 ${PREFIX} …`)
const remote = new Map()
let token
do {
  const res = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: PREFIX, ContinuationToken: token }))
  for (const o of res.Contents || []) remote.set(o.Key.slice(PREFIX.length), o.Size)
  token = res.IsTruncated ? res.NextContinuationToken : undefined
} while (token)
console.log(`[${state}] ${remote.size} objects already in R2`)

// --only <file>: restrict to the relative paths listed in <file> (one per line).
const onlyIdx = process.argv.indexOf('--only')
let files = await walk(base)
if (onlyIdx > 0) {
  const only = new Set(readFileSync(process.argv[onlyIdx + 1], 'utf8').split('\n').filter(Boolean))
  files = files.filter(f => only.has(f))
}
console.log(`[${state}] ${files.length} local files`)

const todo = []
const verified = []
for (const rel of files) {
  const size = statSync(join(base, rel)).size
  if (remote.get(rel) === size) verified.push(rel)
  else todo.push({ rel, size })
}
console.log(`[${state}] ${verified.length} match, ${todo.length} to upload`)

if (verifyOnly) {
  mkdirSync('/root/autravel-legacy-r2', { recursive: true, mode: 0o700 })
  const out = `/root/autravel-legacy-r2/${state}-verified.txt`
  writeFileSync(out, verified.join('\n') + '\n', { mode: 0o600 })
  console.log(`[${state}] wrote ${out}`)
  process.exit(todo.length ? 2 : 0)
}

let done = 0, failed = 0, bytes = 0
const started = Date.now()
async function put({ rel, size }) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      await s3.send(new PutObjectCommand({
        Bucket: BUCKET,
        Key: PREFIX + rel,
        Body: await readFile(join(base, rel)),
        ContentLength: size,
        ContentType: MIME[extname(rel).toLowerCase()] || 'application/octet-stream',
        CacheControl: 'public, max-age=31536000, immutable',
      }))
      bytes += size
      return
    } catch (e) {
      if (attempt === 4) { failed++; console.error(`FAIL ${rel}: ${e.name} ${e.message}`) }
      else await new Promise(r => setTimeout(r, 1000 * attempt))
    }
  }
}
let i = 0
await Promise.all(Array.from({ length: Number(process.env.CONCURRENCY) || 32 }, async () => {
  while (i < todo.length) {
    const job = todo[i++]
    await put(job)
    if (++done % 5000 === 0) {
      const s = (Date.now() - started) / 1000
      console.log(`[${state}] ${done}/${todo.length} ${(bytes / 1e9).toFixed(2)} GB ${(done / s).toFixed(0)}/s`)
    }
  }
}))
console.log(`[${state}] finished: ${done - failed} uploaded, ${failed} failed, ${(bytes / 1e9).toFixed(2)} GB in ${((Date.now() - started) / 60000).toFixed(1)} min`)
process.exit(failed ? 1 : 0)
