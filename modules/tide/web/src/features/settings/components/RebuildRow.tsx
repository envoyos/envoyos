import type { Rebuild } from "@envoyos/tide-domain/capture/Rebuild"
import { SettingsRow } from "@envoyos/tide-ui/tide/settings/settings-section"
import { format } from "date-fns"
import * as DateTime from "effect/DateTime"
import { CircleCheckIcon, FlaskConicalIcon, LoaderCircleIcon, TriangleAlertIcon } from "lucide-react"
import { rebuildWords, reportWords } from "../model/captures.ts"

const DONE = <CircleCheckIcon className="text-valid-fg" />
const DRY = <FlaskConicalIcon />
const FAILED = <TriangleAlertIcon className="text-warning-fg" />
const RUNNING = <LoaderCircleIcon className="text-accent-700 dark:text-accent" />

/** One rebuild: a dry run or a real one, how far it got, when, with which parser, and a dry run's findings. */
export function RebuildRow({ rebuild }: { readonly rebuild: Rebuild }) {
  const started = format(DateTime.toDateUtc(rebuild.startedAt), "EEE d MMM, HH:mm")
  return (
    <div className="not-last:shadow-[inset_0_-1px_0_var(--color-hairline)]">
      <SettingsRow
        icon={rebuild.status === "running"
          ? RUNNING
          : rebuild.status === "failed"
          ? FAILED
          : rebuild.dryRun
          ? DRY
          : DONE}
        title={`${rebuild.dryRun ? "Dry run" : "Rebuild"} with parser ${rebuild.parserVersion}${
          rebuild.status === "running" ? ", running" : rebuild.status === "failed" ? ", stopped" : ""
        }`}
        description={`${rebuildWords(rebuild)} Started ${started}.`}
        className="shadow-none!"
      />
      {rebuild.report === null && rebuild.error === null ?
        null :
        (
          <p className="mb-3.5 ms-12 rounded-[10px] bg-bg-2 px-3 py-2.5 text-[13px] leading-[18px] text-fg-muted dark:bg-bg-3">
            {rebuild.error ?? (rebuild.report === null ? null : reportWords(rebuild.report))}
          </p>
        )}
    </div>
  )
}
