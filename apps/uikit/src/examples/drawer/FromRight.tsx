/**
 * Drawer example: an activity feed that slides in from the right.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger
} from "@envoyos/ui/drawer"
import { ActivityIcon } from "@envoyos/ui/icons"

const ACTIVITY = [
  { id: "a1", name: "Mira Okafor", action: "commented on Fix the pricing table", when: "4m" },
  { id: "a2", name: "Leila Haddad", action: "merged Add dark mode to docs", when: "1h" },
  { id: "a3", name: "Priya Nair", action: "opened Update the changelog", when: "3h" },
  { id: "a4", name: "Malik Johnson", action: "closed Broken link on the home page", when: "Yesterday" },
  { id: "a5", name: "Elena Petrova", action: "deployed to production", when: "2d" }
]

/**
 * An activity feed that slides in from the right.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function FromRight() {
  return (
    <Drawer side="right" preventEdgeSwipe>
      <DrawerTrigger>
        <ActivityIcon aria-hidden="true" />
        Activity
      </DrawerTrigger>
      <DrawerContent showClose>
        <DrawerHeader className="pt-6">
          <DrawerTitle>Activity</DrawerTitle>
          <DrawerDescription>The last 7 days in Website.</DrawerDescription>
        </DrawerHeader>
        <DrawerBody>
          <ul className="flex flex-col gap-4">
            {ACTIVITY.map((entry) => (
              <li key={entry.id} className="flex items-start gap-3 text-[15px]">
                <Avatar name={entry.name} size="sm" />
                <p className="min-w-0 flex-1 text-pretty">
                  <span className="font-medium">{entry.name}</span> {entry.action}
                </p>
                <span className="shrink-0 text-sm text-fg-subtle">{entry.when}</span>
              </li>
            ))}
          </ul>
        </DrawerBody>
        <DrawerFooter>
          <DrawerClose>Close</DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}
