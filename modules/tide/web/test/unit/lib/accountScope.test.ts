import { assert, describe, it } from "@effect/vitest"
import { AccountId } from "@envoyos/tide-domain/Ids"
import { accountsInScope, toggleScope } from "../../../src/lib/accountScope.ts"

const a = AccountId.make("account_01jf8zq3m27ab8c4d5e6f7g8ha")
const b = AccountId.make("account_01jf8zq3m27ab8c4d5e6f7g8hb")
const c = AccountId.make("account_01jf8zq3m27ab8c4d5e6f7g8hc")
const gone = AccountId.make("account_01jf8zq3m27ab8c4d5e6f7g8hd")

describe("toggleScope", () => {
  it("from all, picking one shows only it", () => {
    assert.deepStrictEqual(toggleScope([], a, [a, b, c]), [a])
  })

  it("picking a second adds it", () => {
    assert.deepStrictEqual(toggleScope([a], b, [a, b, c]), [a, b])
  })

  it("putting one back removes it", () => {
    assert.deepStrictEqual(toggleScope([a, b], a, [a, b, c]), [b])
  })

  it("putting back the only one shows all", () => {
    assert.deepStrictEqual(toggleScope([a], a, [a, b, c]), [])
  })

  it("picking the last one not shown shows all", () => {
    assert.deepStrictEqual(toggleScope([a, b], c, [a, b, c]), [])
  })
})

describe("accountsInScope", () => {
  const accounts = [{ id: a }, { id: b }, { id: c }]

  it("all: every account", () => {
    assert.deepStrictEqual(accountsInScope(accounts, []), accounts)
  })

  it("some picked: those, in the accounts' order", () => {
    assert.deepStrictEqual(accountsInScope(accounts, [c, a]), [{ id: a }, { id: c }])
  })

  it("only accounts that are gone: every account", () => {
    assert.deepStrictEqual(accountsInScope(accounts, [gone]), accounts)
  })
})
