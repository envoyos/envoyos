import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect } from "effect"

import { checkPins, parsePins, pinProblems } from "../distribution/Images.ts"

const digest = (char: string) => "sha256:" + char.repeat(64)

it.effect("keeps every third-party pin equal to images.Dockerfile and out of host and topology code", () =>
  Effect.gen(function*() {
    assert.deepStrictEqual(yield* checkPins, [])
  }).pipe(Effect.provide(NodeServices.layer)))

it("reports a drifted digest, an unlisted image and a pin in code", () => {
  const pins = parsePins("# pins\nFROM caddy:2.11.9-alpine@" + digest("a") + " AS caddy\n")

  assert.strictEqual(pins.get("caddy")?.ref, "caddy:2.11.9-alpine@" + digest("a"))
  assert.deepStrictEqual(
    pinProblems(
      pins,
      new Map([
        ["infrastructure/web.Dockerfile", "FROM caddy@" + digest("a") + "\nFROM caddy:2.11.9-alpine@" + digest("b")],
        ["infrastructure/compose.yaml", "image: valkey/valkey:9@" + digest("c")]
      ]),
      new Map([["apps/host/src/Edge.ts", "const image = \"caddy@" + digest("a") + "\""]])
    ),
    [
      "infrastructure/web.Dockerfile pins caddy:2.11.9-alpine@" + digest("b") +
      ". Use caddy:2.11.9-alpine@" + digest("a") + " from infrastructure/images.Dockerfile.",
      "infrastructure/compose.yaml pins valkey/valkey:9@" + digest("c") +
      ", which infrastructure/images.Dockerfile does not list.",
      "apps/host/src/Edge.ts pins caddy@" + digest("a") +
      ". Read it from the signed release or infrastructure/images.Dockerfile."
    ]
  )
})
