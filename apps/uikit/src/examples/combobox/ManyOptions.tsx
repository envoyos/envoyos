/**
 * Combobox example: a long list of departments, including one long name.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Combobox,
  ComboboxClear,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxField,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxTrigger
} from "@envoyos/ui/combobox"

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
  "Cross-functional launch team for the next major release",
  "Customer success"
] as const

/**
 * A long list of departments, including one long name.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ManyOptions() {
  return (
    <div className="w-80">
      <Combobox>
        <ComboboxLabel>Department</ComboboxLabel>
        <ComboboxField>
          <ComboboxInput placeholder="Search departments" />
          <ComboboxClear />
          <ComboboxTrigger />
        </ComboboxField>
        <ComboboxContent>
          <ComboboxEmpty>No departments match</ComboboxEmpty>
          <ComboboxList>
            {DEPARTMENTS.map((department) => (
              <ComboboxItem key={department} value={department} label={department}>
                {department}
              </ComboboxItem>
            ))}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  )
}
