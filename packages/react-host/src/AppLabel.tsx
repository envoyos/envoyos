/**
 * Application identities used across apps.
 * @stability unstable
 * @since 0.0.1
 */
import { CameraIcon, ChartLineIcon, FolderIcon, LayoutGridIcon, ServerIcon } from "@envoyos/ui/icons"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { createContext, use, useState } from "react"
import { identity } from "./IdentityMark.tsx"

/**
 * The host supplies trusted origins only for active, healthy web apps.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const AppIdentities = createContext<
  ReadonlyMap<string, { name: string; origin?: string | undefined; icon?: string | undefined }>
>(new Map())

const appMarks = new Map([
  ["system", [ServerIcon, "bg-field", "text-icon"] as const],
  ["tide", [null, "bg-white [&_img]:invert-0!", "text-sky-600 dark:text-sky-300"] as const],
  ["drive", [FolderIcon, "bg-amber-500/15", "text-amber-700 dark:text-amber-300"] as const],
  ["photos", [CameraIcon, "bg-rose-500/15", "text-rose-600 dark:text-rose-300"] as const],
  ["analytics", [ChartLineIcon, "bg-teal-500/15", "text-teal-700 dark:text-teal-300"] as const]
])

export const appNames: ReadonlyArray<string> = [...appMarks.keys()]

/** Display a slug as words without changing its routing key. */
export function appName(app: string) {
  return identity?.apps[app]?.name ?? app.replace(/[-_]+/g, " ").replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
}

export function AppMark({ app, large = false }: { app: string; large?: boolean }) {
  const registered = use(AppIdentities).get(app)
  const [failed, setFailed] = useState("")
  const src = registered?.origin && registered.icon && /^\/[a-zA-Z0-9_-]+\.(?:png|svg|webp)$/.test(registered.icon)
    ? new URL(registered.icon, registered.origin).href :
    identity?.apps[app]?.icon ?? identity?.apps[app]?.logo

  if (src && failed !== src) {
    return (
      <img
        src={src}
        referrerPolicy="no-referrer"
        onError={() => setFailed(src)}
        alt=""
        className={large ? "size-10 rounded-[11px] object-contain" : "size-4 rounded-sm object-contain"}
      />
    )
  }

  const [Icon, background, color] = appMarks.get(app) ?? [LayoutGridIcon, "bg-accent-solid/15", "text-icon"]
  return (
    <span
      aria-hidden="true"
      className={"grid shrink-0 place-items-center " + (large
        ? "size-10 rounded-[11px] " + background + " " + color
        : "size-4 [&_img]:size-4 " + color)}
    >
      {Icon ? <Icon size={large ? 22 : 15} /> : <ProviderMark provider={app} />}
    </span>
  )
}

export function AppLabel({ app }: { app: string }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1.5 align-middle">
      <AppMark app={app} />
      <span className="truncate">{use(AppIdentities).get(app)?.name ?? appName(app)}</span>
    </span>
  )
}
