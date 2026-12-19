/**
 * Home's editable widget templates and per-instance settings.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxField,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxTrigger
} from "@envoyos/ui/combobox"
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@envoyos/ui/date-picker"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { FieldLabel } from "@envoyos/ui/field"
import { Form, FormField, FormFieldError, type FormValues } from "@envoyos/ui/form"
import { IconButton } from "@envoyos/ui/icon-button"
import { ClockIcon, Link2, NotebookIcon, PlusIcon, TimerIcon, Trash2Icon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Textarea } from "@envoyos/ui/textarea"
import { Schema } from "effect"
import { useState } from "react"

import { safeLink } from "../model/desktop.ts"
import { type PersonalWidget, personalWidget, timeZones } from "../model/widgets.ts"

/** @internal */
export const templates = {
  note: { name: "Sticky note", icon: NotebookIcon, color: "text-amber-600 dark:text-amber-400" },
  clock: { name: "World clock", icon: ClockIcon, color: "text-blue-600 dark:text-blue-400" },
  countdown: { name: "Countdown", icon: TimerIcon, color: "text-violet-600 dark:text-violet-400" },
  links: { name: "Quick links", icon: Link2, color: "text-teal-600 dark:text-teal-400" }
} satisfies Record<PersonalWidget["kind"], { name: string; icon: typeof ClockIcon; color: string }>

/** @internal */
export type Draft = PersonalWidget | Pick<PersonalWidget, "kind">

interface Props {
  draft: Draft
  save: (widget: PersonalWidget) => void
  close: () => void
  remove: (id: string) => void
}

/** @internal */
export function WidgetEditor({ draft, save, close, remove }: Props) {
  const entry = "id" in draft ? draft : undefined
  const { kind } = draft
  const template = templates[kind]
  const [zone, select] = useState(entry?.kind === "clock" ? entry.zone : "")
  const [date, change] = useState(entry?.kind === "countdown" ? entry.date : "")
  const [links, setLinks] = useState(() => entry?.kind === "links" ? [...entry.links] : [{ name: "", href: "" }])
  const [error, fail] = useState("")
  const [deleting, confirm] = useState(false)

  function submit(values: FormValues) {
    const id = entry?.id ?? "personal/" + crypto.randomUUID()
    const name = String(values.title ?? "").trim()

    if (!name) return fail("Enter a title.")
    if (kind === "clock" && !zone) return fail("Choose a time zone.")
    if (kind === "countdown" && !date) return fail("Choose a date.")

    const text = String(values.text ?? "").trim()
    if (kind === "note" && !text) return fail("Write a note.")

    const targets = links.map((item) => ({ name: item.name.trim(), href: safeLink(item.href) }))
    if (kind === "links" && targets.some((item) => !item.name || !item.href)) {
      return fail("Each link needs a name and an HTTP or HTTPS address without credentials.")
    }

    const result = Schema.decodeUnknownOption(personalWidget)({ id, kind, name, date, zone, text, links: targets })
    if (result._tag === "None") return fail("Check your widget details and try again.")

    save(result.value)
    close()
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="max-w-[440px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <template.icon size={17} className={template.color} />
            {deleting ? "Delete widget?" : (entry ? "Edit " : "Add ") + template.name.toLowerCase()}
          </DialogTitle>
        </DialogHeader>
        {deleting && entry ?
          (
            <>
              <DialogBody className="text-[13px] break-words">
                Delete “{entry.name}” and its contents from Home?
              </DialogBody>
              <DialogFooter>
                <Button variant="secondary" onClick={() => confirm(false)}>Cancel</Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    remove(entry.id)
                    close()
                  }}
                >
                  Delete
                </Button>
              </DialogFooter>
            </>
          ) :
          (
            <>
              <DialogBody>
                <Form
                  id="widget-details"
                  className="grid gap-4 text-[13px]"
                  onSubmit={submit}
                >
                  <FormField name="title">
                    <FieldLabel>Title</FieldLabel>
                    <Input
                      name="title"
                      defaultValue={entry?.name ?? ""}
                      placeholder={template.name}
                      maxLength={64}
                      required
                    />
                    <FormFieldError />
                  </FormField>
                  {kind === "note" && (
                    <FormField name="text">
                      <FieldLabel>Note</FieldLabel>
                      <Textarea
                        name="text"
                        defaultValue={entry?.kind === "note" ? entry.text : ""}
                        placeholder="Write a reminder…"
                        maxLength={1000}
                        required
                      />
                      <FormFieldError />
                    </FormField>
                  )}
                  {kind === "clock" && (
                    <Combobox
                      autoHighlight
                      value={zone || null}
                      onValueChange={(value) => select(typeof value === "string" ? value : "")}
                    >
                      <ComboboxLabel>Time zone</ComboboxLabel>
                      <ComboboxField>
                        <ComboboxInput placeholder="Search cities" />
                        <ComboboxTrigger />
                      </ComboboxField>
                      <ComboboxContent>
                        <ComboboxEmpty>No matching time zones</ComboboxEmpty>
                        <ComboboxList>
                          {timeZones.map((item) => (
                            <ComboboxItem key={item} value={item} label={item.replaceAll("_", " ")}>
                              {item.replaceAll("_", " ")}
                            </ComboboxItem>
                          ))}
                        </ComboboxList>
                      </ComboboxContent>
                    </Combobox>
                  )}
                  {kind === "countdown" && (
                    <div>
                      <div className="mb-1.5 font-medium">Event date</div>
                      <DatePicker
                        value={date || null}
                        onValueChange={(value) => change(typeof value === "string" ? value : "")}
                      >
                        <DatePickerInput aria-label="Event date" placeholder="Choose a date" />
                        <DatePickerTrigger />
                        <DatePickerContent />
                      </DatePicker>
                    </div>
                  )}
                  {kind === "links" && (
                    <div className="grid gap-2">
                      {links.map((link, index) => (
                        <div key={index} className="flex items-center gap-1.5">
                          <Input
                            className="min-w-0 flex-[2]"
                            aria-label={"Link name " + (index + 1)}
                            value={link.name}
                            maxLength={64}
                            placeholder="Name"
                            required
                            onChange={(event) => setLinks(links.with(index, { ...link, name: event.target.value }))}
                          />
                          <Input
                            className="min-w-0 flex-[3]"
                            aria-label={"Link address " + (index + 1)}
                            value={link.href}
                            maxLength={2048}
                            placeholder="https://…"
                            type="url"
                            required
                            onChange={(event) => setLinks(links.with(index, { ...link, href: event.target.value }))}
                          />
                          <IconButton
                            aria-label={"Remove link " + (index + 1)}
                            disabled={links.length === 1}
                            onClick={() => setLinks(links.toSpliced(index, 1))}
                          >
                            <Trash2Icon size={14} />
                          </IconButton>
                        </div>
                      ))}
                      {links.length < 6 && (
                        <Button
                          type="button"
                          className="justify-self-start"
                          variant="ghost"
                          onClick={() => setLinks([...links, { name: "", href: "" }])}
                        >
                          <PlusIcon />Add link
                        </Button>
                      )}
                    </div>
                  )}
                  {error && <p role="alert" className="text-xs text-danger-fg">{error}</p>}
                </Form>
              </DialogBody>
              <DialogFooter>
                {entry && (
                  <Button className="sm:mr-auto" variant="danger-soft" onClick={() => confirm(true)}>
                    Delete widget
                  </Button>
                )}
                <Button variant="secondary" onClick={close}>Cancel</Button>
                <Button type="submit" form="widget-details" variant="primary">{entry ? "Save" : "Add widget"}</Button>
              </DialogFooter>
            </>
          )}
      </DialogContent>
    </Dialog>
  )
}
