/**
 * A bounded in-process cache that forgets its least recently used entry first.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * A cache of at most `capacity` entries. Reading an entry marks it as the most recently used.
 * @internal
 */
export interface RecentlyUsed<K, V> {
  readonly get: (key: K) => V | undefined
  readonly set: (key: K, value: V) => void
}

/**
 * Creates an empty cache that holds at most `capacity` entries.
 * @internal
 */
export const make = <K, V>(capacity: number): RecentlyUsed<K, V> => {
  // A Map iterates in insertion order, so re-inserting an entry on each read keeps the oldest entry first.
  const entries = new Map<K, V>()
  return {
    get: (key) => {
      const value = entries.get(key)
      if (value === undefined) return undefined
      entries.delete(key)
      entries.set(key, value)
      return value
    },
    set: (key, value) => {
      entries.delete(key)
      entries.set(key, value)
      if (entries.size > capacity) entries.delete(entries.keys().next().value!)
    }
  }
}
