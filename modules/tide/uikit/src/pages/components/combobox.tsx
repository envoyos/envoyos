import {
  Combobox,
  ComboboxChips,
  ComboboxClear,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxField,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValueChips
} from "@envoyos/tide-ui/combobox"

import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import {
  CREATE_OPTIONS,
  DEPARTMENTS,
  IMPORT_OPTIONS,
  MEMBER_OPTIONS,
  PROJECT_OPTIONS
} from "../../docs/select-demo.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Combobox",
  group: "Forms",
  order: 16,
  lead: "Type to narrow a list, then pick.",
  uses: ["@ui-sdk/react/combobox", "motion"]
}

const REVIEWERS = ["leerob", "shadcn"]

const MANY_DEPARTMENTS = [
  ...DEPARTMENTS,
  "Cross-functional launch team for the next major release",
  "Customer success"
]

const projectLabel = (value: string) => PROJECT_OPTIONS.find((project) => project.value === value)?.label ?? value

const memberLabel = (value: string) => MEMBER_OPTIONS.find((member) => member.value === value)?.label ?? value

const PROPS = [
  {
    name: "value / defaultValue",
    type: "T | T[] | null",
    description: "The chosen value, or values with multiple."
  },
  {
    name: "multiple",
    type: "boolean",
    default: "false",
    description: "Each choice toggles a chip; the list stays open."
  },
  {
    name: "itemToLabel",
    type: "(value) => string",
    description: "Labels for values whose items aren't rendered yet."
  },
  {
    name: "filter",
    type: "\"contains\" | \"startsWith\" | fn | false",
    default: "\"contains\"",
    description: "How typing narrows the list."
  },
  { name: "maxSelected", type: "number", description: "Disables unselected items once reached." },
  {
    name: "autoHighlight",
    type: "boolean",
    description: "Highlight the first match as you type, so Enter picks it."
  },
  {
    name: "allowCustomValue",
    type: "boolean",
    default: "false",
    description: "Keep typed text that matches no item."
  }
] as const

export default function ComboboxPage() {
  return (
    <>
      <Section title="Basic">
        <Preview
          height="lg"
          code={`<Combobox>
  <ComboboxLabel>Project</ComboboxLabel>
  <ComboboxField>
    <ComboboxInput placeholder="Search projects" />
    <ComboboxClear />
    <ComboboxTrigger />
  </ComboboxField>
  <ComboboxContent>
    <ComboboxEmpty>No projects match</ComboboxEmpty>
    <ComboboxList>
      <ComboboxItem value="prj_1">Website</ComboboxItem>
    </ComboboxList>
  </ComboboxContent>
</Combobox>`}
        >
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
                  {PROJECT_OPTIONS.map((project) => (
                    <ComboboxItem
                      key={project.value}
                      value={project.value}
                      label={project.label}
                      icon={project.icon}
                    >
                      {project.label}
                    </ComboboxItem>
                  ))}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          </div>
        </Preview>
      </Section>

      <Section title="Multiple">
        <Preview
          height="lg"
          code={`<Combobox multiple defaultValue={["leerob", "shadcn"]} itemToLabel={label}>
  <ComboboxField>
    <ComboboxChips>
      <ComboboxValueChips />
      <ComboboxInput placeholder="Add a reviewer" />
    </ComboboxChips>
    <ComboboxTrigger />
  </ComboboxField>
  …
</Combobox>`}
        >
          <div className="w-96">
            <Combobox multiple defaultValue={REVIEWERS} itemToLabel={memberLabel}>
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
                  {MEMBER_OPTIONS.map((member) => (
                    <ComboboxItem
                      key={member.value}
                      value={member.value}
                      label={member.label}
                      icon={member.icon}
                    >
                      {member.label}
                    </ComboboxItem>
                  ))}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          </div>
        </Preview>
      </Section>

      <Section title="Many options">
        <Preview
          height="lg"
          code={`<ComboboxEmpty>No departments match</ComboboxEmpty>`}
        >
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
                  {MANY_DEPARTMENTS.map((department) => (
                    <ComboboxItem key={department} value={department} label={department}>
                      {department}
                    </ComboboxItem>
                  ))}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          </div>
        </Preview>
      </Section>

      <Section title="Disabled">
        <Preview>
          <div className="w-72">
            <Combobox disabled defaultValue="prj_1" itemToLabel={projectLabel}>
              <ComboboxLabel>Project</ComboboxLabel>
              <ComboboxField>
                <ComboboxInput placeholder="Search projects" />
                <ComboboxTrigger />
              </ComboboxField>
              <ComboboxContent>
                <ComboboxList>
                  {PROJECT_OPTIONS.map((project) => (
                    <ComboboxItem key={project.value} value={project.value} label={project.label}>
                      {project.label}
                    </ComboboxItem>
                  ))}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          </div>
        </Preview>
      </Section>

      <Section title="Groups">
        <Preview
          height="lg"
          code={`<ComboboxGroup>\n  <ComboboxGroupLabel>Create</ComboboxGroupLabel>\n  …\n</ComboboxGroup>`}
        >
          <div className="w-72">
            <Combobox>
              <ComboboxField>
                <ComboboxInput aria-label="Item type" placeholder="Item type" />
                <ComboboxTrigger />
              </ComboboxField>
              <ComboboxContent>
                <ComboboxEmpty>No item types match</ComboboxEmpty>
                <ComboboxList>
                  <ComboboxGroup>
                    <ComboboxGroupLabel>Create</ComboboxGroupLabel>
                    {CREATE_OPTIONS.map((format) => (
                      <ComboboxItem
                        key={format.value}
                        value={format.value}
                        label={format.label}
                        icon={format.icon}
                      >
                        {format.label}
                      </ComboboxItem>
                    ))}
                  </ComboboxGroup>
                  <ComboboxGroup>
                    <ComboboxGroupLabel>Import</ComboboxGroupLabel>
                    {IMPORT_OPTIONS.map((format) => (
                      <ComboboxItem
                        key={format.value}
                        value={format.value}
                        label={format.label}
                        icon={format.icon}
                      >
                        {format.label}
                      </ComboboxItem>
                    ))}
                  </ComboboxGroup>
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          </div>
        </Preview>
      </Section>

      <Section title="Guidance">
        <Note tone="do">
          Use a combobox once a list passes about seven items, or when people know what they're looking for.
        </Note>
        <Note tone="dont">
          Don't use it for free text with suggestions. That's an autocomplete: the value is what was typed.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
