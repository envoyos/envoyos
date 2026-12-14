import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { resolveBranding } from "@envoyos/protocol/Branding"
import { documentFor } from "@envoyos/protocol/Metadata"
import { ConfigProvider, Effect } from "effect"

import { apiOrigin, resolveOrigin } from "../../apps/cli/src/Contexts.ts"
import { hosts } from "../../apps/worker/src/Pairing.ts"

it.effect("checks the sibling API for a Home subdomain and preserves installations rooted at home", () =>
  Effect.gen(function*() {
    for (const settings of [
      { OS_DOMAIN: "example.org", OS_HOME_SUBDOMAIN: "home" },
      { OS_DOMAIN: "home.example.org", OS_HOME_SUBDOMAIN: "" }
    ]) {
      const installation = resolveBranding(settings, ":8443")
      const environment = ConfigProvider.layer(ConfigProvider.fromUnknown({ ...settings, HTTPS_PORT: "8443" }))
      const configured = yield* resolveOrigin("", "").pipe(Effect.provide(environment))
      assert.deepStrictEqual(yield* hosts.pipe(Effect.provide(environment)), {
        auth: configured + "/identity/",
        server: installation.origins.api + "/worker/"
      })
      assert.strictEqual(configured, "https://home.example.org:8443")
      const html = documentFor("<head></head>", installation, "home")
      assert.strictEqual(apiOrigin(configured, html), installation.origins.api)
    }
  }).pipe(Effect.provide(NodeServices.layer)))
