import { EventStream } from "../../../components/EventStream.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActivityScreen() {
  return <ResourceList render={(rows) => <EventStream rows={rows} />} />
}
