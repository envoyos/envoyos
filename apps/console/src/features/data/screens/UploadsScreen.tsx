import { ResourceList } from "../../../components/ResourceList.tsx"
import { VolumeSummary } from "../../../components/VolumeSummary.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UploadsScreen() {
  return (
    <ResourceList>
      <VolumeSummary />
    </ResourceList>
  )
}
