/**
 * Faster host polling while a screen waits on a queued request.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomMount } from "@envoyos/react/Runtime"

import { hostRequestAtom } from "../atoms/host.ts"

/**
 * Render while a host request is queued but not yet in the report. It polls the host every 2 seconds until it
 * unmounts. Live mode only: preview has no host agent.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function HostRequestPolling() {
  useAtomMount(hostRequestAtom)

  return null
}
