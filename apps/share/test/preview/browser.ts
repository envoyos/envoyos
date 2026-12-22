/**
 * The browser globals Share reads: the page's `location`, and `localStorage` for upload checkpoints. Import it before
 * any Share module.
 */
const storage = new Map<string, string>()

if (typeof globalThis.location === "undefined") {
  Object.assign(globalThis, { location: new URL("http://localhost:4003/") })
}

if (typeof globalThis.localStorage === "undefined") {
  // oxlint-disable-next-line landmines/no-test-doubles -- Node has no usable localStorage in Vitest workers.
  Object.assign(globalThis, {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
      removeItem: (key: string) => void storage.delete(key),
      clear: () => storage.clear()
    }
  })
}
