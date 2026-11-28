#!/usr/bin/env node
/**
 * AI images for the qld guest post "Pram or Baby Carrier" (24 Nov 2026), generated through the
 * ChatGPT connector (OpenAI images API) per Craig's 3 Oct standing rule. The client's doc had no
 * pictures. No people, babies, hands, text or logos. Captioned "AI-generated image" and stamped
 * trainedAlgorithmicMedia by image-name.mjs prepare --ai. Reviewed by eye on the contact sheet.
 *
 *   node scripts/gen-qld-pram-carrier-images.mjs <out-dir> [key ...]
 */
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'

const KEY = fs.readFileSync('/root/.openai_key', 'utf8').match(/OPENAI_API_KEY=(\S+)/)?.[1]
if (!KEY) { console.error('no OPENAI_API_KEY in /root/.openai_key'); process.exit(1) }
const MODEL = 'gpt-image-2.5-sunburst'
const HOUSE = 'Realistic documentary travel photograph in natural light, Queensland, Australia. No people, no babies, no children, no hands, no faces, no human figures or silhouettes. No text, no lettering, no labels, no signs, no logos, no brand marks, no watermarks.'

const SHOTS = [
  { key: 'rainforest-walking-track-timber-steps', prompt: 'A narrow rainforest walking track in tropical north Queensland climbing a flight of rough timber-edged earth steps between huge buttress-rooted trees, fan palms, tree ferns, strangler figs and hanging lawyer-cane vines. Leaf litter on the path, exposed roots crossing it, dappled morning light breaking through the canopy, humid green atmosphere. Seen from the bottom of the steps looking up the track.' },
  { key: 'woven-cotton-baby-carrier-sun-hat-shaded-bench', prompt: 'An empty soft-structured baby carrier made of plain indigo woven cotton denim fabric, with padded shoulder straps and a broad waist belt, laid neatly on a weathered timber bench in the deep shade of a pandanus tree beside a tropical Queensland beach. A small wide-brimmed white cotton baby sun hat and a steel water bottle sit beside it. Pale sand and turquoise water in soft focus behind. The carrier is generic and unbranded with no labels or tags visible.' },
  { key: 'compact-travel-stroller-riverside-path', prompt: 'An empty lightweight compact travel stroller, generic and unbranded, plain charcoal fabric with its canopy pulled forward, parked on a wide smooth concrete riverside footpath shaded by large fig trees, beside a broad brown river. A distant subtropical city skyline of mid-rise towers across the water in soft focus, late afternoon golden light, a timber bench and a bubbler beside the path.' },
]
const OUT = process.argv[2]
if (!OUT) { console.error('usage: gen-qld-pram-carrier-images.mjs <out-dir> [key ...]'); process.exit(1) }
fs.mkdirSync(OUT, { recursive: true })
const only = process.argv.slice(3)

for (const s of SHOTS.filter(s => !only.length || only.includes(s.key))) {
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: MODEL, prompt: `${s.prompt} ${HOUSE}`, size: '1536x1024', n: 1 }),
    signal: AbortSignal.timeout(240_000),
  })
  const j = await res.json().catch(() => ({}))
  if (!res.ok || !j.data?.[0]?.b64_json) { console.error(`${s.key}: ${res.status} ${j.error?.message || ''}`); process.exit(2) }
  const png = Buffer.from(j.data[0].b64_json, 'base64')
  fs.writeFileSync(`${OUT}/${s.key}.png`, png)
  console.log(`${s.key}: generated (${Math.round(png.length / 1024)} KB)`)
}
spawnSync('montage', [`${OUT}/*.png`, '-tile', '3x1', '-geometry', '640x427+6+6', `${OUT}/contact-sheet.jpg`], { shell: true })
console.log(`\ncontact sheet: ${OUT}/contact-sheet.jpg`)
