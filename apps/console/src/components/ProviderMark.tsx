/**
 * Local brand assets keep account lookups off third-party servers.
 * @stability unstable
 * @since 0.0.1
 */
import { PlugIcon } from "@envoyos/ui/icons"

const providers = new Set([
  "tide",
  "google",
  "github",
  "cloudflare",
  "vercel",
  "posthog",
  "openai",
  "anthropic",
  "claude"
])

/**
 * Preserve contrast for monochrome provider marks in both themes.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ProviderMark({ provider }: { provider: string }) {
  const name = provider.trim().toLowerCase()
  const id = name.startsWith("claude") ? "claude" : name.startsWith("gpt-") || name === "codex" ? "openai" : name

  if (!providers.has(id)) return <PlugIcon size={18} />

  const tone = ["vercel", "anthropic"].includes(id)
    ? "invert dark:invert-0"
    : ["github", "openai", "tide"].includes(id)
    ? "dark:invert"
    : ""

  return <img alt="" className={"size-5 object-contain " + tone} src={"/assets/providers/" + id + ".svg"} />
}
