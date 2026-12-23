/**
 * How a stored override reads after its definition's version changes.
 */
import { assert, it } from "@effect/vitest"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"

import type { Definition } from "../src/Definitions.ts"
import { effective, type Subject } from "../src/Settings.ts"

const owner = OwnerId.make("00000000-0000-4000-8000-000000000001")

// Version 2 stores the zone under a field, where version 1 stored the bare name.
const zone: Definition = {
  key: "zone",
  application: "system",
  version: 2,
  kind: "preference",
  scopes: ["owner"],
  schema: Schema.Struct({ name: Schema.String }),
  fallback: { name: "UTC" },
  migrate: (value, from) => from === 1 ? { name: value } : value
}

const subject = (definition: Definition): Subject => ({
  kind: "owner",
  id: owner,
  app: "system",
  device: "",
  definition
})

const stored = (version: number, value: Schema.Json) => ({
  owner,
  key: "zone",
  scope: "owner" as const,
  target: "",
  version,
  revision: 1,
  value
})

it.effect("reads a version 1 override through the definition's migration", () =>
  Effect.gen(function*() {
    const read = yield* effective(subject(zone), 1, [stored(1, "Europe/Paris")])

    assert.deepStrictEqual(read, { key: "zone", revision: 1, value: { name: "Europe/Paris" }, source: "owner" })
  }))

it.effect("falls back to the default for an override of a version the definition cannot migrate", () =>
  Effect.gen(function*() {
    const { migrate: _, ...unmigrated } = zone
    const old = yield* effective(subject(unmigrated), 1, [stored(1, "Europe/Paris")])
    const newer = yield* effective(subject(zone), 1, [stored(3, { name: "Europe/Paris", region: "eu" })])

    assert.deepStrictEqual(old, { key: "zone", revision: 1, value: { name: "UTC" }, source: "default" })
    assert.deepStrictEqual(newer, { key: "zone", revision: 1, value: { name: "UTC" }, source: "default" })
  }))
