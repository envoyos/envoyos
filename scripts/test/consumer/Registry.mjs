// Serve only the six candidate archives, on loopback inside the test container.
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"

const routes = new Map()
const server = createServer((request, response) => {
  const path = decodeURIComponent(request.url.slice(1))
  if (request.method !== "GET" || !routes.has(path)) return response.writeHead(404).end()
  response.setHeader("Content-Type", path.endsWith(".tgz") ? "application/octet-stream" : "application/json")
  response.end(routes.get(path))
})
server.listen(0, "127.0.0.1", () => {
  const registry = "http://127.0.0.1:" + server.address().port + "/"
  for (const id of ["sdk", "runtime", "testing", "react", "ui", "preview"]) {
    const manifest = JSON.parse(readFileSync(id + ".json", "utf8"))
    const archive = readFileSync(id + ".tgz")
    const { name, version } = manifest
    manifest.dist = {
      tarball: registry + id + ".tgz",
      integrity: "sha512-" + createHash("sha512").update(archive).digest("base64")
    }
    routes.set(id + ".tgz", archive)
    routes.set(name, JSON.stringify({ name, "dist-tags": { latest: version }, versions: { [version]: manifest } }))
  }
  process.stdout.write(
    "Local CLI: node " + process.cwd() + "/envoyos.mjs\nProject .npmrc: @envoyos:registry=" + registry + "\n"
  )
  writeFileSync(".npmrc", "@envoyos:registry=" + registry + "\n")
})
