import { afterEach, assert, describe, it, vi } from "@effect/vitest"
import { act, type ReactNode } from "react"
import { page, userEvent } from "vitest/browser"

import { FieldLabel } from "../../src/field.tsx"
import { Form, FormField, FormFieldError, type FormProps, FormSubmit, FormSummary } from "../../src/form.tsx"
import { IconButton } from "../../src/icon-button.tsx"
import { Input } from "../../src/input.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

function Contact({ children, ...props }: FormProps & { readonly children?: ReactNode }) {
  return (
    <Form {...props}>
      <FormSummary />
      <FormField name="name">
        <FieldLabel>Name</FieldLabel>
        <Input name="name" required />
        <FormFieldError />
      </FormField>
      <FormField name="email">
        <FieldLabel>Email</FieldLabel>
        <Input name="email" type="email" required />
        <FormFieldError />
      </FormField>
      {children}
      <FormSubmit>Save</FormSubmit>
    </Form>
  )
}

const render = (node: ReactNode) => act(async () => mount(document.createElement("div")).render(node))
const textbox = (name: string) => page.getByRole("textbox", { name }).element() as HTMLInputElement
const save = () => act(async () => (page.getByRole("button", { name: "Save" }).element() as HTMLElement).click())
const errorOf = (control: HTMLElement) =>
  (control.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ")

describe("Form", () => {
  it("shows custom messages over native ones and focuses the first invalid field", async () => {
    await render(<Contact validate={() => ({ email: "Enter your work email." })} />)

    await save()

    const name = textbox("Name")
    const email = textbox("Email")
    assert.strictEqual(document.activeElement, name)
    assert.strictEqual(name.getAttribute("aria-invalid"), "true")
    assert.include(errorOf(email), "Enter your work email.")
  })

  it("clears only the edited field's error", async () => {
    await render(<Contact />)
    await save()

    await userEvent.type(textbox("Name"), "Ada")

    assert.notStrictEqual(textbox("Name").getAttribute("aria-invalid"), "true")
    assert.strictEqual(textbox("Email").getAttribute("aria-invalid"), "true")
  })

  it("names the field beside each message in the summary", async () => {
    await render(<Contact />)

    await save()

    const items = [...document.querySelectorAll("li button")].map((button) => button.textContent)
    assert.strictEqual(items.length, 2)
    assert.match(items[0] ?? "", /^Name: /)
    assert.match(items[1] ?? "", /^Email: /)
  })

  it("announces field errors once, through the focused field", async () => {
    await render(<Contact />)
    // The announcer's regions outlive each test's tree.
    for (const region of document.querySelectorAll("[data-ui-sdk-announcer]")) region.textContent = ""
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })

    try {
      await save()
      // Run the field announcer's whole path: its first tick, its lazy import and the announcer's 100 ms delay.
      vi.advanceTimersByTime(0)
      await vi.dynamicImportSettled()
      vi.advanceTimersByTime(100)
    } finally {
      vi.useRealTimers()
    }

    const summary = document.querySelector("form > div")!
    const echoes = [...document.querySelectorAll("[data-ui-sdk-announcer]")].map((region) => region.textContent)
    assert.isNull(summary.getAttribute("role"))
    assert.deepStrictEqual(echoes.filter((text) => text !== ""), [])
  })

  it("announces a form error as an alert", async () => {
    await render(
      <Contact
        onSubmit={() => ({ form: "Couldn’t reach the server." })}
        validate={() => ({ name: undefined, email: undefined })}
      />
    )
    await userEvent.type(textbox("Name"), "Ada")
    await userEvent.type(textbox("Email"), "ada@example.com")

    await save()

    assert.strictEqual(page.getByRole("alert").element().textContent, "Couldn’t reach the server.")
  })

  it("shows a generic error when onSubmit throws, never its message", async () => {
    await render(<Contact onSubmit={() => Promise.reject(new Error("secret stack"))} />)
    await userEvent.type(textbox("Name"), "Ada")
    await userEvent.type(textbox("Email"), "ada@example.com")

    await save()

    const text = document.querySelector("form")!.textContent ?? ""
    assert.include(text, "Couldn’t submit this form. Try again.")
    assert.notInclude(text, "secret stack")
  })

  it("ignores a second submit while the first is pending", async () => {
    let calls = 0
    let finish = () => {}
    await render(
      <Contact
        onSubmit={() => {
          calls++
          return new Promise<void>((resolve) => (finish = resolve))
        }}
      />
    )
    await userEvent.type(textbox("Name"), "Ada")
    await userEvent.type(textbox("Email"), "ada@example.com")

    await save()
    await save()
    await act(async () => finish())

    assert.strictEqual(calls, 1)
  })

  it("drops a pending answer after a reset", async () => {
    let answer = (_: { readonly form: string }) => {}
    await render(
      <Contact onSubmit={() => new Promise((resolve) => (answer = resolve))}>
        <button type="reset">Reset</button>
      </Contact>
    )
    await userEvent.type(textbox("Name"), "Ada")
    await userEvent.type(textbox("Email"), "ada@example.com")
    await save()

    await act(async () => (page.getByRole("button", { name: "Reset" }).element() as HTMLElement).click())
    await act(async () => answer({ form: "Already taken." }))

    assert.notInclude(document.querySelector("form")!.textContent ?? "", "Already taken.")
  })

  it("says so when an edit during validation cancels the submit", async () => {
    let check = (_: undefined) => {}
    await render(<Contact validate={() => new Promise((resolve) => (check = resolve))} />)
    await userEvent.type(textbox("Name"), "Ada")
    await userEvent.type(textbox("Email"), "ada@example.com")
    await save()

    await userEvent.type(textbox("Name"), "!")
    await act(async () => check(undefined))

    assert.strictEqual(document.querySelector("form [role=status]")?.textContent, "Changes made. Submit again.")
  })

  it("focuses the invalid control before a button earlier in its field", async () => {
    await render(
      <Form validate={() => ({ code: "Enter the code." })}>
        <FormField name="code">
          <FieldLabel>Code</FieldLabel>
          <IconButton aria-label="About codes" type="button">?</IconButton>
          <Input name="code" />
          <FormFieldError />
        </FormField>
        <FormSubmit>Save</FormSubmit>
      </Form>
    )

    await save()

    assert.strictEqual(document.activeElement, textbox("Code"))
  })
})
