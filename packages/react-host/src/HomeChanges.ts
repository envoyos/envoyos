/**
 * Pending Home edits survive navigation before the settings request completes.
 * @stability unstable
 * @since 0.0.1
 */
import { Option, Schema } from "effect"

const changes = Schema.Record(Schema.String, Schema.Json)
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(changes))

/**
 * Keep private edits apart from the signed-out desktop until the API acknowledges them.
 * @stability unstable
 * @category storage
 * @since 0.0.1
 */
export function homeChanges(owner: string, storage?: Storage) {
  const key = "home.pending." + owner

  function read(): typeof changes.Type {
    try {
      return Option.getOrElse(decode((storage ?? localStorage).getItem(key)), () => ({}))
    } catch {
      // Blocked browser storage must not prevent normal server sync.
      return {}
    }
  }

  function save(values: typeof changes.Type) {
    try {
      if (Object.keys(values).length) (storage ?? localStorage).setItem(key, JSON.stringify(values))
      else (storage ?? localStorage).removeItem(key)
      return true
    } catch {
      return false
    }
  }

  return {
    read,
    stage: (name: string, value: typeof Schema.Json.Type) => save({ ...read(), [name]: value }),
    acknowledge(patch: typeof changes.Type) {
      // An in-flight save can finish after another edit, including edits from another tab.
      return save(
        Object.fromEntries(
          Object.entries(read()).filter(([name, value]) => JSON.stringify(value) !== JSON.stringify(patch[name]))
        )
      )
    }
  }
}
