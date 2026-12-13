import { assert, it } from "@effect/vitest"
import { Layer } from "effect"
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
  assert.deepStrictEqual(applications(domain, [alpha, beta], ["beta"]), [alpha])
})

it("limits native registrations to enabled apps and rejects ambiguous tool names", () => {
  assert.deepStrictEqual(enabledModules(["alpha"]), [])
  const [tide] = enabledModules(["tide"])
  assert.strictEqual(tide.id, "tide")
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
