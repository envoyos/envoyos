/**
 * A form that combines the browser's constraints with your own validation, shows errors on each field and in a summary, and tracks pending submits.
 * @stability unstable
 * @since 0.0.1
 */
import {
  type ChangeEvent,
  type ComponentProps,
  createContext,
  type FormEvent,
  type InputEvent,
  use,
  useCallback,
  useMemo,
  useRef,
  useState
} from "react"
import { flushSync } from "react-dom"

import { Button, type ButtonProps } from "./button.tsx"
import { Field, FieldError, type FieldProps } from "./field.tsx"
import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"
import {
  FormContext,
  type FormFieldErrors,
  type FormIssues,
  type FormValues,
  onlyErrors,
  useForm
} from "./lib/form-state.ts"

export { FormSummary, type FormSummaryProps } from "./form-summary.tsx"
export { type FormFieldErrors, type FormIssues, type FormValues, useForm } from "./lib/form-state.ts"

function readValues(data: FormData): FormValues {
  const values: Record<string, FormDataEntryValue | Array<FormDataEntryValue>> = Object.create(null)
  for (const [name, value] of data) {
    const previous = values[name]
    if (previous === undefined) values[name] = value
    else if (Array.isArray(previous)) previous.push(value)
    else values[name] = [previous, value]
  }

  return values
}

/** The browser's own checks (`required`, `type="email"`, `minLength`…), as messages by name. */
function nativeErrors(form: HTMLFormElement): Record<string, string> {
  const errors: Record<string, string> = Object.create(null)
  for (const element of form.elements) {
    if (
      !(element instanceof HTMLInputElement || element instanceof HTMLSelectElement ||
        element instanceof HTMLTextAreaElement) ||
      element.name === "" || element.disabled || element.validity.valid
    ) {
      continue
    }
    errors[element.name] ??= element.validationMessage
  }

  return errors
}

const FOCUSABLE =
  "input:not([type='hidden']):not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), [tabindex]:not([tabindex='-1'])"

function fieldOf(form: HTMLFormElement, name: string): Element | null {
  return form.querySelector(`[data-form-field="${CSS.escape(name)}"]`)
}

function controlOf(form: HTMLFormElement, name: string): HTMLElement | null {
  // A selector list matches in document order, so the invalid control is looked up on its own first.
  const field = fieldOf(form, name)
  const control = field?.querySelector<HTMLElement>("[aria-invalid='true']") ??
    field?.querySelector<HTMLElement>(FOCUSABLE)
  if (control) return control

  const named = form.elements.namedItem(name)

  return named instanceof HTMLElement ? named : null
}

function labelOf(form: HTMLFormElement, name: string): string | undefined {
  const control = controlOf(form, name)
  const label = fieldOf(form, name)?.querySelector("label") ??
    (control instanceof HTMLInputElement || control instanceof HTMLSelectElement ||
        control instanceof HTMLTextAreaElement ?
      control.labels?.[0] :
      undefined)
  const text = label?.textContent?.trim()

  return text === "" ? undefined : text
}

/**
 * Props for `Form`. Every `form` prop passes through except `onSubmit`, which receives the values.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type FormProps = Omit<ComponentProps<"form">, "onSubmit"> & {
  /**
   * Checks the values before submitting and returns a message per invalid field. It runs after the
   * browser's own checks, and its messages win. Decode with Effect Schema here, or anything else.
   */
  readonly validate?: (values: FormValues) => FormFieldErrors | undefined | Promise<FormFieldErrors | undefined>
  /**
   * Runs with valid values. While its Promise is pending the submit button shows a spinner and
   * further submits are ignored. Return `FormIssues` to show errors. They show even if the owner edits a
   * field meanwhile; only a reset drops them. A throw shows a generic form error, never its message.
   */
  readonly onSubmit?: (values: FormValues, form: HTMLFormElement) => void | FormIssues | Promise<void | FormIssues>
}

/**
 * A form without a form library: native constraints plus your `validate`, errors on each
 * `FormField`, a summary, and focus moved to the first invalid field. Editing a field clears its error.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Form({ validate, onSubmit, onInput, onChange, onReset, className, children, ...props }: FormProps) {
  const uiLabels = useUiLabels()
  const [errors, setErrors] = useState<FormFieldErrors>({})
  const [labels, setLabels] = useState<Readonly<Record<string, string>>>({})
  const [notice, setNotice] = useState("")
  const [formError, setFormError] = useState<string | undefined>(undefined)
  const [pending, setPending] = useState(false)
  const busy = useRef(false)
  const revision = useRef(0)
  const submission = useRef(0)
  const form = useRef<HTMLFormElement>(null)

  const show = useCallback((element: HTMLFormElement, issues: FormIssues) => {
    const fields = onlyErrors(issues.fields ?? {})
    const named: Record<string, string> = Object.create(null)
    for (const name of Object.keys(fields)) {
      const label = labelOf(element, name)
      if (label !== undefined) named[name] = label
      // The field's own error announcer stays quiet after an `invalid` event. Focus reads the first field's error,
      // so a second, polite copy of the last field's message would only repeat it out of context.
      controlOf(element, name)?.dispatchEvent(new Event("invalid", { cancelable: true }))
    }
    // Render the errors first, so the field we focus already says what's wrong.
    flushSync(() => {
      setErrors(fields)
      setLabels(named)
      setFormError(issues.form)
    })
    const first = Object.keys(fields)
      .map((name) => controlOf(element, name))
      .filter((control) => control !== null)
      .toSorted((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))[0]
    first?.focus()
  }, [])

  const submit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      if (busy.current) return
      const element = event.currentTarget
      const submitted = revision.current
      const ticket = ++submission.current
      const values = readValues(new FormData(element))
      const native = nativeErrors(element)
      busy.current = true
      setNotice("")
      let sent = false
      try {
        const checked = validate?.(values)
        if (checked instanceof Promise) setPending(true)
        const custom = checked instanceof Promise ? await checked : checked
        if (form.current !== element) return
        if (submitted !== revision.current) {
          setNotice(uiLabels.submitAgain ?? "Changes made. Submit again.")

          return
        }
        const fields = onlyErrors({ ...native, ...custom })
        if (Object.keys(fields).length > 0) {
          show(element, { fields })

          return
        }
        setErrors({})
        setFormError(undefined)
        setPending(true)
        sent = true
        const result = await onSubmit?.(values, element)
        // The write may already have happened, so an edit must not hide its answer. Only a reset does.
        if (ticket !== submission.current || form.current !== element) return
        if (result && (result.form !== undefined || Object.keys(onlyErrors(result.fields ?? {})).length > 0)) {
          show(element, result)
        }
      } catch {
        const stale = sent ? ticket !== submission.current : submitted !== revision.current
        if (stale || form.current !== element) return
        show(element, { form: "Couldn’t submit this form. Try again." })
      } finally {
        busy.current = false
        setPending(false)
      }
    },
    [onSubmit, show, uiLabels.submitAgain, validate]
  )

  // Editing a field clears its error; the field's next check happens on submit.
  const clearEdited = useCallback(
    (target: EventTarget) => {
      revision.current++
      if (!(target instanceof Element)) return
      const field = target.closest("[data-form-field]")?.getAttribute("data-form-field")
      const edited = field ?? target.getAttribute("name") ?? ""
      if (edited !== "" && Object.hasOwn(errors, edited)) {
        setErrors((current) => ({ ...current, [edited]: undefined }))
      }
    },
    [errors]
  )
  const input = useCallback(
    (event: InputEvent<HTMLFormElement>) => {
      onInput?.(event)
      clearEdited(event.target)
    },
    [clearEdited, onInput]
  )
  const change = useCallback(
    (event: ChangeEvent<HTMLFormElement>) => {
      onChange?.(event)
      clearEdited(event.target)
    },
    [clearEdited, onChange]
  )

  const reset = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      onReset?.(event)
      revision.current++
      submission.current++
      setErrors({})
      setFormError(undefined)
      setNotice("")
    },
    [onReset]
  )

  const focusField = useCallback((name: string) => {
    if (form.current) controlOf(form.current, name)?.focus()
  }, [])

  const state = useMemo(
    () => ({ errors, labels, formError, pending, focusField }),
    [errors, focusField, formError, labels, pending]
  )

  return (
    <FormContext value={state}>
      <form
        {...props}
        ref={form}
        noValidate
        aria-busy={pending || undefined}
        onSubmit={submit}
        onInput={input}
        onChange={change}
        onReset={reset}
        className={cn("flex flex-col gap-5", className)}
      >
        {children}
        <span role="status" className="sr-only">{notice}</span>
      </form>
    </FormContext>
  )
}

const FieldNameContext = createContext<string>("")

/**
 * Props for `FormField`. `name` is required and ties the field to its error.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type FormFieldProps = Omit<FieldProps, "name" | "invalid"> & { readonly name: string }

/**
 * A `Field` wired to the form: its control gets `aria-invalid` and is described by the error, and
 * the field shakes once when an error arrives. Put a `FormFieldError` inside.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FormField({ name, ...props }: FormFieldProps) {
  const { errors } = useForm()

  return (
    <FieldNameContext value={name}>
      <Field
        {...props}
        name={name}
        invalid={Object.hasOwn(errors, name) && errors[name] !== undefined}
        data-form-field={name}
      />
    </FieldNameContext>
  )
}

/**
 * The field's message from the form, under its control.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FormFieldError({ className }: { readonly className?: string }) {
  const name = use(FieldNameContext)
  const { errors } = useForm()

  return (
    <FieldError {...(className === undefined ? {} : { className })}>
      {Object.hasOwn(errors, name) ? errors[name] : undefined}
    </FieldError>
  )
}

/**
 * Props for `FormSubmit`. Every `Button` prop passes through except `type` and `loading`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type FormSubmitProps = Omit<ButtonProps, "type" | "loading">

/**
 * The submit button. It shows the spinner while `onSubmit` is pending, keeping its width.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FormSubmit(props: FormSubmitProps) {
  const { pending } = useForm()

  return <Button {...props} type="submit" loading={pending} />
}
