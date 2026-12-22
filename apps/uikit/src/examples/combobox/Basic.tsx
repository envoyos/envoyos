/**
 * Combobox example: type to narrow a list of projects, then pick one.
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
import { FolderIcon } from "@envoyos/ui/icons"

const PROJECTS = [
  { id: "prj_1", name: "Website" },
  { id: "prj_2", name: "Mobile app" },
  { id: "prj_3", name: "Design system" },
  { id: "prj_4", name: "Billing" },
  { id: "prj_5", name: "Analytics" }
] as const

/**
 * Type to narrow a list of projects, then pick one.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Basic() {
  return (
    <div className="w-72">
      <Combobox autoHighlight>
        <ComboboxLabel>Project</ComboboxLabel>
        <ComboboxField>
          <ComboboxInput placeholder="Search projects" />
          <ComboboxClear />
          <ComboboxTrigger />
        </ComboboxField>
        <ComboboxContent>
          <ComboboxEmpty>No projects match</ComboboxEmpty>
          <ComboboxList>
            {PROJECTS.map((project) => (
              <ComboboxItem
                key={project.id}
                value={project.id}
                label={project.name}
                icon={<FolderIcon aria-hidden="true" className="size-5 text-fg-muted" />}
              >
                {project.name}
              </ComboboxItem>
            ))}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  )
}
