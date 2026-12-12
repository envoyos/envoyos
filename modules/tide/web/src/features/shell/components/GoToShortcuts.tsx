import { useHotkeys } from "@tanstack/react-hotkeys"
import { useNavigate } from "@tanstack/react-router"
import { useMemo } from "react"
import { SCREENS } from "../model/navigation.ts"

/** G then a screen's key (H for Home, C for Calendar, …), outside a text field, goes to that screen. */
export function GoToShortcuts() {
  const navigate = useNavigate()
  const hotkeys = useMemo(
    () =>
      SCREENS.flatMap((screen) =>
        screen.hotkey === undefined ? [] : [{
          hotkey: screen.hotkey,
          callback: () => void navigate({ to: screen.to }),
          options: { meta: { name: `Go to ${screen.label}` } }
        }]
      ),
    [navigate]
  )
  useHotkeys(hotkeys)
  return null
}
