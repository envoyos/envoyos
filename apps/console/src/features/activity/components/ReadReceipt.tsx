import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { useEffect, useRef } from "react"
import { listView } from "../../../lib/view.ts"
import type { Screen } from "../../../providers/ScreenContext.tsx"

/**
 * Submit only for an opened notification, never while preloading its list.
 * @stability unstable
 * @since 0.0.1
 */
export function ReadReceipt({ operator, view }: Pick<Screen, "operator" | "view">) {
  const { result, submit } = useMutation(operator.readReceipt(view.id))
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    if (!result.waiting) submit()
  }, [submit, result.waiting])
  useEffect(() => {
    if (operator.preview && result._tag === "Success" && !result.waiting) operator.list(listView(view)).invalidate()
  }, [operator, result, view])
  if (result._tag !== "Failure" || result.waiting) return null
  return (
    <div role="alert" className="my-3 flex items-center gap-2 text-xs text-danger">
      Couldn’t mark this notification as read.
      <Button size="sm" variant="secondary" onClick={() => submit()}>Try again</Button>
    </div>
  )
}
