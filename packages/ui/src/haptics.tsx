/**
 * Haptic feedback for touch devices, shared through one provider.
 * @stability unstable
 * @since 0.0.1
 */
import { createContext, type ReactNode, use, useCallback, useEffect, useMemo, useRef } from "react"

import { WebHaptics } from "web-haptics"

/**
 * Light and selection are single taps; the rest are web-haptics presets.
 * @category models
 * @stability unstable
 * @since 0.0.1
 */
export type HapticKind = "light" | "selection" | "success" | "nudge" | "error"

const PATTERNS: Record<HapticKind, Parameters<WebHaptics["trigger"]>[0]> = {
  light: [{ duration: 12, intensity: 0.4 }],
  selection: [{ duration: 8, intensity: 0.25 }],
  success: "success",
  nudge: "nudge",
  error: "error"
}

type Trigger = (kind?: HapticKind) => void

const NOOP: Trigger = () => undefined

const HapticsContext = createContext<Trigger>(NOOP)

/**
 * One shared WebHaptics instance; components call `useHaptics()` and stay silent without it.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function HapticsProvider({
  children,
  enabled = true
}: {
  readonly children: ReactNode
  readonly enabled?: boolean
}) {
  const haptics = useRef<WebHaptics | null>(null)

  useEffect(() => {
    if (!enabled || !WebHaptics.isSupported) {
      return undefined
    }
    const instance = new WebHaptics()
    haptics.current = instance
    return () => {
      instance.destroy()
      haptics.current = null
    }
  }, [enabled])

  const trigger = useMemo<Trigger>(
    () => (kind = "light") => {
      void haptics.current?.trigger(PATTERNS[kind])
    },
    []
  )

  return <HapticsContext value={trigger}>{children}</HapticsContext>
}

/**
 * Returns a function that plays a haptic of the given kind, `light` by default. It does nothing outside a
 * `HapticsProvider`, when the provider is disabled, or on devices without haptics.
 * @category hooks
 * @stability unstable
 * @since 0.0.1
 */
export function useHaptics(): Trigger {
  return use(HapticsContext)
}

/**
 * Wraps a caller's event handler so the device taps `kind` first, then the handler runs with the same arguments.
 * The result stays stable while `kind` and `handler` do, so it can go straight to a primitive's event prop.
 *
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useHapticHandler<Args extends ReadonlyArray<unknown>>(
  kind: HapticKind,
  handler: ((...args: Args) => unknown) | undefined
): (...args: Args) => void {
  const trigger = useHaptics()

  return useCallback((...args: Args) => {
    trigger(kind)
    handler?.(...args)
  }, [handler, kind, trigger])
}
