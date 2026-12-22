/**
 * Browser fixtures for interactions that need multiple controls or a pending action.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { DataTable } from "@envoyos/ui/data-table"
import { Dialog, DialogTrigger } from "@envoyos/ui/dialog"
import { FieldLabel } from "@envoyos/ui/field"
import { Form, FormField, FormFieldError, type FormIssues, FormSubmit } from "@envoyos/ui/form"
import { Input } from "@envoyos/ui/input"
import { smoothPath } from "@envoyos/ui/lib/data-chart"
import { Slider } from "@envoyos/ui/slider"
import { ThemeSwitch } from "@envoyos/ui/theme"
import { TimePicker } from "@envoyos/ui/time-picker"
import { useState } from "react"
import { createRoot } from "react-dom/client"

import { COLUMNS, getRowId, INVOICES, rowLabel } from "../docs/invoices-table.tsx"

function Controls() {
  const [submits, setSubmits] = useState(0)
  const [time, setTime] = useState<number | null>(null)
  const [saved, setSaved] = useState("")
  const [release, setRelease] = useState<(() => void) | undefined>()
  const [invoices, setInvoices] = useState(INVOICES)
  const [answer, setAnswer] = useState<((issues: FormIssues) => void) | undefined>()

  return (
    <main>
      <ThemeSwitch labels />
      <form
        onSubmit={(event) => {
          event.preventDefault()
          setSubmits((count) => count + 1)
        }}
      >
        <Button type="submit" loading>Busy</Button>
        <Button type="submit">Ready</Button>
        <output aria-label="Attempts">{submits}</output>
      </form>
      <svg width="100" height="100" aria-label="Samples">
        <path d={smoothPath([0, 1, 100].map((y, x) => ({ x, y })))} />
      </svg>
      <Slider defaultValue={[20, 80]} />
      {[7, 0, 1441].map((step) => (
        <TimePicker key={step} aria-label={"Step " + step} step={step} value={time} onValueChange={setTime} />
      ))}
      <output aria-label="Minutes">{time}</output>
      <Form
        validate={() => new Promise((resolve) => setRelease(() => () => resolve(undefined)))}
        onSubmit={(values) => setSaved(String(values["constructor"]))}
      >
        <input aria-label="Draft" name="constructor" required />
        <FormSubmit>Save</FormSubmit>
      </Form>
      <Button
        disabled={!release}
        onClick={() => {
          release?.()
          setRelease(undefined)
        }}
      >
        Finish validation
      </Button>
      <output aria-label="Saved">{saved}</output>
      <Form onSubmit={() => new Promise<FormIssues>((resolve) => setAnswer(() => resolve))}>
        <FormField name="handle">
          <FieldLabel>Handle</FieldLabel>
          <Input name="handle" />
          <FormFieldError />
        </FormField>
        <FormSubmit>Claim</FormSubmit>
      </Form>
      <Button
        disabled={!answer}
        onClick={() => {
          answer?.({ fields: { handle: "That handle is taken." } })
          setAnswer(undefined)
        }}
      >
        Finish submit
      </Button>
      {["First", "Second"].map((label) => (
        <DataTable key={label} label={label} data={INVOICES} columns={COLUMNS} getRowId={getRowId} pageSize={2} />
      ))}
      <Button variant="secondary">Plain secondary</Button>
      <Dialog>
        <DialogTrigger render={<Button variant="secondary" />}>Rendered secondary</DialogTrigger>
      </Dialog>
      <input aria-label="Notes" />
      <Button onClick={() => setInvoices([...INVOICES])}>Reload rows</Button>
      <DataTable
        label="Bulk"
        data={invoices}
        columns={COLUMNS}
        getRowId={getRowId}
        pageSize={2}
        selectable
        rowLabel={rowLabel}
        bulkActions={(rows) => <output aria-label="Bulk rows">{rows.map((row) => row.id).join(",")}</output>}
      />
    </main>
  )
}

createRoot(document.getElementById("root")!).render(<Controls />)
