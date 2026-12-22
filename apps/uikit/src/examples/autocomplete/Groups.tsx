/**
 * Autocomplete example: suggestions grouped into projects and departments.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteEmpty,
  AutocompleteGroup,
  AutocompleteGroupLabel,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList
} from "@envoyos/ui/autocomplete"
import { FolderIcon } from "@envoyos/ui/icons"

const PROJECTS = [
  { name: "Website", members: 6 },
  { name: "Mobile app", members: 4 },
  { name: "Design system", members: 8 },
  { name: "Billing", members: 3 }
] as const

const DEPARTMENTS = ["Design", "Engineering", "Marketing", "Product", "Support", "Sales"] as const

/**
 * Suggestions grouped into projects and departments.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Groups() {
  return (
    <div className="w-80">
      <Autocomplete>
        <AutocompleteInput aria-label="Jump to" placeholder="Jump to a project or department" />
        <AutocompleteContent>
          <AutocompleteEmpty>Nothing found</AutocompleteEmpty>
          <AutocompleteList>
            <AutocompleteGroup>
              <AutocompleteGroupLabel>Projects</AutocompleteGroupLabel>
              {PROJECTS.map((project) => (
                <AutocompleteItem
                  key={project.name}
                  value={project.name}
                  label={project.name}
                  icon={<FolderIcon aria-hidden="true" className="size-5 text-fg-muted" />}
                  hint={`${project.members} members`}
                >
                  {project.name}
                </AutocompleteItem>
              ))}
            </AutocompleteGroup>
            <AutocompleteGroup>
              <AutocompleteGroupLabel>Departments</AutocompleteGroupLabel>
              {DEPARTMENTS.map((department) => (
                <AutocompleteItem key={department} value={department}>
                  {department}
                </AutocompleteItem>
              ))}
            </AutocompleteGroup>
          </AutocompleteList>
        </AutocompleteContent>
      </Autocomplete>
    </div>
  )
}
