import { Dialog, DialogContent, DialogTitle } from "@envoyos/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@envoyos/ui/dropdown-menu"
import { EllipsisIcon } from "@envoyos/ui/icons"
import { useState } from "react"
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { actions, labels } from "../../../lib/actions.ts"
import { type Entry, title } from "../../../lib/records.ts"

/** @stability unstable */
export function RowActions({ row }: { row: Entry }) {
  const screen = useScreen()
  const [open, setOpen] = useState(false)
  const agent = screen.view.page === "agents"
  const available = actions(screen.view.page, row)
  if (!agent && !available.length) return null
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          bare
          aria-label={"Actions for " + title(row)}
          className="focus-ring inline-grid size-6 place-items-center rounded-md text-fg-muted hover:bg-selected hover:text-fg"
        >
          <EllipsisIcon size={16} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {agent && <DropdownMenuItem onSelect={() => setOpen(true)}>Recent runs</DropdownMenuItem>}
          {available.map((action) => (
            <DropdownMenuItem key={action} onSelect={() => screen.act(action, row)}>{labels[action]}</DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {open && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent className="grid gap-4 p-5">
            <DialogTitle>{title(row)}</DialogTitle>
            <RelatedActivity {...screen} page="agent-runs" match={(run) => run.agent === row.id} />
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
