/**
 * Renders one native widget. Each family loads on first use, so the desktop ships only the renderers of the widgets the
 * owner placed. Media stays on the landing because the sign-in page shares its file input.
 * @stability unstable
 * @since 0.0.1
 */
import { lazy, Suspense } from "react"

import { Media } from "./Media.tsx"
import type { NativeProps } from "./types.ts"

const Clock = lazy(() => import("./Clock.tsx").then((module) => ({ default: module.Clock })))
const Sky = lazy(() => import("./Sky.tsx").then((module) => ({ default: module.Sky })))
const Focus = lazy(() => import("./Focus.tsx").then((module) => ({ default: module.Focus })))
const Organizer = lazy(() => import("./Organizer.tsx").then((module) => ({ default: module.Organizer })))
const Weather = lazy(() => import("./Weather.tsx").then((module) => ({ default: module.Weather })))
const Feed = lazy(() => import("./Feed.tsx").then((module) => ({ default: module.Feed })))
const Device = lazy(() => import("./Device.tsx").then((module) => ({ default: module.Device })))
const Workspace = lazy(() => import("./Workspace.tsx").then((module) => ({ default: module.Workspace })))

function Renderer(props: NativeProps) {
  switch (props.kind) {
    case "digital":
    case "analog":
    case "day":
    case "quote":
      return <Clock {...props} />
    case "sun":
    case "moon":
      return <Sky {...props} />
    case "focus":
      return <Focus {...props} />
    case "capture":
    case "checklist":
    case "habits":
    case "agenda":
      return <Organizer key={props.instance} {...props} />
    case "music":
    case "photos":
      return <Media {...props} />
    case "weather":
      return <Weather {...props} />
    case "github":
    case "deployments":
      return <Feed {...props} />
    case "device":
    case "network":
    case "storage":
      return <Device {...props} />
    case "inbox":
    case "runs":
    case "approvals":
    case "health":
      return <Workspace {...props} />
    default:
      return null
  }
}

/** @internal */
export function NativeCard(props: NativeProps) {
  return (
    <Suspense fallback={null}>
      <Renderer {...props} />
    </Suspense>
  )
}
