import { assert, it } from "@effect/vitest"
import { evaluate } from "../src/Decision.ts"

it("binds delegated authority to a principal, operation, resource, installation, destination and expiry", () => {
  for (const subject of ["worker", "agent", "guest", "installation", "device"] as const) {
    const scope = {
      subject,
      principal: "user",
      installation: "journal",
      operation: "entries.read",
      resource: "item",
      destination: "archive"
    }
    const delegation = { ...scope, expires: 100, revoked: false }
    const facts = {
      ...scope,
      now: 99,
      active: true,
      accessible: true,
      declared: [scope.operation],
      granted: [scope.operation],
      delegation
    }
    assert.strictEqual(evaluate(facts).decision, "allow")
    for (const change of [
      { now: 100 },
      { principal: "another" },
      { installation: "tasks" },
      { operation: "entries.write" },
      { destination: "other" },
      { resource: "other" },
      { active: false },
      { accessible: false },
      { delegation: { ...delegation, revoked: true } },
      { granted: [] },
      { declared: [] },
      { denied: [scope.operation], approved: true }
    ]) {
      assert.strictEqual(evaluate({ ...facts, ...change }).decision, "deny")
    }
    assert.strictEqual(evaluate({ ...facts, remaining: 0 }).decision, "limit")
    assert.strictEqual(evaluate({ ...facts, approvalRequired: true }).decision, "approval")
  }
})
