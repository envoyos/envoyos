import { Launcher, type LauncherHandle } from "@envoyos/react-host/Launcher"
import { Button } from "@envoyos/ui/button"
import { ListIcon, PanelLeftIcon, SlidersHorizontalIcon } from "@envoyos/ui/icons"
import { useRef } from "react"

import { Preview, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Launcher",
  group: "Navigation",
  lead: "Search destinations, use the arrow keys to move and press Enter to open a page."
}

const destinations = [
  { name: "Filters and display", icon: SlidersHorizontalIcon, href: "/components/filters" },
  { name: "Sidebar", icon: PanelLeftIcon, href: "/components/sidebar" },
  { name: "Data table", icon: ListIcon, href: "/components/data-table" }
]

export default function LauncherPage() {
  const dialog = useRef<LauncherHandle>(null)
  return (
    <Section title="Destination picker">
      <Preview code={"<Launcher dialog={dialog} entries={destinations} />"}>
        <Button variant="secondary" onClick={() => dialog.current?.showModal()}>Open launcher</Button>
        <Launcher dialog={dialog} entries={destinations} />
      </Preview>
    </Section>
  )
}
