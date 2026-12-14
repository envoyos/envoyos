/**
 * Selected resource, related work and operator controls.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { IconButton } from "@envoyos/ui/icon-button"
import { ArrowLeftIcon, X } from "@envoyos/ui/icons"
import { useEffect, useRef } from "react"
import { MachineIcon, MachineIdentity } from "../features/platform/components/MachineIdentity.tsx"
import { RecordProperties } from "./RecordProperties.tsx"

import { ProviderMark } from "@envoyos/ui/provider-mark"
import type { ReactNode } from "react"
import type { Page } from "../features/shell/model/pages.ts"
import { actions, type Change, labels } from "../lib/actions.ts"
import type { bind } from "../lib/atomRegistry.ts"
import { type Entry, title, type View } from "../lib/records.ts"
import { RecordHistory } from "./RecordHistory.tsx"
import { Status } from "./Status.tsx"

/**
 * Escape returns to the list. Links retain the selected time window.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Inspector(
  { operator, row, view, href, act, close, fullPage, children }: {
    children?: ReactNode
    fullPage: boolean
    operator: ReturnType<typeof bind>
    row: Entry
    view: View
    href: (page: Page, id?: string) => string
    act: (action: Change["action"], row: Entry) => void
    close: () => void
  }
) {
  const { result, refresh } = useQuery(operator.detail(view))
  const related = result._tag === "Success" ? result.value : []
  const trace = String(row.trace ?? related.find((item) => item.trace)?.trace ?? "").split(":")[0]
  const buttons = actions(view.page, row)
  const exit = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    exit.current?.focus()
  }, [view.id])

  return (
    <aside
      className={fullPage
        ? "absolute inset-0 overflow-auto overscroll-contain wrap-anywhere bg-bg px-[max(1rem,calc((100%-840px)/2))] pt-3 pb-20"
        : "w-[clamp(310px,30%,430px)] overflow-auto overscroll-contain wrap-anywhere border-l border-hairline bg-panel px-5 pb-16 max-[980px]:absolute max-[980px]:inset-y-0 max-[980px]:right-0 max-[980px]:w-[min(100%,400px)] max-[980px]:shadow-overlay"}
      aria-label="Properties"
    >
      <header className="flex items-center justify-between h-11 text-xs text-fg-muted">
        {fullPage ?
          (
            <Button variant="ghost" size="sm" ref={exit} onClick={close}>
              <ArrowLeftIcon size={14} />Back
            </Button>
          ) :
          (
            <>
              Properties<IconButton ref={exit} aria-label="Close properties" onClick={close}>
                <X size={16} />
              </IconButton>
            </>
          )}
      </header>
      {typeof row.provider === "string" && <ProviderMark provider={row.provider} />}
      <div className="flex flex-wrap items-center justify-between gap-3 mt-3 mb-4">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="flex items-center gap-2 min-w-0 text-lg font-[550] tracking-tight wrap-anywhere">
            {view.page === "machines" && <MachineIcon row={row} size={20} />}
            {title(row) === row.app ? <AppLabel app={title(row)} /> : title(row)}
          </h2>
          {view.page === "machines" && <MachineIdentity row={row} preview={operator.preview} />}
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
          {buttons.map((action) => (
            <Button
              key={action}
              variant="secondary"
              disabled={view.page === "accounts" && result._tag !== "Success"}
              onClick={() => act(action, row)}
            >
              {labels[action]}
            </Button>
          ))}
          <Status row={row} />
        </div>
      </div>
      {row.failure != null && <p className="text-fg-muted my-2.5 leading-relaxed">{String(row.failure)}</p>}
      {typeof row.summary === "string" && (
        <p className="my-3 max-w-prose whitespace-pre-line leading-relaxed text-fg-muted">{row.summary}</p>
      )}
      <div className="mb-5 empty:hidden">{children}</div>
      <RecordProperties row={row} view={view} href={href} trace={trace} />
      {related.length > 0 && view.page !== "machines" && (
        <RecordHistory entries={related} view={view} href={href} act={act} />
      )}
      {result._tag === "Initial" && <p role="status" className="py-4 text-fg-muted">Loading activity…</p>}
      {result._tag === "Failure" && <Button variant="ghost" onClick={refresh}>Retry history</Button>}
    </aside>
  )
}
