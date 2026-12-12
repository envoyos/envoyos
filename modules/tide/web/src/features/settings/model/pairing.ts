// The name a paired extension starts with, from the browser that pairs it: the extension runs in the same browser
// the person is using, more often than not.

// Edge and Opera say Chrome too, so they are checked first.
const BROWSERS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bEdg\//, "Edge"],
  [/\bOPR\//, "Opera"],
  [/\bChrome\//, "Chrome"]
]

const SYSTEMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bCrOS\b/, "ChromeOS"],
  [/\bAndroid\b/, "Android"],
  [/\bMac OS X\b|\bMacintosh\b/, "macOS"],
  [/\bWindows\b/, "Windows"],
  [/\bLinux\b/, "Linux"]
]

/** "Chrome on macOS", "Edge on Windows": the browser and system in `userAgent`, Chrome and this computer by default. */
export const extensionDeviceName = (userAgent: string): string => {
  const browser = BROWSERS.find(([pattern]) => pattern.test(userAgent))?.[1] ?? "Chrome"
  const system = SYSTEMS.find(([pattern]) => pattern.test(userAgent))?.[1]
  return system === undefined ? `${browser} on this computer` : `${browser} on ${system}`
}
