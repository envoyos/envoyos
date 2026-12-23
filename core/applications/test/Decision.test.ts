/**
 * How a delegated authority decision binds its scope and expiry, and the order its checks deny in.
 */
import { assert, it } from "@effect/vitest"

import { evaluate, type Facts } from "../src/Decision.ts"

it("binds delegated authority to a principal, operation, resource, installation and expiry", () => {
  for (const subject of ["worker", "agent", "guest", "installation", "device"] as const) {
    const scope = {
      subject,
      principal: "user",
      installation: "journal",
      operation: "entries.read",
      resource: "item"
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
      { resource: "other" },
      { active: false },
      { accessible: false },
      { delegation: { ...delegation, revoked: true } },
      { granted: [] },
      { declared: [] }
    ]) {
      assert.strictEqual(evaluate({ ...facts, ...change }).decision, "deny")
    }
  }
})

const owner: Facts = {
  now: 99,
  installation: "journal",
  active: true,
  subject: "owner",
  principal: "user",
  operation: "entries.read",
  resource: "item",
  declared: ["entries.read"],
  granted: ["entries.read"],
  accessible: true
}

const delegation = {
  installation: "journal",
  subject: "agent",
  principal: "user",
  operation: "entries.read",
  resource: "item",
  expires: 100,
  revoked: false
} as const

const agent: Facts = { ...owner, subject: "agent", delegation }

interface Case {
  readonly name: string
  readonly facts: Facts
  readonly expected: ReturnType<typeof evaluate>
}

const allowed = { decision: "allow", source: "policy", reason: "Current grants cover this action" } as const
const uncovered = { decision: "deny", source: "delegation", reason: "Delegation does not cover this action" } as const

const decisions: ReadonlyArray<Case> = [
  { name: "allows the owner without a delegation", facts: owner, expected: allowed },
  {
    name: "refuses an agent without a delegation",
    facts: { ...owner, subject: "agent" },
    expected: { decision: "deny", source: "delegation", reason: "Missing or revoked delegation" }
  },
  {
    name: "refuses a delegation issued to another subject",
    facts: { ...agent, delegation: { ...delegation, subject: "worker" } },
    expected: uncovered
  },
  {
    name: "checks a delegation the owner presents",
    facts: { ...owner, delegation: { ...delegation, operation: "entries.write" } },
    expected: uncovered
  },
  { name: "allows an agent with a matching delegation", facts: agent, expected: allowed }
]

it.each(decisions)("$name", ({ facts, expected }) => {
  assert.deepEqual(evaluate(facts), expected)
})

const order: ReadonlyArray<Case> = [
  {
    name: "an inactive installation before an incomplete context",
    facts: { ...agent, active: false, principal: "" },
    expected: { decision: "deny", source: "installation", reason: "Installation is inactive" }
  },
  {
    name: "an incomplete context before an undeclared operation",
    facts: { ...agent, now: Number.NaN, declared: [] },
    expected: { decision: "deny", source: "identity", reason: "Incomplete execution context" }
  },
  {
    name: "an undeclared operation before a missing grant",
    facts: { ...agent, declared: [], granted: [] },
    expected: { decision: "deny", source: "manifest", reason: "Operation was not declared" }
  },
  {
    name: "a missing grant before an unavailable resource",
    facts: { ...agent, granted: [], accessible: false },
    expected: { decision: "deny", source: "owner", reason: "Permission has not been granted" }
  },
  {
    name: "an unavailable resource before a missing delegation",
    facts: { ...owner, subject: "agent", accessible: false },
    expected: { decision: "deny", source: "resource", reason: "Resource is unavailable to this principal" }
  },
  {
    name: "a revoked delegation before an expired one",
    facts: { ...agent, delegation: { ...delegation, revoked: true, expires: 99 } },
    expected: { decision: "deny", source: "delegation", reason: "Missing or revoked delegation" }
  },
  {
    name: "an expired delegation before one for another action",
    facts: { ...agent, delegation: { ...delegation, expires: 99, operation: "entries.write" } },
    expected: { decision: "deny", source: "delegation", reason: "Delegation expired" }
  }
]

it.each(order)("reports $name", ({ facts, expected }) => {
  assert.deepEqual(evaluate(facts), expected)
})
