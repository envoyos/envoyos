/**
 * A domain change on its way: what it waits for and the one thing to do next.
 * @stability unstable
 * @since 0.0.1
 */
import { type DomainStatus, hostsFor } from "@envoyos/protocol/Domains"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { SettingsList } from "@envoyos/ui/settings-list"
import type { ReactNode } from "react"

import { DomainRecords } from "./DomainRecords.tsx"

type Step = "approve" | "cancel" | "check" | "confirm"

/**
 * Shows the stage of the pending `move`, its DNS records and the next step.
 * @internal
 */
export function DomainMove({ move, busy, notice, open, decide }: {
  move: DomainStatus
  busy: boolean
  /** Why the last step failed. */
  notice: ReactNode
  /** Opens the new Home, where the owner proves the move. */
  open: () => void
  decide: (step: Step) => void
}) {
  const format = useFormat()

  const approval = move.automatic && !move.approved && move.changes.length > 0
  const switching = move.stage === "ready" || move.stage === "verify"

  const next = () => {
    if (move.stage === "verify") {
      return <Button disabled={busy} onClick={() => decide("confirm")}>Confirm new address</Button>
    }
    if (move.stage === "ready") return <Button disabled={busy} onClick={open}>Open new Home</Button>
    if (approval) return <Button disabled={busy} onClick={() => decide("approve")}>Approve DNS changes</Button>

    return <Button loading={busy} disabled={busy} onClick={() => decide("check")}>Check again</Button>
  }

  return (
    <SettingsList title={"Moving to " + hostsFor(move.address)[0]}>
      <div className="grid gap-4 p-4 text-[13px]">
        <div className="grid gap-1">
          <p role="status" className="font-medium text-fg">{move.message}</p>
          <p className="text-xs text-fg-muted">
            You can go back to {hostsFor(move.before)[0]} until you confirm, or until {format.dateTime(move.expires)}.
          </p>
        </div>
        {approval && (
          <ul className="divide-y divide-divider rounded-lg bg-field px-3 shadow-hairline">
            {move.changes.map((item) => <li key={item} className="py-2 break-all">{item}</li>)}
          </ul>
        )}
        {switching && (
          <p className="text-xs leading-5 text-fg-muted">
            Confirming signs everyone out and ends old passkeys, devices and guest invitations. Keep your recovery codes
            at hand.
          </p>
        )}
        <Disclosure key={move.stage} label="DNS records" defaultOpen={move.stage === "dns" && !approval}>
          <DomainRecords address={move.address} labels={move.labels} />
        </Disclosure>
        {notice}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" disabled={busy} onClick={() => decide("cancel")}>Cancel the move</Button>
          {move.stage === "ready" && (
            <Button variant="secondary" disabled={busy} onClick={() => decide("check")}>Check again</Button>
          )}
          {next()}
        </div>
      </div>
    </SettingsList>
  )
}
