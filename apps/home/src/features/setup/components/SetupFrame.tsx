/**
 * The setup's window over the wallpaper: a rail with every step, the current step's heading and body, and its buttons.
 * @stability unstable
 * @since 0.0.1
 */
import type { PageStatus } from "@envoyos/react-host/setup/SetupModel"
import { Button } from "@envoyos/ui/button"
import { CheckIcon, MinusIcon } from "@envoyos/ui/icons"
import { type ReactNode, useEffect, useRef } from "react"

/**
 * One step in the rail. `onOpen` is missing for a step the owner cannot open from here.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface RailStep {
  readonly id: string
  readonly name: string
  readonly status: PageStatus
  readonly onOpen?: (() => void) | undefined
}

const said: Record<PageStatus, string> = {
  open: "",
  failed: ", needs attention",
  staged: ", done",
  done: ", done",
  later: ", later"
}

function StepMark({ status, current }: { readonly status: PageStatus; readonly current: boolean }) {
  const settled = status === "done" || status === "staged"
  const look = settled ?
    "bg-valid-solid text-white" :
    status === "failed" ?
    "bg-danger-solid text-white" :
    current ?
    "shadow-[inset_0_0_0_4.5px_var(--color-accent-solid)]" :
    "text-fg-subtle shadow-[inset_0_0_0_1.5px_var(--color-fg-faint)]"

  return (
    <span aria-hidden="true" className={"grid size-4 shrink-0 place-items-center rounded-full " + look}>
      {settled && <CheckIcon size={10} strokeWidth={3} />}
      {status === "failed" && <span className="text-[10px] leading-none font-bold">!</span>}
      {status === "later" && !current && <MinusIcon size={10} strokeWidth={2.5} />}
    </span>
  )
}

function Rail({ steps, current }: { readonly steps: ReadonlyArray<RailStep>; readonly current: string }) {
  return (
    <nav aria-label="Setup steps" className="hidden bg-bg-2 p-3 sm:block dark:bg-black/15">
      <p className="px-2.5 pt-2.5 pb-3 text-xs leading-4 font-medium text-fg-muted">Set up</p>
      <ol className="grid gap-0.5">
        {steps.map((step) => {
          const active = step.id === current
          const content = (
            <>
              <StepMark status={step.status} current={active} />
              <span className="truncate">{step.name}</span>
              <span className="sr-only">{said[step.status]}</span>
            </>
          )
          const look = "flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-start text-[13px] " +
            (active ? "bg-field font-medium text-ink" : "text-fg-muted")

          return (
            <li key={step.id}>
              {step.onOpen && !active
                ? (
                  <Button
                    type="button"
                    variant="unstyled"
                    size="custom"
                    className={look + " cursor-pointer transition-colors duration-150 hover:bg-hover hover:text-fg"}
                    onClick={step.onOpen}
                  >
                    {content}
                  </Button>
                )
                : <span aria-current={active ? "step" : undefined} className={look}>{content}</span>}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

function Segments({ steps, current }: { readonly steps: ReadonlyArray<RailStep>; readonly current: string }) {
  const index = steps.findIndex((step) => step.id === current)

  return (
    <div className="px-5 pt-4 sm:hidden">
      <p className="text-xs leading-4 text-fg-muted">Step {index + 1} of {steps.length}</p>
      <div aria-hidden="true" className="mt-2 flex gap-1">
        {steps.map((step, position) => (
          <span
            key={step.id}
            className={"h-1 flex-1 rounded-full " + (position <= index ? "bg-accent-solid" : "bg-field-2")}
          />
        ))}
      </div>
    </div>
  )
}

/**
 * The window. `footer` stays in view while the body scrolls. A new `current` moves the focus to its heading.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SetupFrame({ steps, current, active = current, title, help, mark, footer, children }: {
  readonly steps: ReadonlyArray<RailStep>
  /** Names what the window shows. */
  readonly current: string
  /** The step of the rail it belongs to, when one step shows two things. */
  readonly active?: string
  readonly title: string
  readonly help?: string | undefined
  readonly mark?: ReactNode
  readonly footer?: ReactNode
  readonly children: ReactNode
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const shown = useRef(current)

  useEffect(() => {
    if (shown.current === current) return

    shown.current = current
    heading.current?.focus()
  }, [current])

  return (
    <main data-setup className="grid min-h-dvh place-items-center p-3 sm:p-6">
      <div className="panel-surface grid min-h-[calc(100dvh-1.5rem)] w-full max-w-[53rem] min-w-0 grid-rows-[auto_1fr] overflow-hidden rounded-[20px] border border-hairline bg-panel text-[13px] text-fg shadow-[0_1px_2px_#0001,0_6px_20px_#0002,0_22px_70px_#080b2540] sm:h-[min(41rem,calc(100dvh-3rem))] sm:min-h-0 sm:grid-cols-[13rem_minmax(0,1fr)] sm:grid-rows-1">
        <Rail steps={steps} current={active} />
        <Segments steps={steps} current={active} />
        <div className="flex min-h-0 min-w-0 flex-col">
          <div
            key={current}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-5 pb-6 transition-[opacity,translate] duration-200 ease-snappy motion-reduce:transition-none sm:px-9 sm:pt-9 starting:translate-y-1 starting:opacity-0"
          >
            <header className="mb-6 grid gap-1.5">
              {mark && (
                <span className="mb-2.5 grid size-10 place-items-center rounded-xl bg-field text-fg shadow-hairline">
                  {mark}
                </span>
              )}
              <h1
                ref={heading}
                tabIndex={-1}
                className="text-[22px] leading-7 font-semibold tracking-[-0.03em] text-balance text-ink outline-none"
              >
                {title}
              </h1>
              {help && <p className="text-[14px] leading-5 text-pretty text-fg-muted">{help}</p>}
            </header>
            {children}
          </div>
          {footer && <footer className="border-t border-hairline px-5 py-3.5 sm:px-9">{footer}</footer>}
        </div>
      </div>
    </main>
  )
}
