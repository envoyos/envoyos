/**
 * The newest AI requests, one row each.
 * @stability unstable
 * @since 0.0.1
 */
import type { RequestRecord } from "@envoyos/protocol/AIBudgets"

import { Collection } from "../../../components/Collection.tsx"
import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { requestLimit, requestsAtom } from "../atoms/usage.ts"
import { type Dimension, matchesUsage, type UsageFilter } from "../model/usage.ts"
import { requestList } from "../model/usageListings.tsx"

/**
 * List recent requests that match the filters.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecentRequests({ filters, nameOf }: {
  filters: UsageFilter
  nameOf: (dimension: Dimension, id: string) => string
}) {
  const row = (request: typeof RequestRecord.Type) => ({
    ...request,
    name: nameOf("app", request.app),
    agentName: request.agent ? nameOf("agent", request.agent) : "",
    ...request.finished !== null && request.state !== "reconciled" &&
      { durationMs: request.finished - request.started },
    tokens: (request.input ?? 0) + (request.output ?? 0)
  })

  return (
    <QueryState atom={requestsAtom} name="recent requests" pending={<CollectionSkeleton />}>
      {(requests) => (
        <div className="-mx-3 @min-[720px]:-mx-[22px]">
          <Collection listing={requestList} rows={requests.filter(matchesUsage(filters)).map(row)} />
          {requests.length >= requestLimit && (
            <p className="px-3 text-xs text-fg-muted @min-[720px]:px-[22px]">
              These are the newest {requestLimit} requests.
            </p>
          )}
        </div>
      )}
    </QueryState>
  )
}
