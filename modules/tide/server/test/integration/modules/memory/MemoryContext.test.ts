import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Memory } from "../../../../src/modules/memory/Memory.ts"
import { MemoryContext } from "../../../../src/modules/memory/MemoryContext.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { pillarsEntry } from "../../../fixtures/Memory.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const OWNER = { kind: "owner" } as const

// Only active entries with no expiry: `Memory.test.ts` sweeps every user's expiring entries and old proposals.
layer(TestFeatures)("MemoryContext", (it) => {
  describe("context", () => {
    it.effect("an account's brief from its memory: the fields written, no others", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        yield* (yield* Memory).write(user.id, OWNER, {
          scope: "account",
          kind: "brief",
          field: "voice",
          account: account.id,
          text: "Calm, technical.",
          source: "owner"
        })
        yield* (yield* Memory).write(user.id, OWNER, pillarsEntry(account.id, ["Effect", "TypeScript"]))

        const document = yield* (yield* MemoryContext).context(user.id, { account: account.id })

        assert.strictEqual(
          document.text,
          `# Context for @sample123

Today is 1970-01-01.

## Brief for @sample123

- Voice: Calm, technical.
- Pillars: Effect, TypeScript`
        )
      }))

    it.effect("another user's memory: never in one's own context or list", () =>
      Effect.gen(function*() {
        const memory = yield* Memory
        const owner = yield* ownerFixture
        const other = yield* ownerFixture
        yield* memory.write(owner.user.id, OWNER, {
          scope: "you",
          kind: "fact",
          text: "I work at Namespace.",
          source: "owner"
        })

        const document = yield* (yield* MemoryContext).context(other.user.id, {})
        const listed = yield* memory.list(other.user.id, {})

        assert.deepStrictEqual([document.text, listed.items], ["# Context\n\nToday is 1970-01-01.", []])
      }))
  })
})
