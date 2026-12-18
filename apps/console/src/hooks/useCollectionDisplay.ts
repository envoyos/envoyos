import { usePreference } from "@envoyos/react/Access"
import { Option, Schema } from "effect"
import { displaySettings } from "../components/DisplayOptions.tsx"
import { useScreen } from "./useScreen.ts"

const decodeSettings = Schema.decodeOption(Schema.fromJsonString(displaySettings))

/** @internal */
export function useCollectionDisplay() {
  const { operator, view } = useScreen()
  const prefix = (operator.preview ? "console.demo." : "console.") + view.page
  const [displayState, setDisplayState] = usePreference(prefix + ".display", "", "json")
  return { prefix, savedDisplay: Option.getOrUndefined(decodeSettings(displayState)), setDisplayState }
}
