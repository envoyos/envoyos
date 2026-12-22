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
  type ReactNode,
  use,
  useCallback,
  useMemo,
  useRef,
  useState
} from "react"
import { flushSync } from "react-dom"

import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { CircleAlertIcon } from "./icons.tsx"

import { Button, type ButtonProps } from "./button.tsx"
import { Field, FieldError, type FieldProps } from "./field.tsx"
import { cn } from "./lib/cn.ts"
import { ease } from "./lib/motion.ts"

/**
 * The form's values by field name. A name submitted more than once, like a checkbox group, is a list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type FormValues = Readonly<Record<string, FormDataEntryValue | ReadonlyArray<FormDataEntryValue>>>

/**
 * A message per field name; `undefined` means the field is fine.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type FormFieldErrors = Readonly<Record<string, string | undefined>>

/**
 * What a submit handler can return when the server says no.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface FormIssues {
  readonly fields?: FormFieldErrors
  /** A problem with the whole form, like "Couldn't reach the server". */
  readonly form?: string
}

interface FormState {
  readonly errors: FormFieldErrors
  readonly formError: string | undefined
  readonly pending: boolean
  readonly focusField: (name: string) => void
}

const FormContext = createContext<FormState | null>(null)

/**
 * The form's errors and pending state, for parts of your own.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useForm(): FormState {
  const state = use(FormContext)
  if (!state) throw new Error("useForm must be used inside a Form")
  return state
}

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

function onlyErrors(errors: FormFieldErrors): Record<string, string> {
  const kept: Record<string, string> = Object.create(null)
  for (const [name, message] of Object.entries(errors)) {
    if (message !== undefined && message !== "") kept[name] = message
  }
  return kept
}

const FOCUSABLE =
  "[aria-invalid='true'], input:not([type='hidden']):not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), [tabindex]:not([tabindex='-1'])"

function controlOf(form: HTMLFormElement, name: string): HTMLElement | null {
  const field = form.querySelector(`[data-form-field="${CSS.escape(name)}"]`)
  const control = field?.querySelector<HTMLElement>(FOCUSABLE)
  if (control) return control
  const named = form.elements.namedItem(name)
  return named instanceof HTMLElement ? named : null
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
  const [errors, setErrors] = useState<FormFieldErrors>({})
  const [formError, setFormError] = useState<string | undefined>(undefined)
  const [pending, setPending] = useState(false)
  const busy = useRef(false)
  const revision = useRef(0)
  const submission = useRef(0)
  const form = useRef<HTMLFormElement>(null)

  const show = useCallback((element: HTMLFormElement, issues: FormIssues) => {
    const fields = onlyErrors(issues.fields ?? {})
    // Render the errors first, so the field we focus already says what's wrong.
    flushSync(() => {
      setErrors(fields)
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
      let sent = false
      try {
        const checked = validate?.(values)
        if (checked instanceof Promise) setPending(true)
        const custom = checked instanceof Promise ? await checked : checked
        if (submitted !== revision.current || form.current !== element) return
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
    [onSubmit, show, validate]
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
    },
    [onReset]
  )

  const focusField = useCallback((name: string) => {
    if (form.current) controlOf(form.current, name)?.focus()
  }, [])

  const state = useMemo(() => ({ errors, formError, pending, focusField }), [errors, focusField, formError, pending])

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

// The summary opens its own height instead of appearing at full size, so the fields under it glide
// down rather than jump.
const SUMMARY_IN = {
  initial: { opacity: 0, height: 0 },
  animate: { opacity: 1, height: "auto" },
  exit: { opacity: 0, height: 0 },
  transition: { duration: 0.28, ease: ease.snappy }
} as const
const SUMMARY_STILL = { initial: false, transition: { duration: 0 } } as const

/**
 * Props for `FormSummary`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type FormSummaryProps = {
  readonly className?: string
  /** List field errors only when there are at least this many; form errors always show. */
  readonly minErrors?: number
  /** Heading for a list of field errors. */
  readonly title?: (count: number) => ReactNode
}

function defaultTitle(count: number): ReactNode {
  return count === 1 ? "Fix 1 problem to continue" : `Fix ${count} problems to continue`
}

/**
 * Every problem in one place, announced as it appears: the form's own error, then each field's
 * message as a button that takes you to the field.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FormSummary({ className, minErrors = 2, title = defaultTitle }: FormSummaryProps) {
  const { errors, formError, focusField } = useForm()
  const reduced = useReducedMotion()
  const entries = Object.entries(onlyErrors(errors))
  const listed = entries.length >= minErrors ? entries : []
  const visible = formError !== undefined || listed.length > 0
  return (
    <div role="alert" aria-live="assertive" className="empty:hidden">
      <AnimatePresence initial={false}>
        {visible ?
          (
            <motion.div key="summary" {...(reduced ? SUMMARY_STILL : SUMMARY_IN)} className="overflow-hidden">
              <div
                className={cn(
                  "flex gap-3 rounded-lg bg-danger-tint p-4 text-[14px] leading-5 text-danger-fg",
                  className
                )}
              >
                <CircleAlertIcon aria-hidden="true" strokeWidth={2.25} className="mt-px size-4 shrink-0" />
                <div className="flex min-w-0 flex-col gap-1.5">
                  {formError === undefined ? null : <p className="font-semibold text-pretty">{formError}</p>}
                  {listed.length > 0 ?
                    (
                      <>
                        {formError === undefined ?
                          <p className="font-semibold">{title(listed.length)}</p> :
                          null}
                        <ul className="flex flex-col gap-1">
                          {listed.map(([name, message]) => (
                            <SummaryItem key={name} name={name} message={message} focusField={focusField} />
                          ))}
                        </ul>
                      </>
                    ) :
                    null}
                </div>
              </div>
            </motion.div>
          ) :
          null}
      </AnimatePresence>
    </div>
  )
}

function SummaryItem({
  name,
  message,
  focusField
}: {
  readonly name: string
  readonly message: string
  readonly focusField: (name: string) => void
}) {
  const press = useCallback(() => focusField(name), [focusField, name])
  return (
    <li>
      <button
        type="button"
        onClick={press}
        className="rounded-[4px] text-left underline decoration-current/40 underline-offset-[3px] transition-[text-decoration-color] hover:decoration-current focus-ring"
      >
        {message}
      </button>
    </li>
  )
}
