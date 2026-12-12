import { format } from "date-fns"
import { useCallback, useMemo } from "react"

import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@envoyos/ui/command"
import { Dialog, DialogContent, DialogTitle } from "@envoyos/ui/dialog"
import type { CalendarAccount, CalendarDraft } from "./model.ts"

/**
 * Picks a waiting draft for a slot: a double-click on an empty slot opens it, titled with the slot's time, and the
 * chosen draft is scheduled there.
 */
export function SlotPicker({
  slot,
  drafts,
  accounts,
  hourCycle,
  onPick,
  onClose
}: {
  readonly slot: Date | null
  readonly drafts: ReadonlyArray<CalendarDraft>
  readonly accounts: ReadonlyMap<string, CalendarAccount>
  readonly hourCycle: 12 | 24
  readonly onPick: (draft: CalendarDraft, at: Date) => void
  readonly onClose: () => void
}) {
  const title = slot
    ? `Schedule for ${format(slot, hourCycle === 24 ? "EEE, MMM d, HH:mm" : "EEE, MMM d, h:mm a")}`
    : ""
  const openChange = useCallback((open: boolean) => {
    if (!open) onClose()
  }, [onClose])
  const pick = useCallback((value: unknown) => {
    const draft = drafts.find((candidate) => candidate.id === value)
    if (draft && slot) onPick(draft, slot)
    onClose()
  }, [drafts, onClose, onPick, slot])

  return (
    <Dialog open={slot !== null} onOpenChange={openChange} presentation="dialog">
      <DialogContent showClose={false} className="mt-[12vh] mb-auto w-[min(480px,calc(100%-2rem))]">
        <DialogTitle className="px-4 pt-4 text-[15px] font-semibold text-fg">{title}</DialogTitle>
        <Command autoHighlight onAction={pick}>
          <CommandInput aria-label="Find a draft" placeholder="Find a draft…" />
          <CommandEmpty>{drafts.length === 0 ? "No drafts waiting." : "No draft matches that."}</CommandEmpty>
          <CommandList>
            {drafts.map((draft) => (
              <DraftOption
                key={draft.id}
                draft={draft}
                account={accounts.get(draft.accountId)}
              />
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}

function DraftOption(
  { draft, account }: { readonly draft: CalendarDraft; readonly account: CalendarAccount | undefined }
) {
  const keywords = useMemo(() => [draft.text, account?.handle ?? ""], [draft.text, account?.handle])
  const dot = useMemo(() => ({ background: account?.color }), [account?.color])
  return (
    <CommandItem value={draft.id} keywords={keywords}>
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={dot} />
      <span className="min-w-0 flex-1 truncate font-normal">{draft.text}</span>
      <span className="shrink-0 text-[13px] font-normal text-fg-muted">@{account?.handle}</span>
    </CommandItem>
  )
}
