/**
 * Vault records and channel fingerprints are stored, so values made by this release must keep reading the same.
 */
import { assert, it } from "@effect/vitest"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { Effect, Redacted } from "effect"

import { keyRing } from "../src/Vault.ts"

const ring = keyRing(Redacted.make(JSON.stringify({ current: "k1", keys: { k1: "09".repeat(32) } })))

const record = {
  id: "record-1",
  owner: OwnerId.make("00000000-0000-4000-8000-000000000001"),
  service: "notifications",
  purpose: "destination",
  version: "k1",
  createdAt: 0,
  rotatedAt: null,
  suspended: false,
  // Sealed by plain `node:crypto` in the version 1 layout, with the record bound as associated data.
  ciphertext: "AQMDAwMDAwMDAwMDA6f1nh4hnBjJuNDKAZWM9C0NbqSszdSa0BxiVsM="
}

it.effect("opens a vault record sealed by this release", () =>
  Effect.gen(function*() {
    const { open } = yield* ring

    assert.strictEqual(Redacted.value(yield* open(record)), "vault secret")
  }))

it.effect("refuses a record whose ciphertext was moved from another record", () =>
  Effect.gen(function*() {
    const { open } = yield* ring
    const moved = yield* Effect.flip(open({ ...record, id: "record-2" }))

    assert.strictEqual(moved._tag, "VaultError")
  }))

it.effect("fingerprints a destination with a keyed HMAC that a database copy cannot reverse", () =>
  Effect.gen(function*() {
    const { fingerprint } = yield* ring

    assert.strictEqual(
      fingerprint("notifications.channel", "{\"kind\":\"sms\",\"phone\":\"+15555550102\"}"),
      "VKS299p5TGrI2pcUZ8NLVV_re03PhODvb4x_hFPxETY"
    )
  }))
