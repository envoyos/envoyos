import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { isBuiltin } from "node:module"
import { join } from "node:path"

const manifest = JSON.parse(readFileSync("package.json", "utf8"))

assert.equal(manifest.name, "@envoyos/" + process.argv[2])
assert.equal(manifest.version, process.argv[3])
assert.equal(manifest.private, false)
assert.equal(manifest.publishConfig.access, "public")
assert.equal(manifest.publishConfig.provenance, true)
assert.equal(manifest.repository.url, "git+https://github.com/envoyos/envoyos.git")
assert.ok(existsSync("LICENSE"))
assert.ok(existsSync("README.md"))
assert.equal(manifest.scripts, undefined)
assert.equal(manifest.devDependencies, undefined)

for (const entry of Object.values(manifest.exports)) {
  assert.equal(entry["workspace-source"], undefined)
  if (manifest.name === "@envoyos/runtime") assert.equal(entry.browser, null)
  for (const [condition, target] of Object.entries(entry)) {
    if (condition === "browser" && target === null) continue
    assert.ok(existsSync(target), target)
  }
}

assert.doesNotMatch(JSON.stringify(manifest), /workspace:|catalog:|file:|link:/)

// The preview kit renders its panel with the public React bindings and UI kit. Every other package builds on the SDK only.
const allowed = manifest.name === "@envoyos/preview" ? ["sdk", "react", "ui"] : ["sdk"]
const platform = new RegExp("^@envoyos/(?:" + allowed.join("|") + ")/[A-Za-z][\\w-]*$")

for (const [name, version] of Object.entries({ ...manifest.dependencies, ...manifest.peerDependencies })) {
  if (name.startsWith("@envoyos/")) {
    assert.ok(allowed.includes(name.slice("@envoyos/".length)), name)
    assert.equal(version, manifest.version)
  }
}

for (const file of readdirSync("dist", { recursive: true })) {
  if (!/\.(js|ts)$/.test(file)) continue

  const source = readFileSync(join("dist", file), "utf8")

  for (const [, specifier] of source.matchAll(/(?:from\s*|import\s*\(?\s*)["']([^"']+)["']/g)) {
    // A package may name its own entry points, as its TSDoc examples do: they resolve through its own exports.
    if (specifier.startsWith(manifest.name + "/")) continue
    if (specifier.startsWith("@envoyos/")) assert.match(specifier, platform, file)
    if (manifest.name !== "@envoyos/runtime") assert.ok(!isBuiltin(specifier), specifier)
  }
}
