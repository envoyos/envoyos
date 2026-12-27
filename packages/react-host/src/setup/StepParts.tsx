/**
 * The parts every setup step is made of. The screen around a step decides where its body and its buttons go, so one
 * step fits Home's setup and a dialog in Console.
 * @stability unstable
 * @since 0.0.1
 */
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { CopyButton } from "@envoyos/ui/copy-button"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { ArrowUpRight, CircleCheckIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { PasswordInput } from "@envoyos/ui/password-input"
import { SettingsList } from "@envoyos/ui/settings-list"
import { createContext, type ReactNode, use } from "react"

/**
 * What the screen around a step supplies. `start` is the button that goes back or closes, `later` puts the step off
 * and shows only while the step still asks for something, and `next` is the one button of a finished step.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface StepPlace {
  readonly frame: (body: ReactNode, footer: ReactNode) => ReactNode
  readonly start?: ReactNode
  readonly later?: ReactNode
  readonly next: ReactNode
}

const context = createContext<StepPlace | undefined>(undefined)

/**
 * Wraps a step in the screen's layout.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const StepPlaceProvider = context.Provider

const failure = createContext<string | undefined>(undefined)

/**
 * Why the last save refused this step's values. The form then says so above its fields.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const StepFailureProvider = failure.Provider

function usePlace() {
  const place = use(context)
  if (!place) throw new Error("A setup step must render inside a StepPlaceProvider")

  return place
}

function Footer({ later, children }: { readonly later?: ReactNode; readonly children: ReactNode }) {
  const { start } = usePlace()

  return (
    <div className="flex w-full items-center gap-2">
      {start}
      <div className="ms-auto flex items-center gap-2">
        {later}
        {children}
      </div>
    </div>
  )
}

/**
 * A step that asks for something. `submit` runs once per press, and the first field it leaves invalid takes the
 * focus.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StepForm({ action, pending, ready = true, submit, children }: {
  readonly action: string
  readonly pending: boolean
  readonly ready?: boolean
  readonly submit: () => Promise<unknown>
  readonly children: ReactNode
}) {
  const { frame, later } = usePlace()
  const reason = use(failure)

  return (
    <form
      noValidate
      className="contents"
      onSubmit={(event) => {
        event.preventDefault()
        // A step inside a dialog renders within the page's own tree, so its submit must not reach a page form.
        event.stopPropagation()
        if (pending || !ready) return

        const form = event.currentTarget
        void submit().then(() =>
          requestAnimationFrame(() => form.querySelector<HTMLElement>("[aria-invalid='true']")?.focus())
        )
      }}
    >
      {frame(
        <div className="grid gap-5">
          {reason && <Alert tone="danger">{reason}</Alert>}
          {children}
        </div>,
        <Footer later={later}>
          <Button type="submit" size="lg" loading={pending} disabled={!ready}>{action}</Button>
        </Footer>
      )}
    </form>
  )
}

/**
 * A step with nothing left to enter. `open` keeps "Maybe later" for one the owner can still come back to.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StepBody({ open = false, children }: { readonly open?: boolean; readonly children: ReactNode }) {
  const { frame, later, next } = usePlace()

  return frame(children, <Footer>{open && later ? later : next}</Footer>)
}

/**
 * The look of a list inside a step, which already sits on a panel.
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
export const stepList = "[&>div]:bg-bg-2 [&>div]:shadow-none dark:[&>div]:bg-field"

/**
 * What a finished step set up, as quiet rows with a way to change it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StepResult({ title, onChange, children }: {
  readonly title: string
  readonly onChange?: (() => void) | undefined
  readonly children: ReactNode
}) {
  return (
    <SettingsList
      className={stepList}
      level={3}
      title={
        <span className="flex items-center gap-1.5">
          <CircleCheckIcon aria-hidden="true" size={16} className="text-valid" />
          {title}
        </span>
      }
      actions={onChange && <Button type="button" variant="ghost" size="sm" onClick={onChange}>Change</Button>}
    >
      {children}
    </SettingsList>
  )
}

/**
 * A button that opens a provider's page in a new tab, so the setup stays where it is.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ProviderLink({ href, children }: {
  readonly href: string
  readonly children: string
}) {
  return (
    <Button
      variant="secondary"
      size="lg"
      className="justify-self-start gap-1 [&_svg]:size-3.5"
      render={<a href={href} target="_blank" rel="noreferrer" />}
    >
      {children}
      <ArrowUpRight aria-hidden="true" />
    </Button>
  )
}

/**
 * The permissions a token needs, one per line, each with a copy button.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Permissions({ items }: { readonly items: ReadonlyArray<string> }) {
  return (
    <div className="grid gap-1.5">
      <p className="text-[13px] leading-5 font-medium text-fg-muted">The token needs</p>
      <ul className="divide-y divide-divider overflow-hidden rounded-lg bg-bg-2 dark:bg-field">
        {items.map((item) => (
          <li key={item} className="flex min-h-9 items-center gap-2 py-1 ps-3 pe-1.5 text-[13px] leading-5 text-fg">
            <span className="min-w-0 flex-1">{item}</span>
            <CopyButton iconOnly value={item} label={"Copy " + item} />
          </li>
        ))}
      </ul>
    </div>
  )
}

interface ValueProps {
  readonly label: string
  readonly value: string
  readonly onChange: (value: string) => void
  readonly error?: string | undefined
  readonly placeholder?: string
  /** A link beside the label, such as the page that creates the key. */
  readonly action?: ReactNode
}

function Labelled({ label, action, error, children }: Omit<ValueProps, "value" | "onChange" | "placeholder"> & {
  readonly children: ReactNode
}) {
  return (
    <Field invalid={!!error}>
      <div className="flex items-center justify-between gap-3">
        <FieldLabel>{label}</FieldLabel>
        {action}
      </div>
      {children}
      {error && <FieldError role="alert">{error}</FieldError>}
    </Field>
  )
}

/**
 * A pasted key or token. The page forgets it as soon as the server accepts it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SecretField({ value, onChange, placeholder, ...field }: ValueProps) {
  return (
    <Labelled {...field}>
      <PasswordInput
        autoComplete="off"
        aria-invalid={!!field.error}
        value={value}
        onValueChange={onChange}
        {...placeholder && { placeholder }}
      />
    </Labelled>
  )
}

/**
 * A plain value, such as an address or a bucket name.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ValueField({ value, onChange, placeholder, ...field }: ValueProps) {
  return (
    <Labelled {...field}>
      <Input
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        {...placeholder && { placeholder }}
      />
    </Labelled>
  )
}
