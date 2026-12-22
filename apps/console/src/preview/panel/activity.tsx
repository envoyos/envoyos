/**
 * The panel's Activity section: send normal and urgent notifications, and read or archive one. Every control
 * dispatches an action from `actions/activity.ts`, so the inbox and its unread count refresh through the live stream.
 * @stability unstable
 * @since 0.0.1
 */
import { stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Group, RecordPicker } from "@envoyos/preview/PanelControls"
import { useAtomValue } from "@envoyos/react/Runtime"

import { archiveNotification, notify, readAllNotifications, readNotification } from "../actions/activity.ts"
import { inboxOf } from "../world/activity.ts"
import type { World } from "../world/World.ts"
import { ButtonRow } from "./ButtonRow.tsx"
import { usePicked } from "./usePicked.ts"

/**
 * The Activity section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActivitySection() {
  const world = worldOf<World>(useAtomValue(stateAtom))
  const inbox = inboxOf(world.activity).slice(0, 30)
  const [notification, pick] = usePicked(inbox, (each) => each.id)

  return (
    <Group title="Inbox" hint="A new notification shows at once and raises the unread count in the sidebar.">
      <ButtonRow>
        <Act entry={notify("normal")}>Send a notification</Act>
        <Act entry={notify("urgent")}>Send an urgent one</Act>
        <Act entry={readAllNotifications()}>Read all</Act>
      </ButtonRow>
      <RecordPicker
        label="Notification"
        records={inbox}
        id={(each) => each.id}
        describe={(each) => each.content.title + (each.read === null ? ": unread" : "")}
        value={notification?.id}
        onChange={pick}
      />
      {notification && (
        <ButtonRow>
          <Act entry={readNotification(notification.id)}>Mark read</Act>
          <Act entry={archiveNotification(notification.id)} tone="danger">Archive</Act>
        </ButtonRow>
      )}
    </Group>
  )
}
