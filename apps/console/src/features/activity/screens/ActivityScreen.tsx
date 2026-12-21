/**
 * Recent events across every app.
 * @stability unstable
 * @since 0.0.1
 */
import { useSearch } from "@tanstack/react-router"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { eventsAtom } from "../../execution/atoms/events.ts"
import { ActivitySkeleton } from "../components/ActivitySkeleton.tsx"

/**
 * One server page of events, newest first. Each event links to its deliveries on the Events page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActivityScreen() {
  const { before = "" } = useSearch({ from: "/_app/activity" })

  return (
    <QueryState atom={eventsAtom(before)} name="activity" pending={<ActivitySkeleton />}>
      {({ items, next }) => <ResourceList rows={items} next={next} selected={undefined} />}
    </QueryState>
  )
}
