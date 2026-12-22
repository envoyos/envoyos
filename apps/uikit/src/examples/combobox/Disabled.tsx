/**
 * Combobox example: a disabled combobox that still shows its value.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Combobox,
  ComboboxContent,
  ComboboxField,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxTrigger
} from "@envoyos/ui/combobox"

const PROJECTS = [
  { id: "prj_1", name: "Website" },
  { id: "prj_2", name: "Mobile app" },
  { id: "prj_3", name: "Design system" }
] as const

const nameOf = (id: string) => PROJECTS.find((project) => project.id === id)?.name ?? id

/**
 * A disabled combobox that still shows its value.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Disabled() {
  return (
    <div className="w-72">
      <Combobox disabled defaultValue="prj_1" itemToLabel={nameOf}>
        <ComboboxLabel>Project</ComboboxLabel>
        <ComboboxField>
          <ComboboxInput placeholder="Search projects" />
          <ComboboxTrigger />
        </ComboboxField>
        <ComboboxContent>
          <ComboboxList>
            {PROJECTS.map((project) => (
              <ComboboxItem key={project.id} value={project.id} label={project.name}>
                {project.name}
              </ComboboxItem>
            ))}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  )
}
