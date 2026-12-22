/**
 * Autocomplete example: suggest teammates by name or email, while any text stays valid.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteEmpty,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteLabel,
  AutocompleteList
} from "@envoyos/ui/autocomplete"
import { Avatar } from "@envoyos/ui/avatar"

const MEMBERS = [
  { name: "Ana Silva", email: "ana@example.com" },
  { name: "Tomás Reyes", email: "tomas@example.com" },
  { name: "Mira Okafor", email: "mira@example.com" },
  { name: "Jonah Pierce", email: "jonah@example.com" },
  { name: "Leila Haddad", email: "leila@example.com" }
] as const

/**
 * Suggest teammates by name or email, while any text stays valid.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Basic() {
  return (
    <div className="w-80">
      <Autocomplete>
        <AutocompleteLabel>Assign to</AutocompleteLabel>
        <AutocompleteInput placeholder="Name or email" />
        <AutocompleteContent>
          <AutocompleteEmpty>Nothing found</AutocompleteEmpty>
          <AutocompleteList>
            {MEMBERS.map((member) => (
              // The text matches an email too, while a pick fills in only the name.
              <AutocompleteItem
                key={member.email}
                value={member.name}
                label={member.name}
                keywords={[member.email]}
                icon={<Avatar name={member.name} size="xs" decorative />}
                hint={member.email}
              >
                {member.name}
              </AutocompleteItem>
            ))}
          </AutocompleteList>
        </AutocompleteContent>
      </Autocomplete>
    </div>
  )
}
