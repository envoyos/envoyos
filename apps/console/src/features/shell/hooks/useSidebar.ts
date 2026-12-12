import { usePreference } from "@envoyos/react/Access"
import { defaults } from "../model/sidebar.ts"

/**
 * Keep preview shortcuts separate from the owner’s workspace.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useSidebar(preview: boolean) {
  const [pins, setPins] = usePreference(preview ? "console.demo.pins" : "console.pins", "")
  const favorites = pins.split(",").filter(Boolean)
  const [items, save] = usePreference(preview ? "console.demo.sidebar" : "console.sidebar", defaults.join(","))
  const visible = items.split(",").filter(Boolean)

  return { favorites, setPins, visible, save }
}
