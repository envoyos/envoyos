/**
 * Approve and reject controls for one approval request.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useState } from "react"

import { useNow } from "../../../hooks/useNow.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { approveRun, rejectRun } from "../atoms/approvals.ts"
import type { Approval } from "../model/approval.ts"
import { approvalActions, expired } from "../model/approvalActions.ts"
import { executionName } from "../model/recordName.ts"
import { ActionConfirm } from "./ActionConfirm.tsx"

/**
 * Decide a pending request. The decision names the request digest the owner reviewed. Core rejects a decision past the
 * deadline, so an expired request says so in place of the buttons. `size` is `sm` in a list row, whose status already
 * says that it expired.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApprovalActions({ approval, size }: { approval: Approval; size?: "sm" }) {
  const { notify } = useScreen()
  const writes = { approve: useWrite(approveRun(approval.id)), reject: useWrite(rejectRun(approval.id)) }
  const [confirming, confirm] = useState<keyof typeof approvalActions>()
  const available = (["reject", "approve"] as const).filter((name) => approvalActions[name].available(approval))
  const close = () => confirm(undefined)
  // The deadline passes while the record is open, so the check follows a clock instead of the render time.
  const now = useNow()

  if (expired(approval, now)) {
    return size ? null : <p className="text-xs text-fg-muted">The app can ask again.</p>
  }

  if (!available.length && !confirming) return null

  return (
    <span className={size ? "relative z-10 flex justify-end gap-1.5" : "contents"}>
      {available.map((name) => (
        <Button
          key={name}
          variant={name === "approve" ? "primary" : "secondary"}
          size={size}
          aria-label={size ? approvalActions[name].label + " " + executionName(approval) : undefined}
          loading={writes[name].pending}
          disabled={writes[name].pending}
          onClick={() => {
            writes[name].reset()
            confirm(name)
          }}
        >
          {approvalActions[name].label}
        </Button>
      ))}
      {confirming && (
        <ActionConfirm
          action={approvalActions[confirming]}
          write={writes[confirming]}
          input={{ digest: approval.digest ?? "", run: approval.run }}
          cancel={close}
          done={() => {
            close()
            notify(approvalActions[confirming].receipt)
          }}
        >
          <p>{executionName(approval)}</p>
        </ActionConfirm>
      )}
    </span>
  )
}
