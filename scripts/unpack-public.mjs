import { createHash } from "node:crypto"
import { readdir, readFile, writeFile } from "node:fs/promises"

const publicDir = new URL("../public/", import.meta.url)
const sources = [new URL("../public/", import.meta.url), new URL("../photo-src/", import.meta.url)]

// A one-character transcription error still decodes to the right length.
// Only publish a photograph whose bytes match the original file.
const expectedSha256 = {
  "samples.jpg": "198f46a583c0d354807d9d48681dc2099aad47af531d51af9604273a6b118402",
  "alt.jpg": "6377c08b714341d8a4319e92a485dea14b5ee5b600936d10a5f8bff13685b574",
  "og.jpg": "54fd6171d247901a710d4fb435992a26a7f0af49ebf489d13beabeb5ba8163be",
  "x-banner.jpg": "de1f908d685194016f4b252b3284c0c61d1dcca558acb1a2020af981f24e8608",
}

async function loadFixes() {
  const fixes = new Map()
  let text
  try {
    text = await readFile(new URL("../photo-src/fixes.tsv", import.meta.url), "utf8")
  } catch {
    return fixes
  }
  for (const line of text.split("\n")) {
    if (!line || line.startsWith("#")) continue
    const [name, indexText, ch] = line.split("\t")
    const index = Number(indexText)
    if (!name || !Number.isInteger(index) || ch == null || ch.length !== 1) continue
    const list = fixes.get(name) ?? []
    list.push([index, ch])
    fixes.set(name, list)
  }
  return fixes
}

function applyFixes(text, name, fixes) {
  const list = fixes.get(name)
  if (!list?.length) return text
  const chars = text.split("")
  for (const [index, ch] of list) chars[index] = ch
  return chars.join("")
}

const fixes = await loadFixes()

for (const dir of sources) {
  let names
  try {
    names = (await readdir(dir)).sort()
  } catch {
    continue
  }

  const groups = new Map()
  for (const name of names) {
    if (name.endsWith(".b64")) {
      groups.set(name.slice(0, -4), [new URL(name, dir)])
      continue
    }
    const match = /^(.*)\.b64\.(\d+)$/.exec(name)
    if (!match) continue
    const list = groups.get(match[1]) ?? []
    list.push(new URL(name, dir))
    groups.set(match[1], list)
  }

  for (const [base, urls] of groups) {
    urls.sort((a, b) => a.pathname.localeCompare(b.pathname))
    let encoded = ""
    for (const url of urls) {
      const part = decodeURIComponent(url.pathname.split("/").pop())
      encoded += applyFixes((await readFile(url, "utf8")).replace(/\s+/g, ""), part, fixes)
    }
    const bytes = Buffer.from(encoded, "base64")
    const digest = createHash("sha256").update(bytes).digest("hex")
    const expected = expectedSha256[base]
    if (expected != null && digest !== expected) {
      console.warn(`skip ${base}: sha256 ${digest} != ${expected}`)
      continue
    }
    await writeFile(new URL(base, publicDir), bytes)
  }
}
