/**
 * The releases reported by the running server.
 * @stability unstable
 * @since 0.0.1
 */
import { useParams } from "@tanstack/react-router"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { deploymentsAtom } from "../atoms/deployments.ts"
import { DeploymentsSkeleton } from "../components/DeploymentsSkeleton.tsx"
import { deploymentList, deploymentRecord } from "../model/listings.tsx"

/**
 * List releases, with the open one beside the list.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DeploymentsScreen() {
  const { deploymentId } = useParams({ strict: false })

  return (
    <QueryState atom={deploymentsAtom} name="deployments" pending={<DeploymentsSkeleton />}>
      {(deployments) => (
        <ResourceList
          listing={deploymentList}
          record={deploymentRecord}
          rows={deployments}
          selected={deployments.find(({ id }) => id === deploymentId)}
        />
      )}
    </QueryState>
  )
}
