/**
 * How a delegated authority decision binds its scope and expiry, and when it limits or asks for approval.
 */
import { assert, it } from "@effect/vitest"

import { evaluate, type Facts } from "../src/Decision.ts"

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
const limited = { decision: "limit", source: "quota", reason: "No remaining allowance" } as const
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
  {
    name: "allows an approved operation",
    facts: { ...agent, approvalRequired: true, approved: true },
    expected: allowed
  },
  {
    name: "holds an unapproved operation for review",
    facts: { ...agent, approvalRequired: true, approved: false },
    expected: { decision: "approval", source: "policy", reason: "Approval required" }
  },
  { name: "allows a positive allowance", facts: { ...agent, remaining: 1 }, expected: allowed },
  { name: "limits a zero allowance", facts: { ...agent, remaining: 0 }, expected: limited },
  { name: "limits a negative allowance", facts: { ...agent, remaining: -1 }, expected: limited },
  { name: "limits a NaN allowance", facts: { ...agent, remaining: Number.NaN }, expected: limited }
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
    name: "an incomplete context before an explicit denial",
    facts: { ...agent, now: Number.NaN, denied: ["entries.read"] },
    expected: { decision: "deny", source: "identity", reason: "Incomplete execution context" }
  },
  {
    name: "an explicit denial before an undeclared operation and approval",
    facts: { ...agent, denied: ["entries.read"], declared: [], approvalRequired: true, approved: true },
    expected: { decision: "deny", source: "policy", reason: "Explicit denial" }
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
  },
  {
    name: "a delegation for another action before an exhausted allowance",
    facts: { ...agent, delegation: { ...delegation, resource: "other" }, remaining: 0 },
    expected: uncovered
  },
  {
    name: "an exhausted allowance before a pending approval",
    facts: { ...agent, remaining: 0, approvalRequired: true },
    expected: limited
  }
]

it.each(order)("reports $name", ({ facts, expected }) => {
  assert.deepEqual(evaluate(facts), expected)
})
