/**
 * The client selects a widget and an optional declared action. Operations, their jobs, versions and grants
 * come only from the current installation. Reuse a submission key while waiting for a snapshot. The run carries a
 * `HomeProof`, so a worker receives it only while the release still provides the operation to Home.
 * @stability unstable
 * @since 0.0.1
 */
import { active } from "@envoyos/applications/Registry"
import { CurrentTransaction } from "@envoyos/database/Database"
import { CurrentActor } from "@envoyos/identity/Contract"
import { Forbidden, Missing } from "@envoyos/sdk/Errors"
import { current } from "@envoyos/sdk/Operations"
import { Snapshot, type WidgetInput } from "@envoyos/sdk/Widgets"
import { HomeProof, submitIn } from "@envoyos/workflows/Installed"
import { conflict, invalid } from "@envoyos/workflows/Jobs"
import { terminal } from "@envoyos/workflows/Schema"
import { Effect, Schema } from "effect"

interface Request {
  installation: string
  revision: number
  key: string
  input: typeof WidgetInput.Type
}

/**
 * Runs or reads the provided operation behind a live Home widget of the current installation.
 * @internal
 */
export const widgetResult = Effect.fn("Home.widget")(
  function*({ installation, revision, key, input }: Request) {
    const tx = yield* CurrentTransaction
    const actor = yield* CurrentActor

    if (actor?.kind !== "owner") return yield* new Forbidden()

    const row = yield* active(installation)
    if (revision !== row.revision) return yield* conflict

    const { jobs, provides, desktop } = row.release.manifest
    const widget = desktop?.widgets?.find((entry) => entry.id === input.widget)
    if (widget?.kind !== "live") return yield* new Missing()

    const fields = widget.settings ?? []
    if (
      fields.length !== Object.keys(input.settings).length ||
      fields.some((field) => {
        const value = input.settings[field.id]

        return value === undefined || !field.options.includes(value)
      })
    ) return yield* invalid

    const name = input.action ? widget.actions?.find((a) => a.id === input.action?.id)?.operation : widget.provider
    const operation = name ? current(provides, name, "home") : undefined
    const job = operation && jobs?.find((entry) => entry.name === operation.job)
    if (!job) return yield* new Missing()

    const proof = HomeProof.make({
      operation: operation.name,
      version: operation.version,
      widget: widget.id,
      ...(input.action ? { action: input.action.id } : {})
    })
    const run = yield* submitIn(
      tx,
      row.id,
      actor.id,
      { job: job.name, version: job.version, key: "widget:" + key, input },
      undefined,
      proof
    )

    if (!terminal.includes(run.status)) return null
    if (run.status !== "completed") return yield* conflict

    const snapshot = Schema.decodeUnknownOption(Snapshot)(run.output, { onExcessProperty: "error" })
    if (snapshot._tag === "None") return yield* invalid

    return snapshot.value
  }
)
