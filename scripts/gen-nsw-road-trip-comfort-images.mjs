#!/usr/bin/env node
/**
 * AI images for the nsw guest post "How to Make Your Next Long-Distance Road Trip More Comfortable" (24 Nov 2026), generated through the
 * ChatGPT connector (OpenAI images API) per Craig's 3 Oct standing rule. The client's doc had no
 * pictures. No people, babies, hands, text or logos. Captioned "AI-generated image" and stamped
 * trainedAlgorithmicMedia by image-name.mjs prepare --ai. Reviewed by eye on the contact sheet.
 *
 *   node scripts/gen-nsw-road-trip-comfort-images.mjs <out-dir> [key ...]
 */
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'

const KEY = fs.readFileSync('/root/.openai_key', 'utf8').match(/OPENAI_API_KEY=(\S+)/)?.[1]
if (!KEY) { console.error('no OPENAI_API_KEY in /root/.openai_key'); process.exit(1) }
const MODEL = 'gpt-image-2.5-sunburst'
const HOUSE = 'Realistic documentary travel photograph in natural light, New South Wales, Australia, right-hand-drive vehicles. No people, no babies, no children, no hands, no faces, no human figures or silhouettes. No text, no lettering, no labels, no signs, no logos, no brand marks, no watermarks.'

const SHOTS = [
  { key: 'highway-rest-area-picnic-shelter-morning', prompt: 'A roadside highway rest area in rural New South Wales in early morning light: a timber picnic shelter with a table and bench seats, a small toilet block, tall eucalyptus trees, and a generic unbadged dusty station wagon parked nearby with its tailgate open showing a cooler bag and water bottles inside. A two-lane country highway curves past golden paddocks and low hills in the background. Calm, fresh, long shadows.' },
  { key: 'hybrid-caravan-bush-campsite-dusk', prompt: 'A generic unbranded off-road hybrid caravan with a plain white and charcoal body, no decals, badges or lettering anywhere, its roll-out awning extended and a warm light glowing in one window, parked on a grassy bush campsite beneath river red gums beside a slow inland river in New South Wales at dusk. Two folding camp chairs and a small camp table sit under the awning. Pink and orange sky, quiet atmosphere.' },
  { key: 'road-trip-snack-box-cooler-bag-travel-pillow', prompt: 'Still life on the back seat of a car on a road trip: an insulated cooler bag, two refillable stainless steel water bottles, an open lunch box with sliced fruit, crackers, mixed nuts and wrapped sandwiches, and a grey memory foam travel neck pillow. Soft daylight through the side window, a blurred view of green countryside outside. Generic unbranded items.' },
]
const OUT = process.argv[2]
if (!OUT) { console.error('usage: gen-nsw-road-trip-comfort-images.mjs <out-dir> [key ...]'); process.exit(1) }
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
