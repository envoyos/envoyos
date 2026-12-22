import { assert, describe, it } from "@effect/vitest"
import { type Address, type DomainStatus, nextDomainStage, problem } from "@envoyos/protocol/Domains"
import { OwnerId } from "@envoyos/sdk/Identifiers"

const address: Address = { domain: "example.com", subdomain: true, wildcard: false, transport: "managed", target: "x" }

const move = (stage: DomainStatus["stage"], changes: ReadonlyArray<string> = [], approved = false): DomainStatus => ({
  operation: "6f1d2c3b-4a5e-4f60-8a71-92b3c4d5e6f7",
  revision: 1,
  address: { ...address, domain: "example.org" },
  before: address,
  labels: [],
  owner: OwnerId.make("7a1c2e40-5b3d-4f6a-8c9e-0d1f2a3b4c5d"),
  stage,
  expires: 1000,
  message: "",
  changes,
  checked: 0,
  automatic: changes.length > 0,
  approved,
  switched: 0
})

describe("nextDomainStage", () => {
  it("follows each step of a move and refuses the rest", () => {
    const cases = [
      [move("dns"), "check", "ready"],
      [move("tls"), "check", "ready"],
      [move("dns", ["Set A for example.org"]), "approve", "ready"],
      [move("dns", ["Set A for example.org"], true), "approve", undefined],
      [move("dns"), "approve", undefined],
      [move("ready"), "activate", "verify"],
      [move("dns"), "activate", undefined],
      [move("verify"), "confirm", "confirmed"],
      [move("verify"), "check", undefined],
      [move("switching"), "check", undefined],
      [move("ready"), "confirm", undefined],
      [move("verify"), "cancel", "rolledBack"],
      [move("confirmed"), "cancel", undefined],
      [move("rolledBack"), "check", undefined]
    ] as const

    assert.deepStrictEqual(
      cases.map(([status, step]) => nextDomainStage(status, step, 0)),
      cases.map(([, , stage]) => stage)
    )
  })

  it("rolls back every step once the move expired", () => {
    assert.strictEqual(nextDomainStage(move("verify"), "confirm", 1000), "rolledBack")
  })
})

describe("problem", () => {
  const next: Address = { ...address, domain: "example.org", transport: "proxy" }

  it("rejects IPv6 targets without an address", () => {
    assert.deepStrictEqual(
      [":", "::", "2001:db8::1"].map((target) => problem(address, { ...next, target }, [])),
      ["Enter the address of your edge or proxy.", "Enter the address of your edge or proxy.", undefined]
    )
  })
})
