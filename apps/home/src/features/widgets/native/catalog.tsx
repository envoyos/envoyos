/**
 * Home’s native widget library, with passive gallery previews.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import {
  CalendarIcon,
  CircleDotIcon,
  ClockIcon,
  CloudIcon,
  ComposeIcon,
  CpuIcon,
  DeployIcon,
  GitCommitVerticalIcon,
  HardDriveIcon,
  HeartIcon,
  ImageIcon,
  InboxIcon,
  ListIcon,
  MoonIcon,
  MusicIcon,
  QuoteIcon,
  ServerIcon,
  ShieldCheckIcon,
  SunMoonIcon,
  TimerIcon,
  WifiIcon,
  ZapIcon
} from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Label } from "@envoyos/ui/label"
import { Switch } from "@envoyos/ui/switch"

import { Almanac, clockOf } from "./Almanac.tsx"
import { Feed, FeedSettings } from "./Feed.tsx"
import { Media } from "./Media.tsx"
import { Device, Workspace } from "./System.tsx"
import { Focus, Organizer } from "./Tasks.tsx"
import type { NativeProps } from "./types.ts"

export { removeNativeMedia } from "./Media.tsx"

/** @internal */
export interface NativeTemplate {
  id: string
  name: string
  description: string
  category: string
  icon: typeof ClockIcon
  size: "1x1" | "2x1" | "2x2" | "4x2" | "4x4"
  defaults: Record<string, string>
}

/** @internal */
export const nativeTemplates: ReadonlyArray<NativeTemplate> = [
  {
    id: "digital",
    name: "Digital clock",
    description: "Local time and date",
    category: "Time",
    icon: ClockIcon,
    size: "2x1",
    defaults: {}
  },
  {
    id: "analog",
    name: "Analog clock",
    description: "Local time on a hand-drawn dial",
    category: "Time",
    icon: ClockIcon,
    size: "1x1",
    defaults: {}
  },
  {
    id: "day",
    name: "Daily progress",
    description: "See how much of today has passed",
    category: "Time",
    icon: CircleDotIcon,
    size: "2x1",
    defaults: {}
  },
  {
    id: "focus",
    name: "Pomodoro",
    description: "Alternate focus sessions and short breaks",
    category: "Productivity",
    icon: TimerIcon,
    size: "2x1",
    defaults: { minutes: "25", rest: "5" }
  },
  {
    id: "checklist",
    name: "Checklist",
    description: "Add tasks and check them off",
    category: "Productivity",
    icon: ListIcon,
    size: "2x2",
    defaults: {}
  },
  {
    id: "habits",
    name: "Habit tracker",
    description: "Build a streak over the past week",
    category: "Productivity",
    icon: HeartIcon,
    size: "2x2",
    defaults: {}
  },
  {
    id: "capture",
    name: "Quick capture",
    description: "Collect short ideas on your desktop",
    category: "Productivity",
    icon: ComposeIcon,
    size: "2x2",
    defaults: {}
  },
  {
    id: "agenda",
    name: "Agenda",
    description: "Plan meetings and events in local time",
    category: "Calendar",
    icon: CalendarIcon,
    size: "2x2",
    defaults: {}
  },
  {
    id: "quote",
    name: "Daily thought",
    description: "A new reflection each morning",
    category: "Personal",
    icon: QuoteIcon,
    size: "2x1",
    defaults: {}
  },
  {
    id: "photos",
    name: "Photo slideshow",
    description: "Rotate photos saved in this browser",
    category: "Media",
    icon: ImageIcon,
    size: "2x2",
    defaults: { interval: "15" }
  },
  {
    id: "music",
    name: "Now playing",
    description: "Play a local audio playlist",
    category: "Media",
    icon: MusicIcon,
    size: "2x1",
    defaults: {}
  },
  {
    id: "sun",
    name: "Sunrise and sunset",
    description: "Approximate times by latitude and longitude",
    category: "Nature",
    icon: SunMoonIcon,
    size: "2x1",
    defaults: {}
  },
  {
    id: "moon",
    name: "Moon phase",
    description: "Estimated lunar phase and illumination",
    category: "Nature",
    icon: MoonIcon,
    size: "2x1",
    defaults: {}
  },
  {
    id: "weather",
    name: "Weather",
    description: "Temperature and wind from Open-Meteo",
    category: "Nature",
    icon: CloudIcon,
    size: "2x1",
    defaults: {}
  },
  {
    id: "device",
    name: "Device",
    description: "Browser CPU threads and available device information",
    category: "System",
    icon: CpuIcon,
    size: "2x1",
    defaults: {}
  },
  {
    id: "storage",
    name: "Browser storage",
    description: "Space used by this site",
    category: "System",
    icon: HardDriveIcon,
    size: "2x1",
    defaults: {}
  },
  {
    id: "network",
    name: "Network",
    description: "Connection state and estimates from this browser",
    category: "System",
    icon: WifiIcon,
    size: "2x1",
    defaults: {}
  },
  {
    id: "inbox",
    name: "Notifications",
    description: "Unread activity on Home",
    category: "Workspace",
    icon: InboxIcon,
    size: "2x1",
    defaults: {}
  },
  {
    id: "approvals",
    name: "Approvals",
    description: "Review pending requests",
    category: "Workspace",
    icon: ShieldCheckIcon,
    size: "2x1",
    defaults: {}
  },
  {
    id: "runs",
    name: "Recent jobs",
    description: "See recent workflow runs",
    category: "Workspace",
    icon: ZapIcon,
    size: "2x1",
    defaults: {}
  },
  {
    id: "health",
    name: "Server health",
    description: "Latest machine heartbeats on Home",
    category: "Workspace",
    icon: ServerIcon,
    size: "2x1",
    defaults: {}
  },
  {
    id: "github",
    name: "GitHub activity",
    description: "Public events for a GitHub user",
    category: "Developer",
    icon: GitCommitVerticalIcon,
    size: "2x2",
    defaults: {}
  },
  {
    id: "deployments",
    name: "Deployments",
    description: "Public deployments for a GitHub repository",
    category: "Developer",
    icon: DeployIcon,
    size: "2x2",
    defaults: {}
  }
]

/** @internal */
export function NativeCard(props: NativeProps) {
  switch (props.kind) {
    case "digital":
    case "analog":
    case "day":
    case "quote":
    case "sun":
    case "moon":
      return <Almanac {...props} />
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
export function NativeSettings(props: NativeProps) {
  const { kind, settings, save } = props
  const format = useFormat()
  const field = (id: string, title: string, min: number, max: number) => (
    <Label className="grid gap-1">
      {title}
      <Input
        type="number"
        min={min}
        max={max}
        step="any"
        value={settings[id] ?? ""}
        onChange={(e) => save({ ...settings, [id]: e.target.value })}
      />
    </Label>
  )

  switch (kind) {
    case "digital":
      return (
        <Label className="flex justify-between">
          24-hour time<Switch
            checked={(clockOf(settings.format) ?? format.settings.hourCycle) === "h23"}
            onCheckedChange={(value) => save({ ...settings, format: value ? "24" : "12" })}
          />
        </Label>
      )
    case "focus":
      return (
        <div className="grid grid-cols-2 gap-3">
          {field("minutes", "Focus minutes", 1, 180)}
          {field("rest", "Break minutes", 1, 60)}
        </div>
      )
    case "photos":
      return field("interval", "Seconds per photo", 3, 3600)
    case "sun":
    case "weather":
    case "github":
    case "deployments":
      return <FeedSettings {...props} />
    default:
      return null
  }
}
