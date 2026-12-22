/**
 * Recent events across every app.
 * @stability unstable
 * @since 0.0.1
 */
import { useSearch } from "@tanstack/react-router"
import { useMemo } from "react"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { eventsAtom } from "../../execution/atoms/events.ts"
import { ActivitySkeleton } from "../components/ActivitySkeleton.tsx"
import { activityList } from "../model/listings.ts"

/**
 * One server page of events, newest first. Each event links to its deliveries on the Events page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActivityScreen() {
  const { before = "" } = useSearch({ from: "/_app/activity" })
  const listing = useMemo(() => activityList(before), [before])

  return (
    <QueryState atom={eventsAtom(before)} name="activity" pending={<ActivitySkeleton />}>
      {({ items, next }) => <ResourceList listing={listing} rows={items} next={next} selected={undefined} />}
    </QueryState>
  )
}
