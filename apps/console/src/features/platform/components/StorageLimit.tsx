/**
 * How much file storage an app uses, and the limit the owner sets.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { Progress } from "@envoyos/ui/progress"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { useState } from "react"

import { StorageLimitDialog } from "../../data/components/StorageLimitDialog.tsx"
import type { Workload } from "../model/workload.ts"

/**
 * The row with the app's file storage and its limit.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StorageLimit({ app, name, usage }: { app: string; name: string; usage: Workload["storage"] }) {
  const format = useFormat()
  const [editing, setEditing] = useState(false)

  const { limit, reserved, stored } = usage
  const used = stored + reserved

  return (
    <SettingsRow
      title="File storage"
      hint={format.bytes(used) + " of " + format.bytes(limit) + (used >= limit ? ". The app can’t save more." : "")}
    >
      <Progress
        className="w-20"
        size="sm"
        aria-label="File storage used"
        value={limit ? Math.min(100, used * 100 / limit) : 100}
        tone={used >= limit ? "danger" : "accent"}
      />
      <Button variant="secondary" onClick={() => setEditing(true)}>Edit limit</Button>
      {editing && (
        <StorageLimitDialog app={app} name={name} used={used} limit={limit} close={() => setEditing(false)} />
      )}
    </SettingsRow>
  )
}
