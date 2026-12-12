import { XIcon } from "lucide-react"
import { type PointerEvent, type RefObject, useCallback, useMemo } from "react"
import { TextMorph } from "torph/react"
import { useEventListener } from "usehooks-ts"

import { Button } from "@envoyos/ui/button"
import { Kbd } from "@envoyos/ui/kbd"
import { cn } from "@envoyos/ui/lib/cn"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@envoyos/ui/sheet"
import type { CalendarAccount, CalendarDraft } from "./model.ts"
import { BlockAvatar, blockColors } from "./post-block.tsx"

/** A draft being placed without a drag: the slot picked so far, and why it is amber or quiet. */
export interface TrayPlacement {
  readonly draftId: string
  /** The slot, as people say it: "Thu 10 Dec, 14:30". */
  readonly when: string
  readonly note: string | undefined
  readonly warn: boolean
}

interface Handlers {
  readonly onDraftPointerDown: (event: PointerEvent<HTMLElement>, draft: CalendarDraft) => void
  /** A click or tap on a draft: place it without dragging. */
  readonly onDraftPick: (draft: CalendarDraft) => void
}

const FLOATING = "absolute inset-x-0 bottom-4 z-50 mx-auto w-fit max-w-[calc(100%-2rem)]"

/**
 * Accepted drafts with no time yet. Each one drags onto the grid, or is placed without a drag: pressed (Enter, a click
 * or a tap), it shows where it would go, the arrows (or a tap on the grid) move it, and Enter schedules it. A scheduled
 * post dragged here goes back to waiting. On a desktop a panel that slides over the grid's right side, and out of the
 * way while one of its drafts is dragged; on a phone a bottom sheet. With the panel shut, a post being dragged shows a
 * drop zone at the bottom instead, and a draft being placed shows its slot there.
 */
export function DraftTray({
  id,
  drafts,
  accounts,
  layout,
  open,
  onOpenChange,
  dropping,
  hovered,
  lifted,
  draggedId,
  trayRef,
  placement,
  onPlace,
  onCancelPlace,
  ...handlers
}: Handlers & {
  /** The panel's id, for the toggle's `aria-controls`. */
  readonly id: string
  readonly drafts: ReadonlyArray<CalendarDraft>
  readonly accounts: ReadonlyMap<string, CalendarAccount>
  readonly layout: "panel" | "sheet"
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** A scheduled post is being dragged: the tray can take it. */
  readonly dropping: boolean
  /** That post is over the tray. */
  readonly hovered: boolean
  /** One of the tray's drafts is being dragged: the panel steps aside so every day is in reach. */
  readonly lifted: boolean
  readonly draggedId: string | null
  readonly trayRef: RefObject<HTMLDivElement | null>
  readonly placement: TrayPlacement | null
  readonly onPlace: () => void
  readonly onCancelPlace: () => void
}) {
  const panel = layout === "panel"
  const close = useCallback(() => onOpenChange(false), [onOpenChange])
  const shown = panel && open && !lifted && placement === null
  // Escape shuts the open panel; a drag, a placement or a dialog handles its own Escape first
  useEventListener("keydown", (event) => {
    if (!shown || event.key !== "Escape" || event.defaultPrevented) return
    close()
  })
  // The drop zone stands in for the shut panel while a post is dragged; one element holds `trayRef` at a time
  const zone = dropping && !(panel && open)

  return (
    <>
      {panel ?
        (
          <aside
            id={id}
            ref={open ? trayRef : undefined}
            aria-label="To schedule"
            inert={!shown}
            data-state={shown ? "open" : "closed"}
            className={cn(
              "absolute inset-y-0 right-0 z-50 flex w-80 max-w-[85%] flex-col border-l border-hairline bg-bg",
              // Visibility flips at the end of the slide out and at once on the way in
              "transition-[translate,visibility,background-color] duration-200 ease-out-quint data-[state=open]:duration-[380ms]",
              "data-[state=closed]:invisible data-[state=closed]:translate-x-full motion-reduce:transition-none",
              hovered && "bg-accent-50"
            )}
          >
            <div className="flex h-12 shrink-0 items-center gap-2 ps-4 pe-2">
              <h3 className="flex-1 text-[15px] font-semibold text-fg">To schedule</h3>
              <span className="text-[13px] text-fg-muted tabular">
                <TextMorph>{String(drafts.length)}</TextMorph>
              </span>
              <Button variant="ghost" size="icon-sm" aria-label="Close" className="text-icon-strong" onClick={close}>
                <XIcon aria-hidden="true" />
              </Button>
            </div>
            <DraftList
              drafts={drafts}
              accounts={accounts}
              draggedId={draggedId}
              draggable
              dropping={dropping}
              {...handlers}
            />
            {hovered ?
              (
                <p className="pointer-events-none absolute inset-0 flex justify-center bg-accent-50/90 pt-16 text-[15px] font-medium text-fg shadow-[inset_0_0_0_2px_var(--color-accent)]">
                  Drop to unschedule
                </p>
              ) :
              null}
          </aside>
        ) :
        (
          <Sheet side="bottom" open={open && placement === null} onOpenChange={onOpenChange}>
            <SheetContent id={id} grip showClose={false}>
              <SheetHeader className="pe-6">
                <SheetTitle>To schedule</SheetTitle>
              </SheetHeader>
              <DraftList drafts={drafts} accounts={accounts} draggedId={null} draggable={false} {...handlers} />
            </SheetContent>
          </Sheet>
        )}

      {placement === null ? null : <PlacementBar placement={placement} onPlace={onPlace} onCancel={onCancelPlace} />}
      {zone && placement === null ?
        (
          <div
            ref={trayRef}
            className={cn(
              FLOATING,
              "flex h-12 items-center rounded-full border border-dashed px-5 text-[14px] font-medium",
              "transition-[opacity,translate,background-color,border-color] duration-150 ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:starting:translate-y-0",
              hovered ? "border-accent bg-accent-50 text-fg" : "border-border-strong bg-bg text-fg-muted"
            )}
          >
            Drop here to unschedule
          </div>
        ) :
        null}
    </>
  )
}

function DraftList({
  drafts,
  accounts,
  draggedId,
  draggable,
  dropping = false,
  ...handlers
}: Handlers & {
  readonly drafts: ReadonlyArray<CalendarDraft>
  readonly accounts: ReadonlyMap<string, CalendarAccount>
  readonly draggedId: string | null
  readonly draggable: boolean
  readonly dropping?: boolean
}) {
  if (drafts.length === 0) {
    return (
      <p className="px-4 pt-2 pb-4 text-[14px] text-fg-muted">
        {dropping ? "Drop here to unschedule" : "Nothing waiting for a time"}
      </p>
    )
  }
  return (
    <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-3">
      {drafts.map((draft) => (
        <li key={draft.id}>
          <TrayDraft
            draft={draft}
            account={accounts.get(draft.accountId)}
            dragged={draggedId === draft.id}
            draggable={draggable}
            {...handlers}
          />
        </li>
      ))}
    </ul>
  )
}

/** Where the draft being placed would go, with the keys that move it and the buttons that settle it. */
function PlacementBar({
  placement,
  onPlace,
  onCancel
}: {
  readonly placement: TrayPlacement
  readonly onPlace: () => void
  readonly onCancel: () => void
}) {
  return (
    <section
      aria-label="Placing a draft"
      className={cn(
        FLOATING,
        "flex w-[min(380px,calc(100%-2rem))] flex-col gap-2.5 rounded-[14px] border border-hairline bg-bg p-3 shadow-popover",
        "transition-[opacity,translate] duration-200 ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:starting:translate-y-0"
      )}
    >
      <div className="flex min-w-0 items-baseline justify-between gap-2">
        <p className="truncate text-[15px] font-medium text-fg tabular">
          <TextMorph>{placement.when}</TextMorph>
        </p>
        {placement.note === undefined ?
          null :
          (
            <span
              className={cn("shrink-0 text-[13px] font-medium", placement.warn ? "text-warning-fg" : "text-fg-muted")}
            >
              {placement.note}
            </span>
          )}
      </div>
      <p className="flex items-center gap-1.5 text-[13px] text-fg-muted max-sm:hidden">
        <Kbd size="sm">↑↓</Kbd>
        <Kbd size="sm">←→</Kbd>
        or click a time
      </p>
      <div className="flex gap-2">
        <Button size="sm" haptic="success" onClick={onPlace} className="flex-1">Schedule</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </section>
  )
}

/** A waiting draft: pressed (long-pressed on touch), it lifts and follows the pointer; a click or Enter places it. */
function TrayDraft({
  draft,
  account,
  dragged,
  draggable,
  onDraftPointerDown,
  onDraftPick
}: Handlers & {
  readonly draft: CalendarDraft
  readonly account: CalendarAccount | undefined
  readonly dragged: boolean
  readonly draggable: boolean
}) {
  const press = useCallback((event: PointerEvent<HTMLElement>) => onDraftPointerDown(event, draft), [
    draft,
    onDraftPointerDown
  ])
  const pick = useCallback(() => onDraftPick(draft), [draft, onDraftPick])
  const colors = useMemo(() => blockColors(account?.color ?? "var(--color-icon)"), [account?.color])
  return (
    <button
      type="button"
      data-draft-id={draft.id}
      aria-roledescription={draggable ? "draggable draft" : undefined}
      aria-label={`@${account?.handle ?? ""}: ${draft.text}`}
      {...(draggable ? { onPointerDown: press } : {})}
      onClick={pick}
      className={cn(
        "relative block min-h-11 w-full overflow-hidden rounded-[10px] bg-(--block-tint) py-2.5 pr-3 pl-4 text-left outline-none select-none focus-ring",
        draggable ? "cursor-grab touch-manipulation" : "press",
        "transition-opacity duration-150",
        dragged && "opacity-40"
      )}
      style={colors}
    >
      <span aria-hidden="true" className="absolute inset-y-1.5 left-1.5 w-[2px] rounded-full bg-(--block)" />
      <span className="flex items-center gap-1.5 text-[12px] leading-4 text-fg-muted">
        {account === undefined ? null : <BlockAvatar account={account} />}
        @{account?.handle}
      </span>
      <span className="mt-1 line-clamp-3 text-[14px] leading-[19px] text-fg">{draft.text}</span>
    </button>
  )
}
