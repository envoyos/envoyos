/**
 * The saved display settings of the current list.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Access"
import { useRouteContext } from "@tanstack/react-router"
import { Option, Schema } from "effect"

import { displaySettings } from "../components/DisplayOptions.tsx"
import { useScreen } from "./useScreen.ts"

const decodeSettings = Schema.decodeOption(Schema.fromJsonString(displaySettings))

/**
 * The current list's saved layout, its preference key prefix and the setter. `key` names the list when a page shows
 * more than one. Preview keeps its own keys.
 * @internal
 */
export function useCollectionDisplay(key?: string) {
  const { view } = useScreen()
  const { scenario } = useRouteContext({ from: "__root__" })
  const prefix = (scenario ? "console.demo." : "console.") + view.page + (key ? "." + key : "")
  const [displayState, setDisplayState] = usePreference(prefix + ".display", "", "json")

  return { prefix, savedDisplay: Option.getOrUndefined(decodeSettings(displayState)), setDisplayState }
}
