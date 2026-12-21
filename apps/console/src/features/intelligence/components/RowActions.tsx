import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@envoyos/ui/dropdown-menu"
import { EllipsisIcon } from "@envoyos/ui/icons"
import { useState } from "react"
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { actions, labels } from "../../../lib/recordActions.ts"
import { type Entry, humanize, title } from "../../../lib/records.ts"
import { AgentPolicy } from "./AgentPolicy.tsx"
import { AgentSetup, RevokeAgent } from "./AgentSetup.tsx"
import { BudgetDialog } from "./BudgetDialog.tsx"
import { ModelSetup } from "./ModelSetup.tsx"
import { ProviderSetup } from "./ProviderSetup.tsx"

/** @stability unstable */
export function RowActions({ row }: { row: Entry }) {
  const screen = useScreen()
  const [open, setOpen] = useState(false)
  const [edit, setEdit] = useState<"edit" | "revoke">()
  const [policy, setPolicy] = useState(false)
  if (screen.view.page === "models") return <ModelSetup row={row} />
  if (screen.view.page === "providers") return <ProviderSetup row={row} />

  const budget = screen.view.page === "budgets"
  const agent = screen.view.page === "agents"
  const available = actions(screen.view.page, row)
  if (!agent && !budget && !available.length) return null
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
          {budget && <DropdownMenuItem onSelect={() => setOpen(true)}>Edit budget</DropdownMenuItem>}
          {budget && (
            <DropdownMenuItem onSelect={() => screen.act("removeBudget", row)}>Remove budget</DropdownMenuItem>
          )}
          {agent && (
            <DropdownMenuItem
              onSelect={() => {
                setPolicy(true)
                setOpen(true)
              }}
            >
              Review policy
            </DropdownMenuItem>
          )}
          {agent && (
            <DropdownMenuItem
              onSelect={() => {
                setPolicy(false)
                setOpen(true)
              }}
            >
              Recent runs
            </DropdownMenuItem>
          )}
          {agent && row.definition !== undefined && (
            <DropdownMenuItem onSelect={() => setEdit("edit")}>Edit agent</DropdownMenuItem>
          )}
          {agent && <DropdownMenuItem onSelect={() => setEdit("revoke")}>Revoke agent</DropdownMenuItem>}
          {available.map((action) => (
            <DropdownMenuItem key={action} onSelect={() => screen.act(action, row)}>{labels[action]}</DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {edit === "edit" && <AgentSetup current={row} close={() => setEdit(undefined)} />}
      {edit === "revoke" && <RevokeAgent row={row} close={() => setEdit(undefined)} />}
      {open && budget && (
        <BudgetDialog initial={screen.rows.find((item) => item.id === row.id)} close={() => setOpen(false)} />
      )}
      {open && agent && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent className="sm:w-[480px]">
            <DialogHeader>
              <DialogTitle className="wrap-anywhere" title={title(row)}>{humanize(title(row))}</DialogTitle>
            </DialogHeader>
            <DialogBody>
              {policy
                ? <AgentPolicy row={row} />
                : <RelatedActivity {...screen} page="agent-runs" match={(run) => run.agent === row.id} />}
            </DialogBody>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
