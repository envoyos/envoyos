import tailwindcss from "@tailwindcss/vite"
import assert from "node:assert/strict"
import { readFileSync, realpathSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { build } from "vite"

const types = [
  "import { GlassPane } from \"@envoyos/glass-ui\"",
  "const surface: import(\"react\").ElementType = GlassPane"
]
const browser = ["export { GlassPane } from \"@envoyos/glass-ui\""]
const local = createRequire(import.meta.url)
for (const id of readFileSync("../libraries.txt", "utf8").trim().split("\n")) {
  const manifest = JSON.parse(readFileSync("../" + id + ".json", "utf8"))
  const consumer = createRequire(realpathSync("node_modules/" + manifest.name + "/package.json"))
  for (const peer of Object.keys(manifest.peerDependencies)) {
    assert.equal(consumer.resolve(peer), local.resolve(peer), peer)
  }
  for (const path of Object.keys(manifest.exports)) {
    const specifier = manifest.name + path.slice(1)
    if (!path.endsWith(".css")) types.push("import type {} from \"" + specifier + "\"")
    if (id === "runtime" || id === "testing") await import(specifier)
    else browser.push("import \"" + specifier + "\"")
  }
}
for (const name of ["@envoyos/react-host/Owner", "@envoyos/client", "@envoyos/sdk/dist/Access.js"]) {
  assert.throws(() => local.resolve(name))
}
writeFileSync("test/Exports.ts", types.join("\n"))
writeFileSync("browser.js", browser.join("\n"))
await build({
  configFile: false,
  plugins: [tailwindcss()],
  logLevel: "error",
  build: {
    write: false,
    rolldownOptions: {
      input: "browser.js",
      treeshake: false,
      onwarn(warning, warn) {
        if (warning.message.includes("externalized for browser compatibility")) throw new Error(warning.message)
        warn(warning)
      }
    }
  }
})
