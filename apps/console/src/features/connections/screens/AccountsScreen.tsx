import { useRouterState } from "@tanstack/react-router"
import { useState } from "react"

import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { Entry } from "../../../lib/records.ts"
import { AccountDialog } from "../components/AccountDialog.tsx"
import { ConnectionHeader } from "../components/ConnectionHeader.tsx"
import { googleResult } from "../model/googleResult.ts"

function health(row: Entry) {
  if (row.state === "disconnected") return "Disconnected"
  if (row.state === "reauthorize" || row.health === "consent") return "Reconnect"
  if (row.health === "healthy") return "Healthy"
  return String(row.health ?? "Unknown")
}

/** @stability unstable */
export function AccountsScreen() {
  const { rows, href } = useScreen()
  const code = useRouterState({ select: (state) => new URLSearchParams(state.location.searchStr).get("google") })
  const google = googleResult(code)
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
          {google && (
            <p
              role={google.failed ? "alert" : "status"}
              className={"px-5 py-2 text-xs " + (google.failed ? "text-danger" : "text-fg-muted")}
            >
              {google.message} <a className="underline" href={href("accounts")}>Dismiss</a>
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
            className="flex items-center gap-2 rounded-lg border border-hairline px-3 py-2 text-xs text-fg-muted hover:bg-hover aria-pressed:bg-selected aria-pressed:text-fg"
          >
            {label && (
              <span className={"size-1.5 rounded-full " + (label === "Healthy" ? "bg-teal-500" : "bg-warning")} />
            )}
            {label ?? "All accounts"} <span className="font-mono tabular-nums">{items.length}</span>
          </button>
        ))}
      </div>
    </ResourceList>
  )
}
