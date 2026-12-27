/**
 * What one app stores, against its limit and by person.
 * @stability unstable
 * @since 0.0.1
 */
import { appName } from "@envoyos/react-host/AppLabel"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { UserRoundIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { useState } from "react"

import { type Allocation, storageUse } from "../model/storageUse.ts"
import { StorageLimitDialog } from "./StorageLimitDialog.tsx"
import { UsageBar } from "./UsageBar.tsx"

/**
 * The app's use of its limit, with the control that changes it. People show only when guests also uploaded.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StorageAppUse({ allocation }: { allocation: Allocation }) {
  const format = useFormat()
  const [editing, edit] = useState(false)

  const use = storageUse(allocation)
  const details = [
    format.number(allocation.objects) + (allocation.objects === 1 ? " file" : " files"),
    allocation.reserved > 0 && format.bytes(allocation.reserved) + " held for uploads",
    allocation.retained > 0 && format.bytes(allocation.retained) + " deleted but not freed yet"
  ].filter(Boolean)

  return (
    <div className="grid gap-6">
      <SettingsList aria-label="Storage use">
        <div className="grid gap-3 px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-baseline gap-2">
              <strong className="text-2xl leading-8 font-medium tracking-tight text-ink tabular-nums">
                {format.bytes(use.used)}
              </strong>
              <span className="text-[13px] text-fg-muted">
                {allocation.limit > 0 ? "of " + format.bytes(allocation.limit) : "with uploads turned off"}
              </span>
            </p>
            <Button variant="secondary" onClick={() => edit(true)}>Change limit</Button>
          </div>
          <UsageBar use={use} />
          <p className="text-xs leading-4 text-fg-muted">{details.join(", ")}</p>
        </div>
      </SettingsList>
      {allocation.principals.length > 1 && (
        <SettingsList title="People" level={3}>
          {allocation.principals.map((person) => (
            <SettingsRow
              key={person.principal}
              icon={<UserRoundIcon />}
              title={person.principal}
              hint={person.reserved > 0 ? format.bytes(person.reserved) + " held for uploads" : undefined}
            >
              <span className="tabular-nums">{format.bytes(person.used)}</span>
            </SettingsRow>
          ))}
        </SettingsList>
      )}
      {editing && (
        <StorageLimitDialog
          app={allocation.id}
          name={appName(allocation.app)}
          used={use.used}
          limit={allocation.limit}
          close={() => edit(false)}
        />
      )}
    </div>
  )
}
