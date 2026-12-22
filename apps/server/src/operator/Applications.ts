/**
 * Operator command that reads one deployment, restore or host alert request from stdin.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { execute as deployApplication } from "@envoyos/applications/Deployment"
import { CurrentTransaction } from "@envoyos/database/Database"
import { CurrentActor } from "@envoyos/identity/Contract"
import * as Inbox from "@envoyos/notifications/Inbox"
import { RestoreCommand } from "@envoyos/protocol/AppRestore"
import { HostAlert } from "@envoyos/protocol/DiagnosticsHost"
import { Missing } from "@envoyos/sdk/Errors"
import { pendingRemoval } from "@envoyos/search/External"
import { SearchConfig } from "@envoyos/search/SearchConfig"
import { retireStorage } from "@envoyos/storage/Objects"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import * as Runs from "@envoyos/workflows/Runs"
import { Effect, Schema, Stdio, Stream } from "effect"
import { Command } from "effect/cli"

import { serverConfig } from "../config/ServerConfig.ts"
import { OperatorError } from "../modules/system/OperatorError.ts"
import { restore } from "../modules/system/Restore.ts"
import { asOwner, asOwnerTransaction, ownerTransact } from "./Owner.ts"

/**
 * The `applications` command.
 *
 * @internal
 */
export const applications = Command.make("applications", {}, () => Effect.gen(function*() {
  const stdio = yield* Stdio.Stdio
  const text = yield* stdio.stdin.pipe(Stream.decodeText(), Stream.mkString)
  if (text.length > 160000) return yield* new OperatorError({ reason: "TooLarge" })
  const request = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json))(text).pipe(
    Effect.mapError(() => new OperatorError({ reason: "Invalid" }))
  )
  if (Schema.is(RestoreCommand)(request)) {
    return yield* asOwner((actor, apps) =>
      restore(ownerTransact(actor, apps), request).pipe(Effect.provide(StorageProvider.layer))
    )
  }
  if (Schema.is(HostAlert)(request)) {
    return yield* asOwnerTransaction(Effect.gen(function*() {
      const tx = yield* CurrentTransaction
      const actor = yield* CurrentActor

      if (actor?.kind !== "owner") return yield* new Missing()
      return yield* Inbox.send(tx, actor.id, {
        app: "system",
        platform: true,
        category: "infrastructure",
        urgency: request.resolved ? "normal" : "high",
        title: request.resolved ? "Host incident resolved" : "Host needs attention",
        summary: request.summary,
        dedupe: "host:" + request.key + ":" + request.started + ":" + Number(request.resolved)
      })
    }))
  }
  const config = yield* serverConfig
  const search = yield* SearchConfig
  const removal = (...args: Parameters<typeof pendingRemoval>) =>
    pendingRemoval(...args).pipe(Effect.provideService(SearchConfig, search))
  yield* asOwnerTransaction(
    deployApplication(config.domain + config.suffix, request, removal, retireStorage, Runs.pendingWork)
  )
}))
