/**
 * The form's error summary: the form error and each field's message, announced as they appear.
 * @stability unstable
 * @since 0.0.1
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { type ReactNode, useCallback } from "react"

import { CircleAlertIcon } from "./icons.tsx"
import { cn } from "./lib/cn.ts"
import { onlyErrors, useForm } from "./lib/form-state.ts"
import { ease } from "./lib/motion.ts"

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
