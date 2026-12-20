import { assert, it } from "@effect/vitest"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import type { Reference } from "@envoyos/sdk/Resource"
import { Effect } from "effect"
import { createHash, randomUUID } from "node:crypto"

import { pack, plan, restore } from "../src/Portability.ts"

it.effect("remaps cyclic links, blocks unbound references and binds approval to the destination", () =>
  Effect.gen(function*() {
    const installation = InstallationId.make(randomUUID())
    const a: Reference = { installation, kind: "card", id: "a", revision: 3, sensitivity: "private" }
    const b = { ...a, id: "b" }
    const external = { ...a, installation: InstallationId.make(randomUUID()), kind: "photo" }
    const replacement = { ...external, installation: InstallationId.make(randomUUID()), id: "remapped" }
    const archive = yield* pack({
      format: 1,
      installation,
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
    const destination = {
      application: "kanban",
      installation: InstallationId.make(randomUUID()),
      occupied: new Set<string>(),
      allowImport: true,
      availableBytes: 1,
      accepts: (kind: string) => kind === "card"
    }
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
    assert.strictEqual(second.links[0].target.installation, target.installation)
    assert.deepStrictEqual(second.links[1].target, replacement)

    const wrong = yield* Effect.flip(
      restore(archive, { ...target, installation: InstallationId.make(randomUUID()) }, proposal.review, Effect.succeed)
    )
    assert.strictEqual(wrong.reason, "ReviewRequired")
    assert.deepStrictEqual(yield* restore(archive, target, proposal.review, Effect.succeed), proposal)
  }))
