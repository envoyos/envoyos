/**
 * The Activity section: notices and approval requests arriving, and the owner settling them.
 * @stability unstable
 * @since 0.0.1
 */
import { stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Group, RecordPicker } from "@envoyos/preview/PanelControls"
import { useAtomValue } from "@envoyos/react/Runtime"
import { useState } from "react"

import { notify, readAll, requestApproval, settleApproval } from "../actions/activity.ts"
import type { World } from "../world/World.ts"

/**
 * The Activity section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActivitySection() {
  const { activity, desktop } = worldOf<World>(useAtomValue(stateAtom))
  const [chosen, pick] = useState<string>()
  const approval = activity.approvals.find((row) => row.id === chosen) ?? activity.approvals[0]
  const app = desktop.apps[0]?.id ?? "system"
  const unread = activity.inbox.filter((row) => row.status === "Unread").length

  return (
    <>
      <Group title="Notifications" hint={unread + " unread of " + activity.inbox.length + "."}>
        <div className="flex flex-wrap gap-2">
          <Act entry={notify(app, "Backup finished")}>New notice</Act>
          <Act entry={readAll()}>Mark all read</Act>
        </div>
      </Group>
      <Group title="Approvals" hint={activity.approvals.length + " waiting."}>
        <Act entry={requestApproval(app)}>New request</Act>
        <RecordPicker
          label="Approval"
          records={activity.approvals}
          id={(row) => row.id}
          describe={(row) => row.title + " (" + row.app + ")"}
          value={approval?.id}
          onChange={pick}
        />
        {approval && <Act entry={settleApproval(approval.id)}>Settle it</Act>}
      </Group>
    </>
  )
}
