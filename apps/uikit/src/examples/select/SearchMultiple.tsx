/**
 * Select example: choose several departments, with a search field and an empty state.
 * @stability unstable
 * @since 0.0.1
 */
import { Select, SelectContent, SelectEmpty, SelectItem, SelectSearch, SelectTrigger } from "@envoyos/ui/select"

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
  "People"
] as const

const DEFAULT_DEPARTMENTS = ["Design", "Engineering"]

/**
 * Choose several departments, with a search field and an empty state.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function SearchMultiple() {
  return (
    <Select multiple defaultValue={DEFAULT_DEPARTMENTS}>
      <SelectTrigger aria-label="Departments" className="w-72" />
      <SelectContent>
        <SelectSearch placeholder="Find a department" />
        <SelectEmpty>No departments match</SelectEmpty>
        {DEPARTMENTS.map((department) => (
          <SelectItem key={department} value={department} label={department}>
            {department}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
