import { type ChangeEvent, type ComponentType, useCallback, useDeferredValue, useMemo, useState } from "react"

import { Link, useRouterState } from "@tanstack/react-router"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarSearch,
  SidebarTrigger,
  useSidebar
} from "@envoyos/tide-ui/sidebar"
import { type ThemePreference, ThemeSwitch, useTheme } from "@envoyos/tide-ui/theme"
import {
  BookOpenIcon,
  CircleDotIcon,
  CompassIcon,
  DropletIcon,
  GaugeIcon,
  LayersIcon,
  LayoutGridIcon,
  LayoutPanelLeftIcon,
  ListIcon,
  type LucideProps,
  MessageCircleIcon,
  MonitorIcon,
  MoonIcon,
  MousePointerClickIcon,
  PaletteIcon,
  SparklesIcon,
  SunIcon,
  TableIcon,
  TextCursorInputIcon
} from "lucide-react"

import { type DocPage, groupsOf, SECTIONS } from "../registry.ts"
import { Logo } from "./logo.tsx"

const GROUP_ICONS: Readonly<Record<string, ComponentType<LucideProps>>> = {
  Logo: DropletIcon,
  Basics: PaletteIcon,
  Motion: SparklesIcon,
  Actions: MousePointerClickIcon,
  Forms: TextCursorInputIcon,
  Overlays: LayersIcon,
  Menus: ListIcon,
  Navigation: CompassIcon,
  Display: LayoutGridIcon,
  Feedback: MessageCircleIcon,
  Layout: LayoutPanelLeftIcon,
  Data: TableIcon,
  Reference: BookOpenIcon,
  Meters: GaugeIcon
}

function hrefOf(page: DocPage): string {
  return `/${page.section}/${page.slug}`
}

function PageItem({ page, active }: { readonly page: DocPage; readonly active: boolean }) {
  const params = useMemo(() => ({ section: page.section, slug: page.slug }), [page.section, page.slug])
  const renderLink = useCallback(
    (props: Record<string, unknown>) => <Link {...props} to="/$section/$slug" params={params} />,
    [params]
  )
  return (
    <SidebarMenuSubItem>
      <SidebarMenuSubButton render={renderLink} isActive={active}>
        <span>{page.meta.title}</span>
      </SidebarMenuSubButton>
    </SidebarMenuSubItem>
  )
}

/** A group of one page is that page: a link, with nothing to open. */
function PageLink(
  { group, page, active }: { readonly group: string; readonly page: DocPage; readonly active: boolean }
) {
  const params = useMemo(() => ({ section: page.section, slug: page.slug }), [page.section, page.slug])
  const renderLink = useCallback(
    (props: Record<string, unknown>) => <Link {...props} to="/$section/$slug" params={params} />,
    [params]
  )
  const Icon = GROUP_ICONS[group] ?? CircleDotIcon
  return (
    <SidebarMenuItem>
      <SidebarMenuButton render={renderLink} tooltip={page.meta.title} isActive={active}>
        <Icon aria-hidden="true" />
        <span>{page.meta.title}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

function NavGroup({
  group,
  pages,
  pathname,
  searching
}: {
  readonly group: string
  readonly pages: ReadonlyArray<DocPage>
  readonly pathname: string
  readonly searching: boolean
}) {
  const { collapsed } = useSidebar()
  const containsActive = pages.some((page) => pathname === hrefOf(page))
  const [open, setOpen] = useState(containsActive)
  const [wasActive, setWasActive] = useState(containsActive)
  const expanded = open || searching
  const Icon = GROUP_ICONS[group] ?? CircleDotIcon

  // Navigating into the group opens it; adjusting state during render avoids an extra effect pass.
  if (containsActive !== wasActive) {
    setWasActive(containsActive)
    if (containsActive) setOpen(true)
  }

  return (
    <SidebarMenuItem collapsible open={expanded} onOpenChange={setOpen}>
      {/* With its pages hidden (rail or closed group), the group itself carries the active pill. */}
      <SidebarMenuButton tooltip={group} isActive={containsActive && (collapsed || !expanded)}>
        <Icon aria-hidden="true" />
        <span className="flex-1">{group}</span>
        <span className="text-[12px] text-fg-subtle tabular">{pages.length}</span>
      </SidebarMenuButton>
      <SidebarMenuSub>
        {pages.map((page) => <PageItem key={page.slug} page={page} active={pathname === hrefOf(page)} />)}
      </SidebarMenuSub>
    </SidebarMenuItem>
  )
}

const THEME_ICONS = { light: SunIcon, dark: MoonIcon, system: MonitorIcon } as const
const NEXT_THEME: Readonly<Record<ThemePreference, ThemePreference>> = {
  light: "dark",
  dark: "system",
  system: "light"
}
const THEME_NAMES = { light: "Light", dark: "Dark", system: "System" } as const

/** In the icon rail the segmented switch doesn't fit, so one button steps through the themes. */
function RailThemeButton() {
  const { preference, setPreference } = useTheme()
  const Icon = THEME_ICONS[preference]
  const next = useCallback(() => setPreference(NEXT_THEME[preference]), [preference, setPreference])
  const label = `Theme: ${THEME_NAMES[preference]}`
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          tooltip={label}
          onClick={next}
        >
          <Icon aria-hidden="true" />
          <span>{label}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

export function KitSidebar() {
  const [query, setQuery] = useState("")
  const deferred = useDeferredValue(query.trim().toLowerCase())
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const { collapsed } = useSidebar()
  const onQuery = useCallback((event: ChangeEvent<HTMLInputElement>) => setQuery(event.target.value), [])

  const sections = SECTIONS.map((section) => ({
    ...section,
    groups: groupsOf(section.id)
      .map(({ group, pages }) => ({
        group,
        single: pages.length === 1,
        pages: pages.filter((page) => page.meta.title.toLowerCase().includes(deferred))
      }))
      .filter(({ pages }) => pages.length > 0)
  })).filter((section) => section.groups.length > 0)

  return (
    <Sidebar label="Pages">
      <SidebarHeader className="group/header relative h-16 flex-row items-center gap-1 py-0">
        <Link
          to="/"
          aria-label="tide UI home"
          className="flex h-9 min-w-0 items-center rounded-[10px] ps-[9px] pe-2 transition-opacity duration-150 focus-ring group-data-[collapsible=icon]/sidebar:group-focus-within/header:opacity-0 group-data-[collapsible=icon]/sidebar:group-hover/header:opacity-0"
        >
          <Logo wordmarkClassName="transition-opacity duration-150 group-data-[collapsible=icon]/sidebar:opacity-0" />
        </Link>
        {/* In the rail the trigger takes the mark's place on hover or focus, like Aave Pro. */}
        <SidebarTrigger className="ms-auto group-data-[collapsible=icon]/sidebar:absolute group-data-[collapsible=icon]/sidebar:start-4 group-data-[collapsible=icon]/sidebar:opacity-0 group-data-[collapsible=icon]/sidebar:group-hover/header:opacity-100 group-data-[collapsible=icon]/sidebar:focus-visible:opacity-100" />
      </SidebarHeader>

      <div className="shrink-0 px-3 pb-2">
        <SidebarSearch value={query} onChange={onQuery} placeholder="Search pages" aria-label="Search pages" />
      </div>

      <SidebarContent>
        <nav aria-label="Pages" className="flex flex-col gap-1">
          {sections.map((section) => (
            <SidebarGroup key={section.id}>
              <SidebarGroupLabel>
                <span>{section.label}</span>
              </SidebarGroupLabel>
              <SidebarMenu>
                {section.groups.map(({ group, pages, single }) =>
                  single && pages[0] !== undefined ?
                    (
                      <PageLink
                        key={group}
                        group={group}
                        page={pages[0]}
                        active={pathname === hrefOf(pages[0])}
                      />
                    ) :
                    (
                      <NavGroup
                        key={group}
                        group={group}
                        pages={pages}
                        pathname={pathname}
                        searching={deferred.length > 0}
                      />
                    )
                )}
              </SidebarMenu>
            </SidebarGroup>
          ))}
          {sections.length === 0 ?
            (
              <p className="px-3 py-8 text-center text-sm text-fg-subtle text-balance">
                No pages match “{query.trim()}”
              </p>
            ) :
            null}
        </nav>
      </SidebarContent>

      <SidebarFooter>
        {collapsed ?
          <RailThemeButton /> :
          // Laid out at the expanded width from the first frame, so it is uncovered as the rail widens
          // instead of squeezing its labels and thumb through every width on the way.
          <ThemeSwitch labels className="shrink-0 md:w-[calc(var(--sidebar-width)-1.5rem)]" />}
      </SidebarFooter>
    </Sidebar>
  )
}
