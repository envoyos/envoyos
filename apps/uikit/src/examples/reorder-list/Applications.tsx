/**
 * Reorder list example: applications the reader arranges by dragging a handle or with the arrow keys.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { AppLabel, appName } from "@envoyos/react-host/AppLabel"
import { ReorderList } from "@envoyos/ui/reorder-list"

const apps = ["journal", "library", "drive", "photos", "analytics"]

/**
 * Applications the reader arranges by dragging a handle or with the arrow keys.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Applications() {
  const [values, change] = useState(apps)

  return (
    <div className="w-full max-w-xs rounded-xl bg-popover p-2 shadow-popover">
      <ReorderList label="Applications" values={values} change={change} name={appName}>
        {(app, handle) => (
          <div className="flex items-center gap-2 rounded-md p-1 hover:bg-hover">
            {handle}
            <AppLabel app={app} />
          </div>
        )}
      </ReorderList>
    </div>
  )
}
