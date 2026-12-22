/**
 * Drawer example: a paused-sync notice that drops in from the top.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger
} from "@envoyos/ui/drawer"
import { RefreshCwIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

/**
 * A paused-sync notice that drops in from the top.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function FromTop() {
  const [paused, setPaused] = useState(true)

  const resume = () => {
    setPaused(false)
    toast.success("Sync resumed", { description: "12 queued changes are on their way." })
  }

  if (!paused) {
    return (
      <span className="inline-flex items-center gap-2">
        <Badge tone="live" dot="pulse">Syncing</Badge>
        <Button variant="ghost" onClick={() => setPaused(true)}>
          Pause sync
        </Button>
      </span>
    )
  }

  return (
    <Drawer side="top">
      <DrawerTrigger>
        <RefreshCwIcon aria-hidden="true" />
        Sync paused
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader className="pt-8 text-center">
          <DrawerTitle>Sync paused</DrawerTitle>
          <DrawerDescription>12 changes you already made stay in the queue.</DrawerDescription>
        </DrawerHeader>
        <DrawerFooter>
          <DrawerClose variant="primary" action={resume}>Resume sync</DrawerClose>
          <DrawerClose variant="ghost">Not now</DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}
