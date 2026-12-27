/**
 * The one-time setup link in the container log. Someone who installed through a panel such as Dokploy opens the Logs
 * tab and follows it, with no terminal.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Clock, Console, Effect, Redacted } from "effect"

import { issueBootstrap } from "./Owner.ts"
import { owner } from "./Schema.ts"

const lifetime = "1 hour"
const rule = "=".repeat(72)

const block = (link: string) =>
  [
    "",
    rule,
    "  Create the owner of this workspace. Open this link in your browser:",
    "",
    "  " + link,
    "",
    "  It works once, for " + lifetime + ". After that a new link appears here.",
    "  Anyone with the link can claim the workspace. Do not share it.",
    rule,
    ""
  ].join("\n")

/**
 * Prints a setup link while the workspace has no owner, renews it when it expires and ends once an owner exists. `home`
 * is the origin of the Home app.
 *
 * Each start prints a new link, because the log of the previous process may be gone. Later a proof that someone issued
 * from a terminal keeps its full time, and so does an open browser setup window. A failed database call is retried.
 *
 * The link goes to the console only, never through a log call, which the exporters and the local history receive.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const announceSetup = Effect.fnUntraced(function*(home: string) {
  const db = yield* Database
  let started = false

  const check = Effect.gen(function*() {
    const [setup] = yield* db.select({
      bootstrap: owner.bootstrap,
      setupMode: owner.setupMode,
      expiresAt: owner.expiresAt
    }).from(owner)

    // Enrollment ends the setup. A recovery has its own private proof, which must not be replaced.
    if (!setup?.bootstrap || setup.setupMode === "recovery") return true

    const open = (setup.expiresAt ?? 0) > (yield* Clock.currentTimeMillis)
    const first = !started
    started = true
    if (open && (!first || setup.setupMode === "browser")) return false

    const secret = yield* issueBootstrap(lifetime)
    yield* Console.log(block(home + "/auth?setup#setup=" + Redacted.value(secret)))

    return false
  }).pipe(
    // The owner enrolled between the read and the write.
    Effect.catchTag("Conflict", () => Effect.succeed(true)),
    Effect.catch((error) => Effect.logWarning("Setup link unavailable", error).pipe(Effect.as(false)))
  )

  while (!(yield* check)) yield* Effect.sleep("30 seconds")
})
