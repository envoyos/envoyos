import { assert, it } from "@effect/vitest"
import type { Pin } from "@envoyos/sdk/Resource"
import { Effect } from "effect"
import { createHash } from "node:crypto"

import { pack, plan, restore } from "../src/Portability.ts"

const destination = {
  application: "kanban",
  occupied: new Set<string>(),
  allowImport: true,
  availableBytes: 1,
  accepts: (kind: string) => kind === "card"
}

it.effect("imports into a reinstalled application by its manifest id", () =>
  Effect.gen(function*() {
    const a: Pin = { app: "kanban", kind: "card", id: "a", revision: 2 }
    const b: Pin = { ...a, id: "b" }
    const archive = yield* pack({
      format: 1,
      application: "kanban",
      objects: [],
      records: [
        { origin: a, content: {}, attachments: [], links: [{ relation: "next", target: b }] },
        { origin: b, content: {}, attachments: [], links: [] }
      ]
    })

    const report = yield* plan(archive, { ...destination, availableBytes: 0 })

    assert.deepStrictEqual(report.conflicts, [])
    assert.deepStrictEqual(report.records[0].links[0].target, { ...b, id: report.records[1].id, revision: 1 })
  }))

it.effect("remaps cyclic links, blocks unbound references and binds approval to the destination", () =>
  Effect.gen(function*() {
    const a: Pin = { app: "kanban", kind: "card", id: "a", revision: 3 }
    const b = { ...a, id: "b" }
    const external: Pin = { app: "photos", kind: "photo", id: "a", revision: 3 }
    const replacement = { ...external, id: "remapped" }
    const archive = yield* pack({
      format: 1,
      application: "kanban",
      objects: [{
        id: "doc",
        name: "doc.txt",
        mediaType: "text/plain",
        base64: "YQ==",
        sha256: createHash("sha256").update("a").digest("hex")
      }],
      records: [
        { origin: a, content: { lane: "new" }, attachments: ["doc"], links: [{ relation: "next", target: b }] },
        {
          origin: b,
          content: { lane: "done" },
          attachments: [],
          links: [
            { relation: "previous", target: a },
            { relation: "image", target: external }
          ]
        }
      ]
    })
    const unresolved = yield* plan(archive, destination)
    assert.strictEqual(unresolved.conflicts.length, 1)

    const target = { ...destination, replacements: [{ from: external, to: replacement }] }
    const proposal = yield* plan(archive, target)
    assert.deepStrictEqual(proposal.conflicts, [])
    assert.strictEqual(proposal.bytesRequired, 1)
    for (const change of [{ availableBytes: 0 }, { allowImport: false }, { accepts: () => false }]) {
      const blocked = { ...target, ...change }
      assert.isNotEmpty((yield* plan(archive, blocked)).conflicts)
      const error = yield* Effect.flip(
        restore(archive, blocked, proposal.review, () => Effect.die("applied blocked archive"))
      )
      assert.strictEqual(error.reason, "ReviewRequired")
    }

    const [first, second] = proposal.records
    assert.strictEqual(first.links[0].target.id, second.id)
    assert.strictEqual(second.links[0].target.id, first.id)
    assert.strictEqual(second.links[0].target.app, "kanban")
    assert.deepStrictEqual(second.links[1].target, replacement)

    const wrong = yield* Effect.flip(
      restore(archive, { ...target, application: "photos" }, proposal.review, Effect.succeed)
    )
    assert.strictEqual(wrong.reason, "ReviewRequired")
    assert.deepStrictEqual(yield* restore(archive, target, proposal.review, Effect.succeed), proposal)
  }))
