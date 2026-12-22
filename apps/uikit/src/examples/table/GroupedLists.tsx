/**
 * Table example: grouped lists for settings that change in place and for a short team roster.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { BellIcon, GlobeIcon, LanguagesIcon, ShieldCheckIcon } from "@envoyos/ui/icons"
import { Status } from "@envoyos/ui/status"
import { GroupedList, GroupedListRow } from "@envoyos/ui/table"

const LANGUAGES = ["English", "Deutsch", "Français", "日本語"] as const

const ZONES = ["UTC+1", "UTC", "UTC−5", "UTC+5:30"] as const

const PRESENCE = { online: "Online", away: "Away", offline: "Offline" } as const

const TEAM = [
  { name: "Ana Silva", username: "ana", role: "Owner", status: "online" },
  { name: "Tomás Reyes", username: "tomas", role: "Engineer", status: "online" },
  { name: "Mira Okafor", username: "mira", role: "Designer", status: "away" }
] as const

function nextOf<T>(list: ReadonlyArray<T>, value: T): T {
  return list[(list.indexOf(value) + 1) % list.length] ?? value
}

/**
 * Grouped lists for settings that change in place and for a short team roster.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function GroupedLists() {
  const [notifications, setNotifications] = useState(true)
  const [language, setLanguage] = useState<(typeof LANGUAGES)[number]>("English")
  const [zone, setZone] = useState<(typeof ZONES)[number]>("UTC+1")

  return (
    <div className="flex w-full max-w-[440px] flex-col gap-8">
      <GroupedList title="Preferences">
        <GroupedListRow
          media={<BellIcon aria-hidden="true" className="size-5 text-icon" />}
          title="Notifications"
          value={notifications ? "On" : "Off"}
          onPress={() => setNotifications(!notifications)}
        />
        <GroupedListRow
          media={<LanguagesIcon aria-hidden="true" className="size-5 text-icon" />}
          title="Language"
          value={language}
          onPress={() => setLanguage(nextOf(LANGUAGES, language))}
        />
        <GroupedListRow
          media={<GlobeIcon aria-hidden="true" className="size-5 text-icon" />}
          title="Time zone"
          value={zone}
          onPress={() => setZone(nextOf(ZONES, zone))}
        />
        <GroupedListRow
          media={<ShieldCheckIcon aria-hidden="true" className="size-5 text-icon" />}
          title="Workspace with a very long name that has to truncate"
          value="northwind-internal-tools-staging"
        />
      </GroupedList>
      <GroupedList title="Team">
        {TEAM.map((member) => (
          <GroupedListRow
            key={member.username}
            media={<Avatar name={member.name} size="sm" />}
            title={member.name}
            value={member.role}
            trailing={
              <Status kind={member.status} pill>
                {PRESENCE[member.status]}
              </Status>
            }
          />
        ))}
      </GroupedList>
    </div>
  )
}
