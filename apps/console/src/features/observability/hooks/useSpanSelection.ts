import { useRouter, useRouterState } from "@tanstack/react-router"
import type { Entry } from "../../../lib/records.ts"

/**
 * Replace the span in the URL without adding every selection to browser history.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useSpanSelection() {
  const router = useRouter()
  const location = useRouterState({ select: (s) => s.location.href })
  const url = new URL(location, window.location.origin)
  const selected = url.searchParams.get("span")

  function select(row: Entry) {
    url.searchParams.set("span", String(row.span ?? row.id))
    router.history.replace(url.pathname + "?" + url.searchParams)
  }

  return { selected, select }
}
