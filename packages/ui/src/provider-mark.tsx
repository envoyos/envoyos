/**
 * Local brand assets keep account lookups off third-party servers.
 * @stability unstable
 * @since 0.0.1
 */
import { PlugIcon } from "./icons.tsx"

const providerMarks = new Map([
  ["anthropic", new URL("./providers/anthropic.svg?no-inline", import.meta.url).href],
  ["claude", new URL("./providers/claude.svg?no-inline", import.meta.url).href],
  ["cloudflare", new URL("./providers/cloudflare.svg?no-inline", import.meta.url).href],
  ["github", new URL("./providers/github.svg?no-inline", import.meta.url).href],
  ["google", new URL("./providers/google.svg?no-inline", import.meta.url).href],
  ["openai", new URL("./providers/openai.svg?no-inline", import.meta.url).href],
  ["posthog", new URL("./providers/posthog.svg?no-inline", import.meta.url).href],
  ["tide", new URL("./providers/tide.svg?no-inline", import.meta.url).href],
  ["vercel", new URL("./providers/vercel.svg?no-inline", import.meta.url).href]
])

export const providerNames: ReadonlyArray<string> = [...providerMarks.keys()]

/**
 * Preserve contrast for monochrome provider marks in both themes.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ProviderMark({ provider }: { provider: string }) {
  const name = provider.trim().toLowerCase()
  const id = name.startsWith("claude") ? "claude" : name.startsWith("gpt-") || name === "codex" ? "openai" : name

  const src = providerMarks.get(id)
  if (!src) return <PlugIcon size={18} />

  const tone = ["vercel", "anthropic"].includes(id)
    ? "invert dark:invert-0"
    : ["github", "openai", "tide"].includes(id)
    ? "dark:invert"
    : ""

  return <img alt="" className={"size-5 object-contain " + tone} src={src} />
}
