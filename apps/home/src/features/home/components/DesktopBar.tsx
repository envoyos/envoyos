/**
 * Workspace menu and the desktop clock, which reads the device's zone.
 * @stability unstable
 * @since 0.0.1
 */
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { origins } from "@envoyos/react/Branding"
import { useNow } from "@envoyos/react/Browser"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { IconButton } from "@envoyos/ui/icon-button"
import {
  FolderPlusIcon,
  InfoIcon,
  LayoutGridIcon,
  LinkIcon,
  MonitorIcon,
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
  toggleIcons: () => void
  toggleWidgets: () => void
  icons: boolean
  widgets: boolean
  /** Set while the summary cannot be read. The desktop keeps what it last showed. */
  unreachable?: { readonly retry: () => void; readonly retrying: boolean } | undefined
}

function Clock() {
  const now = useNow(15000)
  const format = useFormat()

  return (
    <time dateTime={now.toISOString()} className="flex gap-2 whitespace-nowrap text-[13px] font-medium tabular-nums">
      <span className="hidden sm:inline">{format.date(now, { weekday: true })}</span>
      {format.time(now)}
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
    toggleIcons,
    toggleWidgets,
    icons,
    widgets,
    unreachable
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
            {!local && <MenubarItem value="search" shortcut="mod+k">Search…</MenubarItem>}
            <MenubarItem value="settings" icon={<SettingsIcon />}>Personalization…</MenubarItem>
            <MenubarItem value="wallpapers" icon={<MonitorIcon />}>Wallpapers…</MenubarItem>
            <MenubarSeparator />
            {desktopItems}
          </MenubarContent>
        </MenubarMenu>
      </Menubar>
      <div className="flex shrink-0 items-center gap-0.5">
        {unreachable && (
          <p role="status" className="flex items-center gap-2 px-1 text-xs">
            <span className="max-sm:sr-only">Can’t reach your server.</span>
            <span aria-hidden="true" className="sm:hidden">Offline</span>
            <Button size="sm" variant="secondary" disabled={unreachable.retrying} onClick={unreachable.retry}>
              Retry
            </Button>
          </p>
        )}
        {local && (
          <a
            className="rounded-md px-2 py-1 text-xs hover:bg-hover"
            href={origins("home").api + "/system/login?destination=home"}
            title="This desktop stays on this browser. Sign in to open your synced desktop."
          >
            Sign in
          </a>
        )}
        <IconButton aria-label="Personalization" className="size-8 text-fg" onClick={() => show("settings")}>
          <SlidersHorizontalIcon size={17} />
        </IconButton>
        <Popover open={calendar} onOpenChange={setCalendar} presentation="popover" modal={false}>
          <PopoverTrigger
            bare
            className="h-8 cursor-pointer rounded-md px-2 hover:bg-hover aria-expanded:bg-pressed active:bg-pressed"
          >
            <span className="sr-only">Calendar,</span>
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
