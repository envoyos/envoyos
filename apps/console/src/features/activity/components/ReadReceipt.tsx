import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { useEffect, useRef } from "react"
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
    if (!result.waiting) submit(view)
  }, [submit, result.waiting, view])

  if (result._tag !== "Failure" || result.waiting) return null
  return (
    <div role="alert" className="my-3 flex items-center gap-2 text-xs text-danger">
      Couldn’t mark this notification as read.
      <Button size="sm" variant="secondary" onClick={() => submit(view)}>Try again</Button>
    </div>
  )
}
