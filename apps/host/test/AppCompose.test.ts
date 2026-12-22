/**
 * The Compose file the host renders for each app.
 */
import { assert, it } from "@effect/vitest"
import { presets } from "@envoyos/protocol/DiagnosticsHost"

import { composeFile, Deployment } from "../src/AppCompose.ts"

it("keeps operator settings outside the release and gives generated credentials precedence", () => {
  const app = {
    project: "primary",
    id: Deployment.fields.id.make("f29364ca-1158-4589-973a-027d2486aabb"),
    slug: "journal",
    origin: "https://journal.example.org",
    issuer: "https://api.example.org",
    version: "1.0.0",
    image: "example",
    port: 4101,
    manual: false
  }
  const logging = { maxSizeMegabytes: 25, maxFiles: 5 }
  const restored = composeFile({ ...app, project: "restored", managed: true }, presets.Standard, logging)
  assert.deepEqual(restored.services.app.logging, { options: { "max-size": "25m", "max-file": "5" } })
  assert.notStrictEqual(restored.name, composeFile(app, presets.Standard, logging).name)
  assert.notDeepEqual(restored.networks, composeFile(app, presets.Standard, logging).networks)
  const isolated = composeFile({ ...app, managed: true, outbound: [] }, presets.Standard, logging)
  assert.isFalse("outbound" in isolated.networks)
  assert.isFalse("outbound" in isolated.services.app.networks)
  assert.isTrue("outbound" in restored.networks)
  assert.isFalse("ports" in restored.services.app)
  assert.equal(restored.services.app.environment.ENVOYOS_TRANSPORT, "private")
  assert.equal(restored.services.app.environment.ENVOYOS_ISSUER, app.issuer)
  assert.containsSubset(restored.networks, { front: { external: true, name: restored.name + "_front" } })
  assert.equal(composeFile(app, presets.Standard, logging).services.app.environment.ENVOYOS_TRANSPORT, "public")
  assert.equal(
    composeFile({ ...app, manual: true }, presets.Standard, logging).services.app.environment.ENVOYOS_TRANSPORT,
    "public"
  )
  assert.deepEqual(composeFile(app, presets.Standard, logging).services.app.env_file, [
    { path: "../settings.env", required: false, format: "raw" },
    { path: "./app.env", format: "raw" }
  ])
  assert.isUndefined(composeFile({ ...app, manual: true }, presets.Standard, logging).services.app.env_file)
})
