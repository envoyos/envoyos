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
import { ExecutionSkeleton } from "../components/ExecutionSkeleton.tsx"
import { approvalList } from "../model/listings.ts"

/**
 * Every approval request, with Approve and Reject on the open one.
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
            listing={approvalList}
            rows={approvals}
            next={null}
            selected={selected}
            controls={selected && <ApprovalActions approval={selected} />}
          />
        )
      }}
    </QueryState>
  )
}
