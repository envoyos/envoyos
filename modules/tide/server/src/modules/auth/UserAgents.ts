// What a browser's user agent says about the device, in words a person recognizes.

const systems: ReadonlyArray<readonly [RegExp, string]> = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/CrOS/, "Chromebook"],
  [/Macintosh|Mac OS X/, "Mac"],
  [/Windows/, "Windows"],
  [/Linux/, "Linux"]
]

// Edge and Chrome say Safari too, and Edge says Chrome: the first match wins.
const browsers: ReadonlyArray<readonly [RegExp, string]> = [
  [/Edg\//, "Edge"],
  [/Firefox\//, "Firefox"],
  [/Chrome\//, "Chrome"],
  [/Safari\//, "Safari"]
]

const find = (list: ReadonlyArray<readonly [RegExp, string]>, userAgent: string | undefined) =>
  list.find(([pattern]) => pattern.test(userAgent ?? ""))?.[1]

/**
 * The kind of device: "iPhone", "Mac", "Windows"; `undefined` when the user agent doesn't say.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const systemOf = (userAgent: string | undefined): string | undefined => find(systems, userAgent)

/**
 * The browser: "Chrome", "Safari"; `undefined` when the user agent doesn't say.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const browserOf = (userAgent: string | undefined): string | undefined => find(browsers, userAgent)

/**
 * A browser on a device: "Chrome on Mac", "Safari on iPhone", or "A browser" when the user agent says nothing.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const deviceOf = (userAgent: string | undefined): string => {
  const browser = browserOf(userAgent)
  const system = systemOf(userAgent)
  if (browser !== undefined && system !== undefined) return `${browser} on ${system}`
  return browser ?? system ?? "A browser"
}
