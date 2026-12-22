import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"

const [profile, mode] = process.argv.slice(2)
const readPublic = (path) => {
  const text = readFileSync(path, "utf8")
  assert.ok(!/DATABASE_URL|ENVOYOS_CREDENTIAL|postgres(?:ql)?:\/\/|BEGIN (?:RSA )?PRIVATE KEY/.test(text), path)
  return text
}

const manifest = JSON.parse(readPublic("dist/manifest.json"))
assert.equal(manifest.profile, profile)
assert.equal(manifest.surfaces.includes("worker"), profile === "background")
assert.equal(manifest.surfaces.includes("web"), mode !== "headless")
assert.equal(existsSync("dist/server"), profile !== "static")
assert.equal(existsSync("dist/web"), mode !== "headless")
if (profile === "static") {
  assert.equal(manifest.database, undefined)
  assert.deepEqual(manifest.capabilities, { required: [], optional: [] })
  assert.equal(existsSync("node_modules/@envoyos/runtime"), false)
}

if (mode !== "headless") {
  assert.match(readPublic("dist/web/index.html"), /src="\/assets\/[^"]+-[\w-]{8,}\.js"/)
  for (const file of readdirSync("dist/web", { recursive: true })) {
    if (/\.(?:js|css|json|map|html)$/.test(file)) readPublic("dist/web/" + file)
  }

  // Published packages ship builds, not sources, so the styles must come from scanning those builds. The first class is
  // rendered by the system kit's button, the second by the preview panel.
  const styles = (chunk) =>
    readdirSync("dist/web/assets")
      .filter((file) => file.startsWith(chunk + "-") && file.endsWith(".css"))
      .map((file) => readFileSync("dist/web/assets/" + file, "utf8"))
      .join("")
  const kit = /\.pointer-coarse\\:before\\:absolute/
  if (mode === "system") assert.match(styles("index"), kit)
  if (profile !== "static") {
    assert.match(styles("PreviewPanel"), kit)
    assert.match(styles("PreviewPanel"), /\.aria-current\\:bg-selected/)
  }
}
