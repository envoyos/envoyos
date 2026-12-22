/**
 * Combobox example: pick several reviewers, shown as chips.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import {
  Combobox,
  ComboboxChips,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxField,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValueChips
} from "@envoyos/ui/combobox"

const MEMBERS = [
  { username: "ana", name: "Ana Silva" },
  { username: "tomas", name: "Tomás Reyes" },
  { username: "mira", name: "Mira Okafor" },
  { username: "jonah", name: "Jonah Pierce" },
  { username: "leila", name: "Leila Haddad" },
  { username: "kenji", name: "Kenji Watanabe" }
] as const

// Chips for the starting values render before their items, so they need a label from the value.
const nameOf = (username: string) => MEMBERS.find((member) => member.username === username)?.name ?? username

/**
 * Pick several reviewers, shown as chips.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Multiple() {
  return (
    <div className="w-96">
      <Combobox multiple defaultValue={["tomas", "mira"]} itemToLabel={nameOf}>
        <ComboboxLabel>Reviewers</ComboboxLabel>
        <ComboboxField>
          <ComboboxChips>
            <ComboboxValueChips />
            <ComboboxInput placeholder="Add a reviewer" className="ps-2" />
          </ComboboxChips>
          <ComboboxTrigger />
        </ComboboxField>
        <ComboboxContent>
          <ComboboxEmpty>Nobody matches</ComboboxEmpty>
          <ComboboxList>
            {MEMBERS.map((member) => (
              <ComboboxItem
                key={member.username}
                value={member.username}
                label={member.name}
                icon={<Avatar name={member.name} size="xs" decorative />}
              >
                {member.name}
              </ComboboxItem>
            ))}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  )
}
