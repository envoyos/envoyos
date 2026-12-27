/**
 * The Personalization row that picks where quick capture sends text.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react-host/Preferences"
import { useAtomValue } from "@envoyos/react/Runtime"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { Choice } from "../../../components/Choice.tsx"
import { handlersAtom } from "../../intents/atoms/intents.ts"
import { captureHandlers, captureKey, defaultHandler, handlerKey } from "../model/handlers.ts"

/**
 * Lists every handler that takes captured text. With none installed, it says so.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CaptureSetting() {
  const [chosen, choose] = usePreference(captureKey, "")
  const listed = Option.getOrUndefined(AsyncResult.value(useAtomValue(handlersAtom))) ?? []
  const usable = captureHandlers(listed)
  const current = defaultHandler(listed, chosen)

  return (
    <SettingsRow
      title="Quick capture"
      hint={usable.length ? "Where text you capture from search goes." : "No app takes captured text yet."}
    >
      {usable.length > 0 && (
        <Choice
          label="Quick capture"
          className="w-60 max-w-full"
          value={current ? handlerKey(current) : ""}
          onValueChange={choose}
          options={usable.map((item) => ({ value: handlerKey(item), label: item.name + ": " + item.handler.title }))}
        />
      )}
    </SettingsRow>
  )
}
