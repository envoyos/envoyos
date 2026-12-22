/**
 * Published events and their deliveries.
 * @stability unstable
 * @since 0.0.1
 */
import { useSearch } from "@tanstack/react-router"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { eventDeliveriesAtom, eventsAtom } from "../atoms/events.ts"
import { EventActions } from "../components/EventActions.tsx"
import { ExecutionSkeleton } from "../components/ExecutionSkeleton.tsx"
import { eventList, eventRecord } from "../model/listings.ts"

/**
 * One server page of events, with the open event's deliveries and replay.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function EventsScreen() {
  const { id, before = "" } = useSearch({ from: "/_app/events" })

  return (
    <QueryState atom={eventsAtom(before)} name="events" pending={<ExecutionSkeleton />}>
      {({ items, next }) => {
        const selected = items.find((event) => event.id === id)
        return (
          <ResourceList
            listing={eventList}
            record={eventRecord}
            rows={items}
            next={next}
            selected={selected}
            related={selected && eventDeliveriesAtom(selected.id)}
            controls={selected && <EventActions event={selected} />}
          />
        )
      }}
    </QueryState>
  )
}
