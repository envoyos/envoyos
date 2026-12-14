import { assert, it } from "@effect/vitest"
import type { Reference } from "@envoyos/sdk/Resource"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { pack, plan, restore } from "../src/Portability.ts"

it.effect("remaps cyclic links, blocks unbound references and binds approval to the destination", () =>
  Effect.gen(function*() {
    const installation = randomUUID()
    const a: Reference = { installation, kind: "card", id: "a", revision: 3, sensitivity: "private" }
    const b = { ...a, id: "b" }
    const external = { ...a, installation: randomUUID(), kind: "photo" }
    const replacement = { ...external, installation: randomUUID(), id: "remapped" }
    const archive = yield* pack({
      format: 1,
      installation,
      application: "kanban",
      objects: [],
      records: [
        { origin: a, content: { lane: "new" }, attachments: [], links: [{ relation: "next", target: b }] },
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
    const destination = { application: "kanban", installation: randomUUID(), occupied: new Set<string>() }
    const unresolved = yield* plan(archive, destination)
    assert.strictEqual(unresolved.conflicts.length, 1)

    const target = { ...destination, replacements: [{ from: external, to: replacement }] }
    const proposal = yield* plan(archive, target)
    assert.deepStrictEqual(proposal.conflicts, [])
    const [first, second] = proposal.records
    assert.strictEqual(first.links[0].target.id, second.id)
    assert.strictEqual(second.links[0].target.id, first.id)
    assert.strictEqual(second.links[0].target.installation, target.installation)
    assert.deepStrictEqual(second.links[1].target, replacement)

    const wrong = yield* Effect.flip(
      restore(archive, { ...target, installation: randomUUID() }, proposal.review, Effect.succeed)
    )
    assert.strictEqual(wrong.reason, "ReviewRequired")
    assert.deepStrictEqual(yield* restore(archive, target, proposal.review, Effect.succeed), proposal)
  }))
