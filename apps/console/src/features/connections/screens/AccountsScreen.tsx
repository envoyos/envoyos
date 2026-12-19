import { Button } from "@envoyos/ui/button"
import { useRouterState } from "@tanstack/react-router"
import { useState } from "react"

import { ResourceList } from "../../../components/ResourceList.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { Entry } from "../../../lib/records.ts"
import { AccountDialog } from "../components/AccountDialog.tsx"
import { BindingDialog } from "../components/BindingDialog.tsx"
import { ConnectionHeader } from "../components/ConnectionHeader.tsx"
import { googleResult } from "../model/googleResult.ts"
import { rememberSetup, setupReturn } from "../model/setupReturn.ts"

function health(row: Entry) {
  if (row.state === "disconnected") return "Disconnected"
  if (row.state === "reauthorize" || row.health === "consent") return "Reconnect"
  if (row.health === "healthy") return "Healthy"
  if (row.health === "degraded") return "Degraded"
  return String(row.health ?? "Unknown")
}

/** @stability unstable */
export function AccountsScreen() {
  const { rows, href } = useScreen()
  const code = useRouterState({ select: (state) => new URLSearchParams(state.location.searchStr).get("google") })
  const oauth = useRouterState({ select: (state) => new URLSearchParams(state.location.searchStr).get("oauth") })
  const imported = useRouterState({ select: (state) => new URLSearchParams(state.location.searchStr).get("imported") })
  const [grant, setGrant] = useState(false)
  const google = googleResult(code) ??
    (oauth
      ? {
        failed: oauth !== "connected",
        message: oauth === "connected"
          ? "Account connected."
          : "Connection failed. Check provider settings and try again."
      }
      : undefined)
  const back = google && !google.failed ? setupReturn("provider") : null
  const [selection, select] = useState<string>()
  const groups = new Map<string, Array<Entry>>()
  for (const row of rows) {
    const label = health(row)
    const items = groups.get(label)
    if (items) items.push(row)
    else groups.set(label, [row])
  }
  const active = selection && groups.has(selection) ? selection : undefined
  return (
    <ResourceList
      header={
        <>
          <ConnectionHeader title="Connected accounts" label="Connect account">
            {(close) => <AccountDialog close={close} />}
          </ConnectionHeader>
          {imported && oauth === "connected" && !back && rows.some((r) => r.id === imported && r.oauth === true) && (
            <div className="px-4">
              <Button onClick={() => setGrant(true)}>Grant app access</Button>
              {grant && <BindingDialog initialAccount={imported} close={() => setGrant(false)} />}
            </div>
          )}
          {google && (
            <p
              role={google.failed ? "alert" : "status"}
              className={"px-3 py-2 text-xs @min-[720px]:px-[22px] " +
                (google.failed ? "text-danger" : "text-fg-muted")}
            >
              {google.message}{" "}
              {back && (
                <a href={back} className="underline" onClick={() => rememberSetup("provider", "")}>
                  Continue setup
                </a>
              )} <a className="underline" href={href("accounts")}>Dismiss</a>
            </p>
          )}
        </>
      }
      rows={active ? groups.get(active) ?? rows : rows}
    >
      <div className="flex flex-wrap gap-2 px-3 pt-4 @min-[720px]:px-[22px]" aria-label="Account health" role="group">
        {[[undefined, rows] as const, ...groups].map(([label, items]) => (
          <button
            type="button"
            key={label ?? "all"}
            aria-pressed={active === label}
            onClick={() => select(label)}
            className="focus-ring flex items-center gap-2 rounded-lg motion-safe:transition-colors motion-safe:duration-150 border border-hairline px-3 py-2 text-xs text-fg-muted hover:bg-hover aria-pressed:bg-selected aria-pressed:text-fg"
          >
            {label ? <StatusValue name={label} /> : "All accounts"}
            <span className="tabular-nums">{items.length}</span>
          </button>
        ))}
      </div>
    </ResourceList>
  )
}
