/**
 * The linked reference apps install in `pnpm dev`, and `--link-all` grants every use Linked Beta declares of Linked
 * Alpha, with the contract digests the fixture client sends.
 */
import { assert, it } from "@effect/vitest"
import { Effect, Redacted } from "effect"

import { application as alpha } from "../../fixtures/linked/alpha/app.ts"
import { application as beta } from "../../fixtures/linked/beta/app.ts"
import { Alpha } from "../../fixtures/linked/beta/shared/Alpha.ts"
import { localApplication } from "../dev/Applications.ts"
import { localLinks } from "../dev/Links.ts"

const discover = (manifest: object) =>
  localApplication({
    root: "/fixtures/linked",
    tag: "local",
    image: "sha256:" + "a".repeat(64),
    port: "22000",
    vault: Redacted.make("test")
  }, JSON.stringify({ application: manifest }))

it.effect("links Linked Beta to every use Linked Alpha offers", () =>
  Effect.gen(function*() {
    const provider = yield* discover(alpha)
    const caller = yield* discover(beta)
    const { links, grants } = localLinks([provider, caller])

    assert.deepStrictEqual(links.map(({ kind, name, version }) => kind + " " + name + " " + version), [
      "operation create_note 1",
      "operation get_note 1",
      "events note.updated 1",
      "references * 0"
    ])
    assert.deepStrictEqual(links.slice(0, 2).map((link) => link.contract), [
      Alpha.operations.create_note.v1.digest,
      Alpha.operations.get_note.v1.digest
    ])
    assert.deepStrictEqual(grants.get(caller.id), [
      "apps.call",
      "events.subscribe",
      "intents.create",
      "jobs.run",
      "references.resolve",
      "search.index"
    ])
  }))
