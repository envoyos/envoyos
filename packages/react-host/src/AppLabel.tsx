/**
 * Application identities used across apps.
 * @stability unstable
 * @since 0.0.1
 */
import { brandImageAt } from "@envoyos/react/Branding"
import { LayoutGridIcon } from "@envoyos/ui/icons"
import { createContext, use, useState } from "react"

import { identity } from "./IdentityMark.tsx"

/**
 * The host supplies trusted origins only for active, healthy web apps.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const AppIdentities = createContext<
  ReadonlyMap<string, { slug?: string; name: string; origin?: string | undefined; icon?: string | undefined }>
>(new Map())

/**
 * Display a slug as words without changing its routing key.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function appName(app: string) {
  if (/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(app)) return "App " + app.slice(0, 8)
  return identity?.apps[app]?.name ?? app.replace(/[-_]+/g, " ").replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
}

/**
 * The app's own icon: its manifest icon from a trusted origin, then the installation's branding, then one generic
 * mark. Apps own their appearance, so this package holds no app's mark.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppMark({ app, large = false }: { app: string; large?: boolean }) {
  const registered = use(AppIdentities).get(app)
  const [failed, setFailed] = useState("")
  const slug = registered?.slug ?? app
  const brand = identity?.apps[slug]
  const manifestIcon =
    registered?.origin && registered.icon && /^\/[a-zA-Z0-9_-]+\.(?:png|svg|webp)$/.test(registered.icon)
      ? new URL(registered.icon, registered.origin).href
      : undefined
  const src = manifestIcon ?? brand?.icon ?? brand?.logo

  const tile = large ? "size-10 rounded-[11px]" : "size-4 rounded-sm"
  if (src && failed !== src) {
    return (
      <img
        src={brandImageAt(src, large ? 180 : 32)}
        referrerPolicy="no-referrer"
        onError={() => setFailed(src)}
        alt=""
        className={tile + " object-contain"}
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className={"grid shrink-0 place-items-center text-icon " + tile + (large ? " bg-accent-solid/15" : "")}
    >
      <LayoutGridIcon size={large ? 22 : 15} />
    </span>
  )
}

/**
 * An application's mark beside its display name.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppLabel({ app }: { app: string }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1.5 align-middle">
      <AppMark app={app} />
      <span className="truncate">{use(AppIdentities).get(app)?.name ?? appName(app)}</span>
    </span>
  )
}
