/**
 * Local brand assets keep account lookups off third-party servers. Each mark is a plain `new URL(…, import.meta.url)`
 * asset, which Vite, webpack, Rollup and esbuild all resolve; the build copies `src/providers` beside the output.
 * @stability unstable
 * @since 0.0.1
 */
import { PlugIcon } from "./icons.tsx"
import { cn } from "./lib/cn.ts"

const providerMarks = new Map([
  ["anthropic", new URL("./providers/anthropic.svg", import.meta.url).href],
  ["axiom", new URL("./providers/axiom.svg", import.meta.url).href],
  ["claude", new URL("./providers/claude.svg", import.meta.url).href],
  ["cloudflare", new URL("./providers/cloudflare.svg", import.meta.url).href],
  ["github", new URL("./providers/github.svg", import.meta.url).href],
  ["google", new URL("./providers/google.svg", import.meta.url).href],
  ["ollama", new URL("./providers/ollama.svg", import.meta.url).href],
  ["openai", new URL("./providers/openai.svg", import.meta.url).href],
  ["openrouter", new URL("./providers/openrouter.svg", import.meta.url).href],
  ["posthog", new URL("./providers/posthog.svg", import.meta.url).href],
  ["telegram", new URL("./providers/telegram.svg", import.meta.url).href],
  ["vercel", new URL("./providers/vercel.svg", import.meta.url).href]
])

/**
 * Every provider with a mark of its own.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const providerNames: ReadonlyArray<string> = [...providerMarks.keys()]

/**
 * A provider's mark, or a plug for one without a mark, in the same 20 px box so rows never shift. Model names such as
 * `claude-…`, `gpt-…` and `codex` take their maker's mark. Monochrome marks keep their contrast in both themes.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ProviderMark({ provider }: { readonly provider: string }) {
  const name = provider.trim().toLowerCase()
  const id = name.startsWith("claude") ? "claude" : name.startsWith("gpt-") || name === "codex" ? "openai" : name

  const src = providerMarks.get(id)
  // The width and height attributes reserve the box before styles load, for the image and the fallback alike.
  if (!src) return <PlugIcon aria-hidden="true" size={20} className="size-5" />

  const tone = ["vercel", "anthropic"].includes(id)
    ? "invert dark:invert-0"
    : ["axiom", "github", "ollama", "openai", "openrouter"].includes(id)
    ? "dark:invert"
    : ""

  return <img alt="" width={20} height={20} className={cn("size-5 object-contain", tone)} src={src} />
}
