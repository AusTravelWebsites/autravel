#!/usr/bin/env node
/**
 * AI images for the New Forest dawn deer-watching guest post (5 Nov 2026), generated
 * through the ChatGPT connector (OpenAI images API) per Craig's 3 Oct standing rule.
 * The client's doc had no pictures. No people, no text or logos. Each one is captioned
 * "AI-generated image" and stamped trainedAlgorithmicMedia at publish. Reviewed by eye
 * on the contact sheet, never by a Claude vision call.
 *
 *   node scripts/gen-newforest-dawn-deer-images.mjs <out-dir> [key ...]
 */
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'

const KEY = fs.readFileSync('/root/.openai_key', 'utf8').match(/OPENAI_API_KEY=(\S+)/)?.[1]
if (!KEY) { console.error('no OPENAI_API_KEY in /root/.openai_key'); process.exit(1) }
const MODEL = 'gpt-image-2.5-sunburst'
const HOUSE = 'Documentary wildlife photograph in natural light, realistic, southern England setting. No people, no hands, no faces, no human figures or silhouettes. No text, no lettering, no labels, no signs, no logos, no badges, no number plates, no watermarks.'

const SHOTS = [
  { key: 'fallow-deer-at-dawn-on-misty-new-forest-heath', prompt: 'A small herd of six fallow deer in their greyish-brown autumn coats with faint pale spots, one buck with broad flat palmate antlers, grazing at first light on short grass and heather at the edge of an old oak and beech woodland in the New Forest, Hampshire, England, in late October. Low mist lies across the ground, russet bracken at the wood edge, the sky pale gold just before sunrise. Seen from a respectful distance as if through binoculars, the deer occupy the middle distance, natural proportions and correct deer anatomy, four legs each.' },
  // first render drew a VW roundel on the grille and wheel caps; this one asks for an unbadged van seen side-on
  { key: 'campervan-pitched-under-beech-trees-at-dawn', prompt: 'A generic, unbranded modern pop-top campervan seen side-on from about fifteen metres away, plain pale grey paint, a smooth front grille with no emblem or roundel anywhere, plain black steel wheels with no centre caps, no badges, logos or lettering anywhere on the vehicle, parked alone on a grass pitch beneath tall beech and oak trees in a quiet New Forest woodland campsite in Hampshire, England, at dawn in autumn. The roof is raised, a faint warm light shows in one window, light mist hangs between the trunks, fallen leaves and russet bracken on the ground. A pair of binoculars and a steel flask sit on the open side step. Calm, cold, early-morning light.' },
]
const OUT = process.argv[2]
if (!OUT) { console.error('usage: gen-newforest-dawn-deer-images.mjs <out-dir> [key ...]'); process.exit(1) }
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
// contact sheet for an eyes-on review before anything is published
spawnSync('montage', [`${OUT}/*.png`, '-tile', '2x1', '-geometry', '640x427+6+6', `${OUT}/contact-sheet.jpg`], { shell: true })
console.log(`\ncontact sheet: ${OUT}/contact-sheet.jpg`)
