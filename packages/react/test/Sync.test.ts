/**
 * How the local replica queues edits and applies resets.
 */
import { afterEach, assert, beforeEach, it, vi } from "@effect/vitest"
import type { Changes, Mutation, Pull } from "@envoyos/sdk/Sync"
import { Effect } from "effect"
import { IDBFactory, IDBKeyRange, IDBObjectStore } from "fake-indexeddb"

import { replica } from "../src/Sync.ts"

const scope = { application: "notes", installation: crypto.randomUUID(), principal: "owner", stream: "notes" }
const generation = crypto.randomUUID()

// A server stream of `count` heads, served 500 at a time like `Sync.pull`.
const server = (count: number, fail?: (input: typeof Pull.Type) => boolean) => {
  const heads = Array.from({ length: count }, (_, index) => ({
    id: crypto.randomUUID(),
    revision: index + 1,
    value: { title: "Note " + (index + 1) }
  }))
  const pull = (input: typeof Pull.Type) => {
    if (fail?.(input)) return Effect.fail("offline" as const)

    const after = input.page?.after ?? 0
    const documents = heads.filter((head) => head.revision > after).slice(0, 500)
    return Effect.succeed(
      {
        cursor: { generation, offset: count },
        reset: input.page === undefined,
        documents,
        next: documents.length === 500 ? documents[499]!.revision : null
      } satisfies typeof Changes.Type
    )
  }
  const push = (edit: typeof Mutation.Type) =>
    Effect.succeed({ _tag: "Accepted" as const, operation: edit.operation, revision: 1 })

  return { pull, push }
}

const methods = ["add", "put", "delete", "clear"] as const

// Counts the object store writes made since the last clear, by store name.
const writes = () => {
  const counts: Record<string, number> = {}
  for (const method of methods) {
    for (const store of vi.mocked(IDBObjectStore.prototype[method]).mock.contexts as Array<IDBObjectStore>) {
      counts[store.name] = (counts[store.name] ?? 0) + 1
    }
  }
  return counts
}

beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory())
  vi.stubGlobal("IDBKeyRange", IDBKeyRange)
  for (const method of methods) vi.spyOn(IDBObjectStore.prototype, method)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.effect("queues an edit on a 5,000-document replica by writing one pending record", () =>
  Effect.gen(function*() {
    const local = replica(scope)
    const seeded = yield* local.synchronize(server(5000))
    assert.strictEqual(seeded.documents.length, 5000)
    assert.deepStrictEqual(seeded.cursor, { generation, offset: 5000 })

    vi.clearAllMocks()
    const queued = yield* local.queue({ id: seeded.documents[0]!.id, base: 1, value: { title: "Edited" } })

    assert.deepStrictEqual(writes(), { pending: 1 })
    assert.deepStrictEqual((yield* local.read).pending, [queued])
  }))

it.effect("keeps the previous snapshot until the last page of a reset arrives", () =>
  Effect.gen(function*() {
    const local = replica(scope)
    yield* local.synchronize(server(3))

    const interrupted = yield* Effect.flip(local.synchronize(server(1200, (input) => input.page?.after === 500)))
    assert.strictEqual(interrupted, "offline")
    assert.strictEqual((yield* local.read).documents.length, 3)

    const replaced = yield* local.synchronize(server(1200))
    assert.include(replaced.documents.map((document) => document.revision), 1200)
    assert.strictEqual(replaced.documents.length, 1200)
  }))
