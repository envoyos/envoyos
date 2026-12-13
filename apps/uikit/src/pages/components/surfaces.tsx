import { Button } from "@envoyos/ui/button"
import { Card } from "@envoyos/ui/card"
import { Checkbox } from "@envoyos/ui/checkbox"
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@envoyos/ui/popover"
import { Switch } from "@envoyos/ui/switch"
import { useState } from "react"
import { Preview, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"
export const meta: PageMeta = {
  title: "Control states",
  group: "Forms",
  lead: "Compare the same controls on a page, on a card and inside overlays."
}
function Controls({ name }: { name: string }) {
  const [value, change] = useState("Release notes")
  const [active, setActive] = useState(false)
  return (
    <div className="grid gap-4 text-[13px] w-full min-w-0" role="group" aria-label={name}>
      <label className="grid gap-1.5">
        Title<Input value={value} onValueChange={change} aria-invalid={!value.trim()} />
      </label>
      {!value.trim() && <p className="text-danger-fg text-xs" role="alert">Enter a title.</p>}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <label className="flex items-center gap-2">
          <Checkbox defaultChecked />Notify team
        </label>
        <label className="flex items-center gap-2">
          <Switch size="sm" />Pin
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" aria-pressed={active} onClick={() => setActive(!active)}>Preview</Button>
        <Button disabled={value === "Release notes"} onClick={() => change("Release notes")} variant="ghost">
          Reset
        </Button>
      </div>
      {active && <p className="text-fg-muted wrap-anywhere">{value || "Untitled"}</p>}
    </div>
  )
}
export default function SurfacesPage() {
  return (
    <>
      <Section title="Page and card" lead="Clear the title to check validation. Use Tab to inspect keyboard focus.">
        <Preview height="lg">
          <div className="grid w-full items-center gap-5 sm:grid-cols-2">
            <div className="p-4">
              <Controls name="Page" />
            </div>
            <Card className="p-4">
              <Controls name="Card" />
            </Card>
          </div>
        </Preview>
      </Section>
      <Section title="Overlays">
        <Preview>
          <Popover>
            <PopoverTrigger>Open popover</PopoverTrigger>
            <PopoverContent className="w-80 p-4">
              <PopoverTitle className="mb-4">Edit note</PopoverTitle>
              <Controls name="Popover" />
            </PopoverContent>
          </Popover>
          <Dialog>
            <DialogTrigger>Open dialog</DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Edit note</DialogTitle>
              </DialogHeader>
              <DialogBody>
                <Controls name="Dialog" />
              </DialogBody>
            </DialogContent>
          </Dialog>
        </Preview>
      </Section>
      <Section title="Unavailable and pending">
        <Preview>
          <Button disabled>Disabled</Button>
          <Button loading>Saving</Button>
          <Button variant="secondary" disabled>Unavailable</Button>
          <Checkbox aria-label="Mixed" defaultChecked="indeterminate" />
          <Switch disabled aria-label="Disabled switch" />
        </Preview>
      </Section>
    </>
  )
}
