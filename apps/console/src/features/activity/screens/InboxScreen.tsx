import { useRouterState } from "@tanstack/react-router"

import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { keyOf } from "../../../lib/records.ts"

/** @stability unstable */
export function InboxScreen() {
  const { rows, href } = useScreen()
  const requested = useRouterState({ select: (state) => new URLSearchParams(state.location.searchStr).get("id") })
  const missing = requested && !rows.some((row) => keyOf(row) === requested)

  return (
    <ResourceList
      key={requested}
      header={missing && (
        <p role="status" className="px-5 py-2 text-xs text-fg-muted">
          This message is outside the current page. <a className="underline" href={href("inbox")}>Clear selection</a>
        </p>
      )}
    />
  )
}
