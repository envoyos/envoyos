/**
 * Color token swatches that show a token's light and dark theme values side by side.
 * @stability unstable
 * @since 0.0.1
 */
import darkTheme from "@envoyos/ui/dark.css?raw"
import { CheckIcon } from "@envoyos/ui/icons"
import { cn } from "@envoyos/ui/lib/cn"
import lightTheme from "@envoyos/ui/styles.css?raw"
import { useEffect, useMemo, useState } from "react"

/**
 * A color token with its CSS variable and its value in each theme.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Token {
  readonly name: string
  readonly variable: string
  readonly light: string
  readonly dark: string
}

// Keep both samples independent of the active theme and any local accent overrides.
function defaults(css: string) {
  const values = new Map<string, string>()

  for (const [, key, value] of css.matchAll(/(--color-[\w-]+):\s*([^;]+);/g)) {
    if (key && value && !values.has(key)) values.set(key, value)
  }

  for (const [key, value] of values) {
    const reference = /^var\((--color-[\w-]+)\)$/.exec(value)?.[1]
    if (reference) values.set(key, values.get(reference) ?? value)
  }

  return values
}

const light = defaults(lightTheme)
const dark = defaults(darkTheme)

/**
 * Reads a token's light and dark values from the kit's theme sheets. A variable the light theme lacks throws.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function colorToken(name: string, variable: string): Token {
  const value = light.get(variable)
  if (!value) throw new Error("Missing color " + variable)

  return { name, variable, light: value, dark: dark.get(variable) ?? value }
}

const PAGE = colorToken("Page", "--color-bg")

function Half({ page, value, theme }: { readonly page: string; readonly value: string; readonly theme: string }) {
  const base = useMemo(() => ({ background: page }), [page])
  const fill = useMemo(() => ({ background: value }), [value])

  return (
    <span className="relative block h-16 flex-1" style={base} title={`${theme}: ${value}`}>
      <span className="absolute inset-0" style={fill} />
    </span>
  )
}

/**
 * Both theme values of one token side by side; pressing it copies the variable.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Swatch({ token }: { readonly token: Token }) {
  const value = `var(${token.variable})`
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle")
  const copied = state === "copied"

  useEffect(() => {
    if (state === "idle") return

    const timer = setTimeout(() => setState("idle"), 1400)

    return () => clearTimeout(timer)
  }, [state])

  const copy = () => {
    navigator.clipboard.writeText(value).then(
      () => setState("copied"),
      () => setState("failed")
    )
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${token.variable}`}
      className="group flex min-w-0 flex-col gap-2.5 rounded-xl p-1.5 text-left focus-ring"
    >
      {/* Copied feedback sits over the chip and only fades, so nothing around it moves. */}
      <span className="relative flex w-full overflow-hidden rounded-lg shadow-[0_0_0_1px_var(--color-border)] transition-shadow duration-150 group-hover:shadow-[0_0_0_1px_var(--color-border-strong)]">
        <Half page={PAGE.light} value={token.light} theme="Light" />
        <Half page={PAGE.dark} value={token.dark} theme="Dark" />
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-0 grid place-items-center transition-opacity duration-150",
            state === "idle" ? "opacity-0" : "opacity-100"
          )}
        >
          <span className="inline-flex h-6 items-center gap-1 rounded-full bg-popover px-2.5 text-[12px] font-medium text-fg shadow-menu">
            {copied ? <CheckIcon className="size-3.5" aria-hidden="true" /> : null}
            {copied ? "Copied" : "Couldn’t copy"}
          </span>
        </span>
      </span>
      <span className="flex min-w-0 flex-col gap-0.5 px-1 pb-1">
        <span className="text-[13px] font-semibold text-fg">{token.name}</span>
        <span className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 font-mono text-[11px] leading-4 text-fg-subtle">
          <span className="font-sans font-medium">Light</span>
          <span className="[overflow-wrap:anywhere]">{token.light}</span>
          <span className="font-sans font-medium">Dark</span>
          <span className="[overflow-wrap:anywhere]">{token.dark}</span>
        </span>
      </span>
      <output className="sr-only">
        {state === "copied" ? `Copied ${value}` : state === "failed" ? `Couldn’t copy ${value}` : ""}
      </output>
    </button>
  )
}
