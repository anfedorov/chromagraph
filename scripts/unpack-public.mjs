import { readdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"

const dir = new URL("../public/", import.meta.url)
const names = await readdir(dir)
for (const name of names) {
  if (!name.endsWith(".b64")) continue
  const encoded = await readFile(new URL(name, dir), "utf8")
  await writeFile(new URL(name.slice(0, -4), dir), Buffer.from(encoded, "base64"))
}
