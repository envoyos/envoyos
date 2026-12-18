/**
 * Application identities used across apps.
 * @stability unstable
 * @since 0.0.1
 */
import { brandImageAt } from "@envoyos/react/Branding"
import {
  BookOpenIcon,
  CameraIcon,
  ChartLineIcon,
  FolderIcon,
  type IconProps,
  LayoutGridIcon,
  NotebookIcon,
  ServerIcon
} from "@envoyos/ui/icons"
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

function TideMark({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 3.25S5.5 9.6 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 9.6 12 3.25 12 3.25Z"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinejoin="round"
      />
      <path
        d="M7.75 14.75c1.42-1.4 2.83-1.4 4.25 0s2.83 1.4 4.25 0a4.25 4.25 0 0 1-8.5 0Z"
        fill="currentColor"
        fillOpacity={0.55}
      />
    </svg>
  )
}

const appMarks = new Map([
  ["tide", [TideMark, "bg-white", "text-black"] as const],
  ["journal", [NotebookIcon, "bg-violet-500/15", "text-violet-600 dark:text-violet-300"] as const],
  ["library", [BookOpenIcon, "bg-sky-500/15", "text-sky-700 dark:text-sky-300"] as const],
  ["system", [ServerIcon, "bg-field", "text-icon"] as const],
  ["drive", [FolderIcon, "bg-amber-500/15", "text-amber-700 dark:text-amber-300"] as const],
  ["photos", [CameraIcon, "bg-rose-500/15", "text-rose-600 dark:text-rose-300"] as const],
  ["analytics", [ChartLineIcon, "bg-teal-500/15", "text-teal-700 dark:text-teal-300"] as const]
])

export const appNames: ReadonlyArray<string> = [...appMarks.keys()]

/** Display a slug as words without changing its routing key. */
export function appName(app: string) {
  if (/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(app)) return "App " + app.slice(0, 8)
  return identity?.apps[app]?.name ?? app.replace(/[-_]+/g, " ").replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
}

export function AppMark({ app, large = false }: { app: string; large?: boolean }) {
  const registered = use(AppIdentities).get(app)
  const [failed, setFailed] = useState("")
  const slug = registered?.slug ?? app
  const brand = identity?.apps[slug]
  const src = registered?.origin && registered.icon && /^\/[a-zA-Z0-9_-]+\.(?:png|svg|webp)$/.test(registered.icon)
    ? new URL(registered.icon, registered.origin).href :
    brand?.icon ?? brand?.logo

  const tile = large ? "size-10 rounded-[11px]" : "size-4 rounded-sm"
  if (src && failed !== src) {
    return (
      <img
        src={brandImageAt(src, large ? 180 : 32)}
        referrerPolicy="no-referrer"
        onError={() => setFailed(src)}
        alt=""
        className={tile + " object-contain" + (slug === "tide" ? " bg-white" : "")}
      />
    )
  }

  const [Icon, background, color] = appMarks.get(slug) ?? [LayoutGridIcon, "bg-accent-solid/15", "text-icon"]
  return (
    <span
      aria-hidden="true"
      className={"grid shrink-0 place-items-center " + tile + " " + color +
        (large || slug === "tide" ? " " + background : "")}
    >
      <Icon size={large ? 22 : 15} />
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
