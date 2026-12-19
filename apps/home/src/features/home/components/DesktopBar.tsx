/**
 * Desktop commands, open windows and the installation clock.
 * @stability unstable
 * @since 0.0.1
 */
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { installation, origins } from "@envoyos/react/Branding"
import { useNow } from "@envoyos/react/Browser"
import { IconButton } from "@envoyos/ui/icon-button"
import {
  BellIcon,
  CalendarIcon,
  FolderPlusIcon,
  InfoIcon,
  LayoutGridIcon,
  LinkIcon,
  MonitorIcon,
  Search,
  SettingsIcon,
  SlidersHorizontalIcon
} from "@envoyos/ui/icons"
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarTrigger
} from "@envoyos/ui/menubar"

import { Popover, PopoverContent, PopoverTrigger } from "@envoyos/ui/popover"

import { Calendar } from "./Widgets.tsx"

interface DesktopBarProps {
  calendar: boolean
  setCalendar: (open: boolean) => void
  brand: string
  image?: string | null | undefined
  show: (id: string) => void
  search: () => void
  windows: ReadonlyArray<{ id: string; title: string }>
  unread: number
  hide: () => void
  toggleIcons: () => void
  toggleWidgets: () => void
  icons: boolean
  widgets: boolean
}

function Clock() {
  const now = useNow(15000)
  const timeZone = installation?.timeZone
  const locale = installation?.locale

  return (
    <time dateTime={now.toISOString()} className="flex gap-2 whitespace-nowrap text-[13px] font-medium tabular-nums">
      <span className="hidden sm:inline">
        {now.toLocaleDateString(locale, { weekday: "short", month: "short", day: "numeric", timeZone })}
      </span>
      {now.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", timeZone })}
    </time>
  )
}

/** @internal */
export function DesktopBar(
  {
    calendar,
    setCalendar,
    brand,
    image,
    show,
    search,
    windows,
    unread,
    hide,
    toggleIcons,
    toggleWidgets,
    icons,
    widgets
  }: DesktopBarProps
) {
  const local = useHomeScope() === "local"
  const desktopItems = (
    <>
      <MenubarItem value="new:folder" icon={<FolderPlusIcon />}>New folder</MenubarItem>
      <MenubarItem value="new:link" icon={<LinkIcon />}>New shortcut…</MenubarItem>
      <MenubarSeparator />
      <MenubarItem value="gallery" icon={<LayoutGridIcon />}>Add widgets…</MenubarItem>
      <MenubarItem value="arrange">Edit widgets</MenubarItem>
      <MenubarCheckboxItem value="icons" checked={icons} onCheckedChange={toggleIcons}>
        Show desktop icons
      </MenubarCheckboxItem>
      <MenubarCheckboxItem value="widgets" checked={widgets} onCheckedChange={toggleWidgets}>
        Show widgets
      </MenubarCheckboxItem>
    </>
  )
  function command(id: string) {
    if (id === "icons" || id === "widgets") return
    if (id === "search") return search()
    if (id === "hide") return hide()
    show(id)
  }

  return (
    <header className="panel-surface absolute inset-x-0 top-0 z-40 flex h-9 items-center justify-between gap-1 border-b border-hairline bg-panel px-1 text-fg select-none sm:px-2">
      <Menubar
        aria-label="Desktop menu"
        className="min-h-0 min-w-0 flex-nowrap rounded-none border-0! bg-transparent! p-0 shadow-none!"
      >
        <MenubarMenu onAction={command}>
          <MenubarTrigger className="min-w-0 gap-2 font-semibold text-ink pointer-coarse:h-8">
            <IdentityMark size={20} app="home" fallback={image} />
            <span className="max-w-[min(29vw,180px)] sm:max-w-[min(17vw,180px)] truncate">{brand}</span>
          </MenubarTrigger>
          <MenubarContent align="start">
            <MenubarItem value="about" icon={<InfoIcon />}>About this workspace</MenubarItem>
            <MenubarSeparator />
            <MenubarItem value="launcher" icon={<LayoutGridIcon />}>Applications</MenubarItem>
            <MenubarItem value="settings" icon={<SettingsIcon />}>Personalization…</MenubarItem>
            <div className="sm:hidden">
              <MenubarSeparator />
              {desktopItems}
            </div>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu onAction={command}>
          <MenubarTrigger className="max-sm:hidden pointer-coarse:h-8">Desktop</MenubarTrigger>
          <MenubarContent align="start">
            {desktopItems}
            <MenubarSeparator />
            <MenubarItem value="wallpapers" icon={<MonitorIcon />}>Wallpapers…</MenubarItem>
            <MenubarItem value="settings" icon={<SlidersHorizontalIcon />}>Personalization…</MenubarItem>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu onAction={command}>
          <MenubarTrigger className="max-sm:hidden pointer-coarse:h-8">Go</MenubarTrigger>
          <MenubarContent align="start">
            <MenubarItem value="search" icon={<Search />} shortcut="mod+k">Find an app…</MenubarItem>
            <MenubarSeparator />
            <MenubarItem value="launcher" icon={<LayoutGridIcon />}>Applications</MenubarItem>
            <MenubarItem value="activity" icon={<BellIcon />}>Activity</MenubarItem>
            <MenubarItem value="calendar" icon={<CalendarIcon />}>Calendar</MenubarItem>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu onAction={command}>
          <MenubarTrigger className="max-sm:hidden pointer-coarse:h-8">Window</MenubarTrigger>
          <MenubarContent align="start">
            <MenubarItem value="hide" disabled={windows.length === 0} icon={<MonitorIcon />}>Show desktop</MenubarItem>
            {windows.length > 0 && <MenubarSeparator />}
            {windows.map(({ id, title }) => (
              <MenubarItem value={id} key={id}>
                <span className="max-w-60 truncate">{title}</span>
              </MenubarItem>
            ))}
          </MenubarContent>
        </MenubarMenu>
      </Menubar>
      <div className="flex shrink-0 items-center gap-0.5">
        {local && (
          <a
            className="rounded-md px-2 py-1 text-xs hover:bg-hover"
            href={origins("home").api + "/system/login?destination=home"}
            title="This desktop stays on this browser. Sign in to open your synced desktop."
          >
            Sign in
          </a>
        )}
        <IconButton
          aria-label={unread ? "Activity, " + unread + " unread" : "Activity"}
          className="relative size-8 text-fg"
          onClick={() => show("activity")}
        >
          <BellIcon size={17} />
          {unread > 0 && (
            <span className="absolute top-1 right-1.5 size-1.5 rounded-full bg-accent-solid ring-1 ring-panel" />
          )}
        </IconButton>
        <IconButton aria-label="Open app search" className="size-8 text-fg" onClick={search} shortcut="mod+k">
          <Search size={17} />
        </IconButton>
        <IconButton aria-label="Personalization" className="size-8 text-fg" onClick={() => show("settings")}>
          <SlidersHorizontalIcon size={17} />
        </IconButton>
        <Popover open={calendar} onOpenChange={setCalendar} presentation="popover" modal={false}>
          <PopoverTrigger
            bare
            aria-label="Calendar"
            className="h-8 cursor-pointer rounded-md px-2 hover:bg-hover aria-expanded:bg-pressed active:bg-pressed"
          >
            <Clock />
          </PopoverTrigger>
          <PopoverContent
            align="end"
            sideOffset={9}
            aria-label="Calendar"
            className="z-50 w-80 rounded-2xl bg-popover/95 p-0 backdrop-blur-xl"
          >
            <Calendar />
          </PopoverContent>
        </Popover>
      </div>
    </header>
  )
}
