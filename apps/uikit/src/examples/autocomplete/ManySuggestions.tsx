/**
 * Autocomplete example: a long list of suggestions, including one long name, and free text when nothing matches.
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

const DEPARTMENTS = [
  "Design",
  "Engineering",
  "Marketing",
  "Product",
  "Support",
  "Sales",
  "Finance",
  "Operations",
  "Security",
  "Research",
  "Legal",
  "People",
  "Cross-functional launch team for the next major release"
] as const

/**
 * A long list of suggestions, including one long name, and free text when nothing matches.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ManySuggestions() {
  return (
    <div className="w-80">
      <Autocomplete>
        <AutocompleteLabel>Department</AutocompleteLabel>
        <AutocompleteInput placeholder="Pick or type a department" />
        <AutocompleteContent>
          <AutocompleteEmpty>No departments match. Press Enter to use it anyway.</AutocompleteEmpty>
          <AutocompleteList>
            {DEPARTMENTS.map((department) => (
              <AutocompleteItem key={department} value={department}>
                {department}
              </AutocompleteItem>
            ))}
          </AutocompleteList>
        </AutocompleteContent>
      </Autocomplete>
    </div>
  )
}
