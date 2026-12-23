/**
 * What the catalog shows in place of a page that is missing or failed to render.
 * @stability unstable
 * @since 0.0.1
 */
import { buttonVariants } from "@envoyos/ui/button"
import { type ErrorComponentProps, Link, useRouter } from "@tanstack/react-router"
import type { ReactNode } from "react"

const HOME = <Link to="/" className={buttonVariants({ variant: "secondary" })}>Back to the overview</Link>

// Plain markup rather than the kit's Empty: the shell is the catalog's landing chunk, which has a size budget.
function Notice(
  { title, description, children }: {
    readonly title: string
    readonly description: string
    readonly children: ReactNode
  }
) {
  return (
    // A div, not main: the notice renders inside the shell's own main.
    <div className="grid flex-1 place-items-center px-4 py-16">
      <div className="flex flex-col items-center gap-2 text-center">
        <h2 className="text-[15px] leading-5 font-medium text-fg text-balance">{title}</h2>
        <p className="max-w-[340px] text-[13px] leading-[18px] text-fg-muted text-pretty">{description}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>
      </div>
    </div>
  )
}

/**
 * The route error screen: the page threw while loading or rendering. The shell and sidebar stay usable.
 * @stability unstable
 * @category shell
 * @since 0.0.1
 */
export function PageError({ error, reset }: ErrorComponentProps) {
  const router = useRouter()

  const retry = () => {
    reset()
    void router.invalidate()
  }

  return (
    <Notice
      title="This page couldn’t load"
      description={error instanceof Error && error.message
        ? error.message
        : "Something went wrong while rendering it."}
    >
      <button type="button" onClick={retry} className={buttonVariants({})}>Try again</button>
      {HOME}
    </Notice>
  )
}

/**
 * The not-found screen for a path that names no catalog page.
 * @stability unstable
 * @category shell
 * @since 0.0.1
 */
export function PageNotFound() {
  return (
    <Notice title="No page here" description="The catalog has no page at this address. It may have moved.">
      {HOME}
    </Notice>
  )
}
