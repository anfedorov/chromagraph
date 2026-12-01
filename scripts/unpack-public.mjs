import { readdir, readFile, writeFile } from "node:fs/promises"

const publicDir = new URL("../public/", import.meta.url)
const sources = [new URL("../public/", import.meta.url), new URL("../photo-src/", import.meta.url)]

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
    for (const url of urls) encoded += (await readFile(url, "utf8")).replace(/\s+/g, "")
    await writeFile(new URL(base, publicDir), Buffer.from(encoded, "base64"))
  }
}
