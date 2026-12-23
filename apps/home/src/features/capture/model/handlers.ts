/**
 * Which handler quick capture sends to: the one the owner chose in Personalization, else the first that takes text.
 * @stability unstable
 * @since 0.0.1
 */
import type { HomeHandler } from "@envoyos/api/Intents"

type Listed = typeof HomeHandler.Type

/**
 * The preference that holds the chosen handler, as `app/handler`.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const captureKey = "home.capture.handler"

/**
 * The stable name of `handler` for the preference: the app's manifest id, which survives a reinstall under another
 * installation or slug.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const handlerKey = (handler: Listed) => handler.manifest + "/" + handler.handler.id

/**
 * The handlers that take captured text.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const captureHandlers = (handlers: ReadonlyArray<Listed>) =>
  handlers.filter((item) => item.handler.action === "capture" && item.handler.accepts.text)

/**
 * The handler quick capture uses for `chosen`. A choice whose app is gone falls back to the first handler.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const defaultHandler = (handlers: ReadonlyArray<Listed>, chosen: string) => {
  const usable = captureHandlers(handlers)

  return usable.find((item) => handlerKey(item) === chosen) ?? usable[0]
}
