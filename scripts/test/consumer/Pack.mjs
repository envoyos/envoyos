import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { isBuiltin } from "node:module"
import { join } from "node:path"

const manifest = JSON.parse(readFileSync("package.json", "utf8"))
delete manifest.devDependencies
delete manifest.scripts
delete manifest.files
for (const entry of Object.values(manifest.exports)) {
  delete entry["workspace-source"]
  for (const target of Object.values(entry)) assert.ok(existsSync(target), target)
}
assert.doesNotMatch(JSON.stringify(manifest), /workspace:|catalog:|file:|link:/)
for (const name of Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies })) {
  if (name.startsWith("@envoyos/")) assert.equal(name, "@envoyos/sdk")
}
for (const file of readdirSync("dist", { recursive: true })) {
  if (!/\.(js|ts)$/.test(file)) continue
  const source = readFileSync(join("dist", file), "utf8")
  for (const [, specifier] of source.matchAll(/(?:from\s*|import\s*\(?\s*)["']([^"']+)["']/g)) {
    if (specifier.startsWith("@envoyos/")) assert.match(specifier, /^@envoyos\/sdk\/[A-Z]\w*$/, file)
    if (manifest.name !== "@envoyos/runtime") assert.ok(!isBuiltin(specifier), specifier)
  }
}
writeFileSync("package.json", JSON.stringify(manifest, null, 2) + "\n")
