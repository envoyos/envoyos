import { useCallback, useMemo, useRef, useState } from "react"

import darkTheme from "@envoyos/ui/dark.css?raw"
import { useHaptics } from "@envoyos/ui/haptics"
import { CheckIcon } from "@envoyos/ui/icons"
import { cn } from "@envoyos/ui/lib/cn"
import lightTheme from "@envoyos/ui/styles.css?raw"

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

  return values
}

const light = defaults(lightTheme)
const dark = defaults(darkTheme)

export function colorToken(name: string, variable: string): Token {
  const value = light.get(variable)
  if (!value) throw new Error("Missing color " + variable)

  return { name, variable, light: value, dark: dark.get(variable) ?? value }
}

const LIGHT_PAGE = light.get("--color-bg")!
const DARK_PAGE = dark.get("--color-bg")!

function Half({ page, value, theme }: { readonly page: string; readonly value: string; readonly theme: string }) {
  const base = useMemo(() => ({ background: page }), [page])
  const fill = useMemo(() => ({ background: value }), [value])
  return (
    <span className="relative block h-16 flex-1" style={base} title={`${theme}: ${value}`}>
      <span className="absolute inset-0" style={fill} />
    </span>
  )
}

/** Both theme values of one token side by side; pressing it copies the variable. */
export function Swatch({ token }: { readonly token: Token }) {
  const [copied, setCopied] = useState(false)
  // One reset timer, restarted on each copy, so rapid presses keep "Copied" up until the last one settles.
  const reset = useRef(0)
  const haptic = useHaptics()
  const copy = useCallback(() => {
    void navigator.clipboard.writeText(`var(${token.variable})`)
    haptic("selection")
    setCopied(true)
    window.clearTimeout(reset.current)
    reset.current = window.setTimeout(() => setCopied(false), 1200)
  }, [haptic, token.variable])

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${token.variable}`}
      className="group flex min-w-0 flex-col gap-2.5 rounded-xl p-1.5 text-left focus-ring"
    >
      {/* Copied feedback sits over the chip and only fades, so nothing around it moves. */}
      <span className="relative flex w-full overflow-hidden rounded-lg shadow-[0_0_0_1px_var(--color-border)] transition-shadow duration-150 group-hover:shadow-[0_0_0_1px_var(--color-border-strong)]">
        <Half page={LIGHT_PAGE} value={token.light} theme="Light" />
        <Half page={DARK_PAGE} value={token.dark} theme="Dark" />
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-0 grid place-items-center transition-opacity duration-150",
            copied ? "opacity-100" : "opacity-0"
          )}
        >
          <span className="inline-flex h-6 items-center gap-1 rounded-full bg-popover px-2.5 text-[12px] font-medium text-fg shadow-menu">
            <CheckIcon className="size-3.5" aria-hidden="true" />
            Copied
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
      <output className="sr-only">{copied ? `Copied var(${token.variable})` : ""}</output>
    </button>
  )
}
