/**
 * Drawer example: a project switcher that slides in from the left.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger
} from "@envoyos/ui/drawer"
import { CheckIcon, FolderIcon } from "@envoyos/ui/icons"

const PROJECTS = [
  { name: "Website", description: "Marketing site and docs" },
  { name: "Mobile app", description: "iOS and Android" },
  { name: "Design system", description: "Tokens and components" },
  { name: "Billing", description: "Plans, invoices and usage" },
  { name: "Analytics", description: "Events and dashboards" }
]

/**
 * A project switcher that slides in from the left.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function FromLeft() {
  const [current, setCurrent] = useState("Website")

  return (
    <Drawer side="left" preventEdgeSwipe>
      <DrawerTrigger>
        <FolderIcon aria-hidden="true" />
        {current}
      </DrawerTrigger>
      <DrawerContent showClose>
        <DrawerHeader className="pt-6">
          <DrawerTitle>Projects</DrawerTitle>
          <DrawerDescription>Switch the project you're working in.</DrawerDescription>
        </DrawerHeader>
        <DrawerBody>
          <ul className="flex flex-col gap-1">
            {PROJECTS.map((project) => (
              <li key={project.name}>
                <DrawerClose
                  variant="ghost"
                  size="md"
                  action={() => setCurrent(project.name)}
                  aria-current={project.name === current || undefined}
                  className="h-auto justify-start py-2.5 text-start"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{project.name}</span>
                    <span className="truncate text-sm font-normal text-fg-muted">{project.description}</span>
                  </span>
                  {project.name === current ? <CheckIcon aria-hidden="true" className="text-accent" /> : null}
                </DrawerClose>
              </li>
            ))}
          </ul>
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  )
}
