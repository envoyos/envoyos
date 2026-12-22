/**
 * The newest transfers and processing jobs of one application.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { UploadIcon } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { uploadsAtom } from "../atoms/uploads.ts"
import { activityName } from "../model/uploadActivity.ts"

/**
 * Up to six uploads of the installation `scope` from the first uploads page, with its own loading and retry.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecentUploads({ scope }: { scope: string }) {
  const format = useFormat()
  const { href } = useScreen()
  const atom = uploadsAtom("")
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)
  const page = Option.getOrUndefined(AsyncResult.value(result))
  const rows = page?.items.filter((row) => row.scope === scope).slice(0, 6) ?? []

  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-hairline">
      <h3 className="flex h-11 items-center gap-2 border-b border-hairline bg-panel/50 px-4 font-medium">
        <UploadIcon size={15} className="text-fg-muted" />
        Transfers and processing
      </h3>
      {!page && AsyncResult.isFailure(result) ?
        (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-fg-muted">
            Couldn’t load transfers and processing.
            <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
          </div>
        ) :
        !page ?
        (
          <div role="status" aria-label="Loading transfers and processing" className="grid gap-2 px-4 py-3">
            <SkeletonBox width="60%" height={13} />
            <SkeletonBox width="30%" height={11} />
          </div>
        ) :
        !rows.length ?
        <p className="p-4 text-fg-muted">No transfers and processing</p> :
        rows.map((row) => (
          <div key={row.id} className="relative flex items-center justify-between gap-3 px-4 py-3 hover:bg-hover">
            <div className="min-w-0">
              <p className="truncate">
                <a className="after:absolute after:inset-0" href={href("uploads", row.id)}>{activityName(row)}</a>
              </p>
              <p className="text-xs text-fg-muted">
                {display("created", row.section === "Transfer" ? row.created : row.updated, format)}
              </p>
            </div>
            <StatusValue name={row.state} />
          </div>
        ))}
    </section>
  )
}
