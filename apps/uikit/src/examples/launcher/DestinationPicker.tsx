/**
 * Launcher example: a dialog that searches destinations and opens the one you pick.
 * @stability unstable
 * @since 0.0.1
 */
import { useRef } from "react"

import { Launcher, type LauncherHandle } from "@envoyos/react-host/Launcher"
import { Button } from "@envoyos/ui/button"
import { ListIcon, PanelLeftIcon, SlidersHorizontalIcon } from "@envoyos/ui/icons"

const DESTINATIONS = [
  { name: "Filters and display", icon: SlidersHorizontalIcon, href: "/components/filters" },
  { name: "Sidebar", icon: PanelLeftIcon, href: "/components/sidebar" },
  { name: "Data table", icon: ListIcon, href: "/components/data-table" }
]

/**
 * A dialog that searches destinations and opens the one you pick.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function DestinationPicker() {
  const dialog = useRef<LauncherHandle>(null)

  return (
    <>
      <Button variant="secondary" onClick={() => dialog.current?.showModal()}>Open launcher</Button>
      <Launcher dialog={dialog} entries={DESTINATIONS} />
    </>
  )
}
