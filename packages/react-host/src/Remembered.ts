/**
 * What this browser last showed, so the next visit starts from it instead of from defaults.
 * @stability unstable
 * @since 0.0.1
 */
import { Option, Result, Schema } from "effect"

/**
 * One value in this browser's local storage. Keep only what a page draws before its first read answers, such as names
 * and icons: never a credential or a record's content. A value that no longer matches `schema` reads as `None`, and a
 * browser that blocks storage remembers nothing.
 *
 * ```ts
 * import { remembered } from "@envoyos/react-host/Remembered"
 * import { Schema } from "effect"
 *
 * const names = remembered("example.names", Schema.Array(Schema.String))
 * names.write(["Tide"])
 * ```
 * @stability unstable
 * @category storage
 * @since 0.0.1
 */
export function remembered<A, I>(key: string, schema: Schema.Codec<A, I>) {
  const text = Schema.fromJsonString(schema)
  const attempt = <B>(work: () => B) => Result.getSuccess(Result.try(work))

  return {
    read: (): Option.Option<A> =>
      attempt(() => localStorage.getItem(key)).pipe(Option.flatMap(Schema.decodeUnknownOption(text))),
    write(value: A) {
      attempt(() => localStorage.setItem(key, Schema.encodeSync(text)(value)))
    }
  }
}
