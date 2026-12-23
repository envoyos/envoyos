/**
 * The quick capture draft: the text being written and the idempotency key that names it once it is sent. It lives in
 * the tab's session storage, so closing the palette or reloading the page keeps it until it lands.
 * @stability unstable
 * @since 0.0.1
 */
import { Option, Schema } from "effect"

/**
 * The text and its key. `key` is `""` until the text is first sent.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Draft {
  readonly text: string
  readonly key: string
}

const storageKey = "home.capture.draft"
const stored = Schema.fromJsonString(Schema.Struct({ text: Schema.String, key: Schema.String }))

/**
 * The draft to send for `text`. Sending the same text again reuses its key, so Core runs the handler once however
 * often a retry repeats. Edited text is a new capture with a new key.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const draftFor = (previous: Draft | undefined, text: string): Draft =>
  previous && previous.text === text && previous.key !== "" ? previous : { text, key: crypto.randomUUID() }

/**
 * The draft after the owner edits it to `text`. The key goes with any change, so a reload never sends new text under
 * the key of the old one.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const editDraft = (previous: Draft | undefined, text: string): Draft =>
  previous && previous.text === text ? previous : { text, key: "" }

/**
 * The tab's saved draft, if any.
 * @stability unstable
 * @category storage
 * @since 0.0.1
 */
export const savedDraft = (): Draft | undefined => {
  try {
    return Option.getOrUndefined(Schema.decodeUnknownOption(stored)(sessionStorage.getItem(storageKey)))
  } catch {
    // Storage blocked by the browser: the draft lives only while the prompt is open.
    return undefined
  }
}

/**
 * Save `draft` for this tab.
 * @stability unstable
 * @category storage
 * @since 0.0.1
 */
export const keepDraft = (draft: Draft) => {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(draft))
  } catch {
    // Storage blocked or full: the draft lives only while the prompt is open.
  }
}

/**
 * Drop the saved draft once it landed.
 * @stability unstable
 * @category storage
 * @since 0.0.1
 */
export const forgetDraft = () => {
  try {
    sessionStorage.removeItem(storageKey)
  } catch {
    // Nothing was saved.
  }
}
