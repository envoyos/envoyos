import { assert, it } from "@effect/vitest"
import { resolveBranding } from "@envoyos/protocol/Branding"
import { releaseAction } from "@envoyos/protocol/Installation"
import { documentFor, manifestFor } from "@envoyos/protocol/Metadata"
import { Layer, Schema } from "effect"
import { applications } from "../../src/config/Applications.ts"
import { enabledModules, validateModules } from "../../src/modules/Applications.ts"

import { alpha, beta, domain } from "../fixtures/Applications.ts"

it("rejects conflicting ownership even if one app is disabled", () => {
  assert.throws(
    () => applications(domain, [alpha, { ...beta, host: alpha.host }], ["beta"]),
    /Duplicate or reserved host/
  )
  assert.throws(() => applications(domain, [{ ...alpha, host: "auth." + domain }]), /reserved host/)
  assert.throws(() => applications(domain, [{ ...alpha, host: "*." + domain }]), /Invalid application host/)
  for (const id of ["home", "os", "alpha-"]) {
    assert.throws(() => applications(domain, [{ ...alpha, id }]))
    assert.throws(() => resolveBranding({ OS_SUBDOMAIN: "alternate" }, [{ id, name: "Alternate" }]))
    assert.isFalse(Schema.is(releaseAction)({ action: "enable", app: id }))
  }

  assert.throws(() => applications(domain, [{ ...alpha, modelRoles: ["_draft"] }]))
  assert.deepStrictEqual(applications(domain, [alpha, beta], ["beta"]), [alpha])
})

it("limits native registrations to enabled apps and rejects ambiguous tool names", () => {
  assert.deepStrictEqual(enabledModules(["alpha"]), [])
  const module = (id: string) => ({
    id,
    mcp: {
      catalogue: [{ name: "list", app: id, kind: "Tool" as const, access: "read" as const, description: "" }],
      registrations: Layer.empty
    },
    runtime: () => ({ worker: Layer.empty, scheduler: Layer.empty, routes: Layer.empty, mcpServices: Layer.empty })
  })

  assert.throws(() => validateModules([module("alpha"), module("beta")]), /Invalid MCP registration/)
  assert.throws(() => validateModules([module("alpha"), module("alpha")]), /Duplicate server module/)
  assert.throws(() => validateModules([{ ...module("alpha"), id: "beta" }]), /Invalid MCP registration/)
})

it("keeps public documents and manifests scoped to enabled applications", () => {
  const products = [{ id: "tide", name: "Tide" }]
  const values = {
    OS_DOMAIN: "example.org",
    TIDE_NAME: "Social",
    TIDE_SUBDOMAIN: "social",
    TIDE_AUDIT_IP_SALT: "private-value"
  }
  const core = resolveBranding({ ...values, OS_APPS: "" }, products)
  assert.isUndefined(core.apps.tide)
  assert.throws(() => resolveBranding({ ...values, TIDE_SUBDOMAIN: "api" }, products))
  const installation = resolveBranding(
    { ...values, AUTH_SEO_TITLE: "</script>Sign in", OS_ICON: "/branding/logo.png" },
    products
  )
  assert.strictEqual(installation.apps.tide?.origin, "https://social.example.org")
  const html = documentFor("<head><title>Account</title></head>", installation, "auth")
  assert.include(html, "https://example.org/auth")
  assert.include(html, "&lt;/script&gt;Sign in")
  assert.notInclude(html, "</script>Sign in")
  assert.notInclude(html, "private-value")
  const manifest = JSON.parse(manifestFor("{\"start_url\":\"/auth\"}", installation.apps.auth!))
  assert.strictEqual(manifest.start_url, "/auth")
  assert.include(manifest.icons[0].src, "/public/branding/logo.png")
})
