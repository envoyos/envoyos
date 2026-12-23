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
import { title } from "../../../lib/displayRecord.ts"
import { approveRun, rejectRun } from "../atoms/approvals.ts"
import type { Approval } from "../model/approval.ts"
import { approvalActions, expired } from "../model/approvalActions.ts"
import { ActionConfirm } from "./ActionConfirm.tsx"

/**
 * Decide a pending request. The decision names the request digest the owner reviewed. Core rejects a decision past the
 * deadline, so an expired request says so in place of the buttons.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApprovalActions({ approval }: { approval: Approval }) {
  const { notify } = useScreen()
  const writes = { approve: useWrite(approveRun(approval.id)), reject: useWrite(rejectRun(approval.id)) }
  const [confirming, confirm] = useState<keyof typeof approvalActions>()
  const available = (["approve", "reject"] as const).filter((name) => approvalActions[name].available(approval))
  const close = () => confirm(undefined)
  // The deadline passes while the record is open, so the check follows a clock instead of the render time.
  const now = useNow()

  if (expired(approval, now)) {
    return <p className="text-fg-muted">This request expired. The app can ask again.</p>
  }

  return (
    <>
      {available.map((name) => (
        <Button
          key={name}
          variant="secondary"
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
          <p>{title(approval)}</p>
        </ActionConfirm>
      )}
    </>
  )
}
