/**
 * Local reference worker. One slot must be enough to register, move and execute both timers.
 * @stability unstable
 * @since 0.0.1
 */
import * as Jobs from "@envoyos/runtime/Jobs"
import { run } from "@envoyos/runtime/Worker"
import { Clock, Effect } from "effect"
import { FetchHttpClient } from "effect/http"

const manifest = {
  id: "timers",
  version: "1.0.0",
  jobs: ["sample.setup", "sample.reminder", "sample.cleanup"].map((name) => ({ name, version: 1 }))
}

const setup = Effect.gen(function*() {
  const now = yield* Clock.currentTimeMillis
  const reminder = {
    key: "note:1",
    job: "sample.reminder",
    input: { trigger: "manual" },
    version: 1,
    misfire: "catch_up_once",
    expiresAfterMs: 120000
  }
  const first = yield* Jobs.schedule({ ...reminder, at: now + 15000 })

  // The app moves the reminder to the end of quiet hours in the new home zone.
  const timezone = "Asia/Kolkata"
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(now + 105000)
  const value = (type) => parts.find((part) => part.type === type).value
  const expression = value("minute") + " " + value("hour") + " * * *"
  const [planned] = yield* Jobs.previewSchedule({ kind: "cron", expression, timezone })
  const moved = yield* Jobs.replaceSchedule({ ...reminder, rule: { kind: "once", at: planned } }, first.revision)
  const cleanup = yield* Jobs.recurring({
    key: "trash",
    job: "sample.cleanup",
    input: { trigger: "weekly" },
    version: 1,
    rule: { kind: "interval", everyMs: 60000 }
  })
  return { text: JSON.stringify({ planned, moved: moved.nextAt, cleanup: cleanup.nextAt }), failed: false }
})

const receipt = ({ schedule }) => Effect.succeed({ text: JSON.stringify(schedule), failed: !schedule })

await Effect.runPromise(
  run(manifest, {
    "sample.setup": () => setup,
    "sample.reminder": receipt,
    "sample.cleanup": receipt
  }, 1).pipe(Effect.provide(FetchHttpClient.layer))
)
