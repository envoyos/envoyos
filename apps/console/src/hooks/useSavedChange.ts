import { useEffect, useEffectEvent } from "react"
import { listView } from "../lib/routeView.ts"
import { useScreen } from "./useScreen.ts"

/**
 * Live writes invalidate their query keys. Preview writes need an explicit refresh.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useSavedChange(saved: boolean, message?: string, close?: () => void) {
  const { operator, view, notify } = useScreen()
  const finish = useEffectEvent(() => {
    if (operator.preview) operator.list(listView(view)).invalidate()
    if (message) notify(message)
    close?.()
  })
  useEffect(() => {
    if (saved) finish()
  }, [saved])
}
