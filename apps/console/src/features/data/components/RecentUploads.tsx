/**
 * The newest uploads and processing jobs, of every app or of one.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { useScreen } from "../../../hooks/useScreen.ts"
import { uploadsAtom } from "../atoms/uploads.ts"
import type { Upload } from "../model/uploadActivity.ts"
import { UploadTable } from "./UploadTable.tsx"

// The placeholder fills every row the section can show, so the page keeps its size when they arrive.
const shown = 6

const sample = Array.from({ length: shown }, (_, index): Upload => ({
  section: "Transfer",
  id: "sample-" + index,
  name: "Holiday photos.zip",
  app: "drive",
  scope: "drive",
  bytes: 24_000_000,
  state: "pending",
  created: 1700000000000,
  expires: 1700000000000
}))

/**
 * Up to six rows from the first uploads page, with their own loading and retry. `scope` is the installation to show;
 * without it the rows cover every app.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecentUploads({ scope }: { scope?: string }) {
  const { href } = useScreen()
  const atom = uploadsAtom("")
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)
  const page = Option.getOrUndefined(AsyncResult.value(result))
  const rows = page?.items.filter((row) => scope === undefined || row.scope === scope).slice(0, shown) ?? []

  return (
    <section aria-label="Recent uploads" className="grid min-w-0 gap-2.5">
      <header className="flex items-center justify-between gap-3 px-1">
        <h2 className="text-[13px] leading-5 font-medium text-ink">Recent uploads</h2>
        {rows.length > 0 && (
          <a className="focus-ring rounded-sm text-xs leading-5 text-fg-muted hover:text-fg" href={href("uploads")}>
            Show all
          </a>
        )}
      </header>
      {page ?
        rows.length > 0 ?
          <UploadTable rows={rows} app={scope === undefined} /> :
          <p className="rounded-xl bg-panel px-4 py-3 text-[13px] text-fg-muted shadow-card">No uploads lately</p> :
        AsyncResult.isFailure(result) ?
        (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-panel px-4 py-2.5 text-[13px] text-fg-muted shadow-card"
          >
            Couldn’t load uploads.
            <Button variant="secondary" onClick={refresh}>Try again</Button>
          </div>
        ) :
        (
          <Skeleton loading label="Loading uploads">
            <UploadTable rows={sample} app={scope === undefined} />
          </Skeleton>
        )}
    </section>
  )
}
