/**
 * Mounts the share controls before binding the browser ceremony.
 * @stability unstable
 * @since 0.0.1
 */
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"

import { ShareScreen } from "./screens/ShareScreen.tsx"

/**
 * Attach the stable DOM used by the ceremony.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function mount() {
  const root = createRoot(document.getElementById("root")!)

  flushSync(() => root.render(<ShareScreen />))
}
