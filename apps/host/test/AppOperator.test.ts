/**
 * Tests that Core's operator refusals reach the owner with their reason.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect } from "effect"

import { operatorHost } from "../src/AppOperator.ts"
import { dockerScript, fakeDocker } from "./fixtures/Docker.ts"

const server = "a".repeat(64)

it.live("keeps the reason of a Conflict the operator refused", () =>
  Effect.gen(function*() {
    const directory = yield* dockerScript([
      "case \"$1\" in",
      "  ps) echo " + server + " ;;",
      "  exec) echo '{\"error\":{\"code\":\"Conflict\",\"reason\":\"Publisher\"}}'; exit 1 ;;",
      "esac"
    ].join("\n"))

    const error = yield* Effect.gen(function*() {
      const host = yield* operatorHost("envoyos", "example.com")

      return yield* host.request({ action: "plan" })
    }).pipe(Effect.flip, Effect.provide(fakeDocker(directory)))

    assert.strictEqual(error._tag, "OperatorRefused")
    assert.deepInclude(error, { code: "Conflict", reason: "Publisher" })
    assert.include(error.message, "different publisher")
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.live("keeps an operator failure without an envelope as a Docker failure", () =>
  Effect.gen(function*() {
    const directory = yield* dockerScript([
      "case \"$1\" in",
      "  ps) echo " + server + " ;;",
      "  exec) echo 'starting'; exit 1 ;;",
      "esac"
    ].join("\n"))

    const error = yield* Effect.gen(function*() {
      const host = yield* operatorHost("envoyos", "example.com")

      return yield* host.request({ action: "plan" })
    }).pipe(Effect.flip, Effect.provide(fakeDocker(directory)))

    assert.strictEqual(error._tag, "DockerFailed")
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
