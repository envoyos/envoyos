/**
 * The Personalization row that picks where quick capture sends text.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react-host/Preferences"
import { useAtomValue } from "@envoyos/react/Runtime"
import { NativeSelect, NativeSelectOption } from "@envoyos/ui/native-select"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { handlersAtom } from "../../intents/atoms/intents.ts"
import { captureHandlers, captureKey, defaultHandler, handlerKey } from "../model/handlers.ts"

/**
 * Lists every handler that takes captured text. With none installed, it says so.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CaptureSetting({ className }: { readonly className: string }) {
  const [chosen, choose] = usePreference(captureKey, "")
  const listed = Option.getOrUndefined(AsyncResult.value(useAtomValue(handlersAtom))) ?? []
  const usable = captureHandlers(listed)
  const current = defaultHandler(listed, chosen)

  return (
    <label className={className}>
      Quick capture
      {usable.length === 0 ?
        <span className="text-xs text-fg-muted">No app takes captured text yet</span> :
        (
          <NativeSelect
            size="sm"
            value={current ? handlerKey(current) : ""}
            onChange={(event) => choose(event.currentTarget.value)}
          >
            {usable.map((item) => (
              <NativeSelectOption key={handlerKey(item)} value={handlerKey(item)}>
                {item.name}: {item.handler.title}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
    </label>
  )
}
