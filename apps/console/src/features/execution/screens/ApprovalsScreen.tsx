/**
 * Requests waiting for the owner's decision.
 * @stability unstable
 * @since 0.0.1
 */
import { useSearch } from "@tanstack/react-router"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { approvalsAtom } from "../atoms/approvals.ts"
import { ApprovalActions } from "../components/ApprovalActions.tsx"
import { ApprovalRun } from "../components/ApprovalRecord.tsx"
import { ExecutionSkeleton } from "../components/ExecutionSkeleton.tsx"
import type { Approval } from "../model/approval.ts"
import { approvalList, approvalRecord } from "../model/listings.ts"

const listing = { ...approvalList, actions: (approval: Approval) => <ApprovalActions approval={approval} size="sm" /> }

/**
 * Every approval request, with Approve and Reject on each row and on the open one.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApprovalsScreen() {
  const { id } = useSearch({ from: "/_app/approvals" })

  return (
    <QueryState atom={approvalsAtom} name="approvals" pending={<ExecutionSkeleton />}>
      {(approvals) => {
        const selected = approvals.find((approval) => approval.id === id)
        return (
          <ResourceList
            listing={listing}
            record={approvalRecord}
            rows={approvals}
            next={null}
            selected={selected}
            inspector={selected && <ApprovalRun approval={selected} />}
            controls={selected && <ApprovalActions approval={selected} />}
          />
        )
      }}
    </QueryState>
  )
}
