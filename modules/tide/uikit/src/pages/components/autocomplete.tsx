import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteEmpty,
  AutocompleteGroup,
  AutocompleteGroupLabel,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteLabel,
  AutocompleteList
} from "@envoyos/tide-ui/autocomplete"

import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { DEPARTMENTS, MEMBER_OPTIONS, PROJECT_OPTIONS } from "../../docs/select-demo.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Autocomplete",
  group: "Forms",
  order: 17,
  lead: "Free text with suggestions.",
  uses: ["@ui-sdk/react/autocomplete", "motion"]
}

// The field matches an email too, while a pick fills in only the name.
const MEMBERS = MEMBER_OPTIONS.map((member) => ({ ...member, keywords: [member.email] }))

const MANY_DEPARTMENTS = [...DEPARTMENTS, "Cross-functional launch team for the next major release"]

const PROPS = [
  { name: "value / defaultValue", type: "string", description: "The text in the input." },
  {
    name: "onValueChange",
    type: "(value, details) => void",
    description: "Runs as text is typed or a suggestion is picked."
  },
  {
    name: "filter",
    type: "\"contains\" | \"startsWith\" | fn | false",
    default: "\"contains\"",
    description: "How the text narrows suggestions."
  },
  {
    name: "search",
    type: "boolean",
    default: "true",
    description: "On AutocompleteInput: the leading glass."
  },
  {
    name: "clearable",
    type: "boolean",
    default: "true",
    description: "On AutocompleteInput: a clear button once there's text."
  },
  {
    name: "label / keywords",
    type: "string / string[]",
    description: "On AutocompleteItem: the text a pick puts in the field, and more words to match."
  },
  {
    name: "hint",
    type: "ReactNode",
    description: "On AutocompleteItem: trailing detail, like an email address."
  }
] as const

export default function AutocompletePage() {
  return (
    <>
      <Section title="Basic">
        <Preview
          height="lg"
          code={`<Autocomplete>
  <AutocompleteInput placeholder="Search people" />
  <AutocompleteContent>
    <AutocompleteEmpty>Nothing found</AutocompleteEmpty>
    <AutocompleteList>
      <AutocompleteItem value="shadcn" label="shadcn" keywords={["shadcn@example.com"]} hint="shadcn@example.com">
        shadcn
      </AutocompleteItem>
    </AutocompleteList>
  </AutocompleteContent>
</Autocomplete>`}
        >
          <div className="w-80">
            <Autocomplete>
              <AutocompleteLabel>Assign to</AutocompleteLabel>
              <AutocompleteInput placeholder="Name or email" />
              <AutocompleteContent>
                <AutocompleteEmpty>Nothing found</AutocompleteEmpty>
                <AutocompleteList>
                  {MEMBERS.map((member) => (
                    <AutocompleteItem
                      key={member.value}
                      value={member.label}
                      label={member.label}
                      keywords={member.keywords}
                      icon={member.icon}
                      hint={member.email}
                    >
                      {member.label}
                    </AutocompleteItem>
                  ))}
                </AutocompleteList>
              </AutocompleteContent>
            </Autocomplete>
          </div>
        </Preview>
      </Section>

      <Section title="Groups and icons">
        <Preview
          height="lg"
          code={`<AutocompleteGroup>\n  <AutocompleteGroupLabel>Departments</AutocompleteGroupLabel>\n  …\n</AutocompleteGroup>`}
        >
          <div className="w-80">
            <Autocomplete>
              <AutocompleteInput aria-label="Jump to" placeholder="Jump to a project or department" />
              <AutocompleteContent>
                <AutocompleteEmpty>Nothing found</AutocompleteEmpty>
                <AutocompleteList>
                  <AutocompleteGroup>
                    <AutocompleteGroupLabel>Projects</AutocompleteGroupLabel>
                    {PROJECT_OPTIONS.map((project) => (
                      <AutocompleteItem
                        key={project.value}
                        value={project.label}
                        label={project.label}
                        icon={project.icon}
                        hint={project.count}
                      >
                        {project.label}
                      </AutocompleteItem>
                    ))}
                  </AutocompleteGroup>
                  <AutocompleteGroup>
                    <AutocompleteGroupLabel>Departments</AutocompleteGroupLabel>
                    {DEPARTMENTS.slice(0, 6).map((department) => (
                      <AutocompleteItem key={department} value={department}>
                        {department}
                      </AutocompleteItem>
                    ))}
                  </AutocompleteGroup>
                </AutocompleteList>
              </AutocompleteContent>
            </Autocomplete>
          </div>
        </Preview>
      </Section>

      <Section title="Many suggestions">
        <Preview height="lg">
          <div className="w-80">
            <Autocomplete>
              <AutocompleteLabel>Department</AutocompleteLabel>
              <AutocompleteInput placeholder="Pick or type a department" />
              <AutocompleteContent>
                <AutocompleteEmpty>No departments match. Press Enter to use it anyway.</AutocompleteEmpty>
                <AutocompleteList>
                  {MANY_DEPARTMENTS.map((department) => (
                    <AutocompleteItem key={department} value={department}>
                      {department}
                    </AutocompleteItem>
                  ))}
                </AutocompleteList>
              </AutocompleteContent>
            </Autocomplete>
          </div>
        </Preview>
      </Section>

      <Section title="Guidance">
        <Note>
          Pick autocomplete when any text is valid and suggestions only save typing. When the value must be one of the
          items, use a combobox.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
