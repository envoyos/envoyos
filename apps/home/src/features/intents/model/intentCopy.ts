/**
 * The words the intent page uses for what the source app asks.
 * @stability unstable
 * @since 0.0.1
 */
import type { IntentView } from "@envoyos/api/Intents"

type View = typeof IntentView.Type

const verbs: Record<View["action"], string> = { open: "open", edit: "edit", share: "share", capture: "save" }

/**
 * The page heading, such as "Journal wants to share text". The source name is the one Core read from the
 * installation that made the intent.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const heading = ({ action, source, subject }: View) => {
  const thing = subject.file ? "a file" : subject.reference ? "an item" : "text"

  return source.name + " wants to " + verbs[action] + " " + thing
}

/**
 * What the page says when no handler is listed.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const unhandled = ({ action }: View) => "No installed app can " + verbs[action] + " this yet."

/**
 * What the page says when sending to `app` failed with the error `tag`. `Conflict` has no message: the request was
 * already sent or expired, so the page reloads and shows that instead.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const dispatchFailure = (tag: string | undefined, app: string) => {
  switch (tag) {
    case "Conflict":
      return undefined
    case "Missing":
      return app + " is no longer installed. Pick another app."
    case "Forbidden":
      return app + " can’t take this item. Pick another app."
    default:
      return "Couldn’t send it to " + app + ". Check the connection and try again."
  }
}
