/**
 * The client selects a widget and an optional declared action. Job names, versions and grants
 * come only from the current installation. Reuse a submission key while waiting for a snapshot.
 * @stability unstable
 * @since 0.0.1
 */
import { active } from "@envoyos/applications/Registry"
import { type Call, denied } from "@envoyos/identity/Contract"
import { Snapshot, type WidgetInput } from "@envoyos/sdk/Widgets"
import { submitIn } from "@envoyos/workflows/Installed"
import { conflict, invalid } from "@envoyos/workflows/Jobs"
import { terminal } from "@envoyos/workflows/Transitions"
import { Effect, Schema } from "effect"

interface Request {
  installation: string
  revision: number
  key: string
  input: typeof WidgetInput.Type
}

/** @internal */
export const widgetResult = Effect.fn("Home.widget")(
  function*(call: Call, { installation, revision, key, input }: Request) {
    if (call.actor?.kind !== "owner") return yield* denied

    const row = yield* active(call, installation)
    if (revision !== row.revision) return yield* conflict

    const { jobs, desktop } = row.release.manifest
    const widget = desktop?.widgets?.find((entry) => entry.id === input.widget)
    if (widget?.kind !== "live") return yield* denied

    const fields = widget.settings ?? []
    if (
      fields.length !== Object.keys(input.settings).length ||
      fields.some((field) => !field.options.includes(input.settings[field.id]!))
    ) return yield* invalid

    const name = input.action ? widget.actions?.find((a) => a.id === input.action?.id)?.job : widget.provider
    const job = jobs?.find((entry) => entry.name === name)
    if (!job) return yield* denied

    const run = yield* submitIn(call.tx, row.id, call.actor.id, {
      job: job.name,
      version: job.version,
      key: "widget:" + key,
      input
    })

    if (!terminal.includes(run.status)) return null
    if (run.status !== "completed") return yield* conflict

    const snapshot = Schema.decodeUnknownOption(Snapshot)(run.output, { onExcessProperty: "error" })
    if (snapshot._tag === "None") return yield* invalid

    return snapshot.value
  }
)
