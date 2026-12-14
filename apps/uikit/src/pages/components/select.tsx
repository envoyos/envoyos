import { Badge } from "@envoyos/ui/badge"
import {
  Select,
  SelectContent,
  SelectEmpty,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectLabel,
  SelectSearch,
  SelectSeparator,
  SelectTrigger
} from "@envoyos/ui/select"

import { Note, Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import { CREATE_OPTIONS, DEPARTMENTS, IMPORT_OPTIONS } from "../../docs/select-demo.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Select",
  group: "Forms",
  order: 15,
  lead: "Pick one or more values from a list.",
  uses: ["@ui-sdk/react/select", "motion"]
}

function SoonBadge() {
  return (
    <Badge size="sm" className="ms-2 align-middle">
      Soon
    </Badge>
  )
}

const DEFAULT_DEPARTMENTS = ["Design", "Engineering"]

const LONG_OPTIONS = [
  "Comments on tasks I created in the last week",
  "Updates from every project I belong to, including archived ones",
  "Everything"
] as const

const PROPS = [
  {
    name: "value / defaultValue",
    type: "T | T[] | null",
    description: "The selected value, or values with multiple."
  },
  {
    name: "onValueChange",
    type: "(value, details) => void",
    description: "Runs when a choice, reset or controller changes the value."
  },
  {
    name: "placeholder",
    type: "string",
    description: "Shown in the trigger while nothing is chosen."
  },
  {
    name: "multiple",
    type: "boolean",
    default: "false",
    description: "Choose several; the list stays open as items toggle."
  },
  {
    name: "presentation",
    type: "\"popover\" | \"sheet\" | \"auto\"",
    default: "\"popover\"",
    description: "A sheet slides up on small touch screens with auto."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "On SelectTrigger: 24, 30 or 44px tall. md grows to 44px on touch screens."
  },
  { name: "icon", type: "ReactNode", description: "On SelectItem: a leading icon or logo." },
  { name: "disabled", type: "boolean", description: "On Select or a SelectItem." }
] as const

function ItemTypeSelect({ size }: { readonly size?: "sm" | "md" | "lg" }) {
  return (
    <Select defaultValue="document">
      <SelectTrigger aria-label="Item type" size={size ?? "md"} className="w-64" />
      <SelectContent>
        {CREATE_OPTIONS.map((format) => (
          <SelectItem
            key={format.value}
            value={format.value}
            label={format.label}
            disabled={format.value === "whiteboard"}
            icon={format.icon}
          >
            {format.label}
            {format.value === "whiteboard" ? <SoonBadge /> : null}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export default function SelectPage() {
  return (
    <>
      <Section title="Basic">
        <Preview
          height="lg"
          code={`<Select defaultValue="document">
  <SelectLabel>Item type</SelectLabel>
  <SelectTrigger />
  <SelectContent>
    <SelectItem value="document" icon={<FileTextIcon />}>Document</SelectItem>
    <SelectItem value="spreadsheet" icon={<TableIcon />}>Spreadsheet</SelectItem>
    <SelectItem value="whiteboard" icon={<SquareKanbanIcon />} disabled>
      Whiteboard <Badge size="sm">Soon</Badge>
    </SelectItem>
  </SelectContent>
</Select>`}
        >
          <div className="w-64">
            <Select defaultValue="document">
              <SelectLabel>Item type</SelectLabel>
              <SelectTrigger />
              <SelectContent>
                {CREATE_OPTIONS.map((format) => (
                  <SelectItem
                    key={format.value}
                    value={format.value}
                    label={format.label}
                    disabled={format.value === "whiteboard"}
                    icon={format.icon}
                  >
                    {format.label}
                    {format.value === "whiteboard" ? <SoonBadge /> : null}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </Preview>
      </Section>

      <Section title="Groups">
        <Preview
          height="lg"
          code={`<SelectGroup>\n  <SelectGroupLabel>Import</SelectGroupLabel>\n  <SelectItem value="upload">Upload a file</SelectItem>\n</SelectGroup>`}
        >
          <Select placeholder="Choose an item type">
            <SelectTrigger aria-label="Item type" className="w-64" />
            <SelectContent>
              <SelectGroup>
                <SelectGroupLabel>Create</SelectGroupLabel>
                {CREATE_OPTIONS.map((format) => (
                  <SelectItem
                    key={format.value}
                    value={format.value}
                    label={format.label}
                    icon={format.icon}
                  >
                    {format.label}
                  </SelectItem>
                ))}
              </SelectGroup>
              <SelectSeparator />
              <SelectGroup>
                <SelectGroupLabel>Import</SelectGroupLabel>
                {IMPORT_OPTIONS.map((format) => (
                  <SelectItem
                    key={format.value}
                    value={format.value}
                    label={format.label}
                    icon={format.icon}
                  >
                    {format.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Preview>
      </Section>

      <Section title="Search and multiple">
        <Preview
          height="lg"
          code={`<Select multiple defaultValue={["Design"]}>\n  <SelectTrigger />\n  <SelectContent>\n    <SelectSearch placeholder="Find a department" />\n    …\n  </SelectContent>\n</Select>`}
        >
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
        </Preview>
      </Section>

      <Section title="States">
        <Preview height="lg">
          <Specimen label="placeholder">
            <Select placeholder="Choose an item type">
              <SelectTrigger aria-label="Item type" className="w-56" />
              <SelectContent>
                {CREATE_OPTIONS.map((format) => (
                  <SelectItem key={format.value} value={format.value} label={format.label} icon={format.icon}>
                    {format.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Specimen>
          <Specimen label="invalid">
            <Select placeholder="Choose an item type">
              <SelectTrigger aria-label="Item type" aria-invalid className="w-56" />
              <SelectContent>
                {CREATE_OPTIONS.map((format) => (
                  <SelectItem key={format.value} value={format.value} label={format.label} icon={format.icon}>
                    {format.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Specimen>
          <Specimen label="disabled">
            <Select disabled defaultValue="document">
              <SelectTrigger aria-label="Item type" className="w-56" />
              <SelectContent>
                <SelectItem value="document" label="Document">
                  Document
                </SelectItem>
              </SelectContent>
            </Select>
          </Specimen>
        </Preview>
      </Section>

      <Section title="Long options">
        <Preview height="lg">
          <Select defaultValue={LONG_OPTIONS[1]}>
            <SelectTrigger aria-label="Show activity" className="w-64" />
            <SelectContent>
              {LONG_OPTIONS.map((option) => (
                <SelectItem key={option} value={option} label={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Preview>
      </Section>

      <Section title="Sizes">
        <Preview height="lg">
          <Specimen label="sm, 24">
            <ItemTypeSelect size="sm" />
          </Specimen>
          <Specimen label="md, 30">
            <ItemTypeSelect size="md" />
          </Specimen>
          <Specimen label="lg, 44">
            <ItemTypeSelect size="lg" />
          </Specimen>
        </Preview>
      </Section>

      <Section title="Guidance">
        <Note tone="do">
          Explain a disabled option where people meet it, like Whiteboard here, in its own words: “Soon”.
        </Note>
        <Note tone="dont">
          Don't use a select for two options. A segmented control shows both at once.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
