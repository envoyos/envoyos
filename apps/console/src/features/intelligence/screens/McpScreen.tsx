import { Button } from "@envoyos/ui/button"
import { PlusIcon } from "@envoyos/ui/icons"
import { useState } from "react"

import { ResourceList } from "../../../components/ResourceList.tsx"
import { McpClientSetup } from "../components/McpClientSetup.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function McpScreen() {
  const [creating, setCreating] = useState(false)

  if (creating) return <McpClientSetup close={() => setCreating(false)} />

  return (
    <div className="flex h-full flex-col">
      <div className="flex justify-end px-3 pt-4 @min-[720px]:px-[22px]">
        <Button size="sm" onClick={() => setCreating(true)}>
          <PlusIcon />New MCP client
        </Button>
      </div>
      <div className="min-h-0 flex-1">
        <ResourceList />
      </div>
    </div>
  )
}
