/**
 * What the catalog shows in place of a page that is missing or failed to render.
 * @stability unstable
 * @since 0.0.1
 */
import { type ErrorComponentProps, Link, useRouter } from "@tanstack/react-router"

import { Button, buttonVariants } from "@envoyos/ui/button"
import { Empty } from "@envoyos/ui/empty"

const HOME = <Link to="/" className={buttonVariants({ variant: "secondary" })}>Back to the overview</Link>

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
    <main className="grid flex-1 place-items-center px-4 py-16">
      <Empty
        level={2}
        title="This page couldn’t load"
        description={error instanceof Error && error.message
          ? error.message
          : "Something went wrong while rendering it."}
        actions={
          <>
            <Button onClick={retry}>Try again</Button>
            {HOME}
          </>
        }
      />
    </main>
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
    <main className="grid flex-1 place-items-center px-4 py-16">
      <Empty
        level={2}
        title="No page here"
        description="The catalog has no page at this address. It may have moved."
        actions={HOME}
      />
    </main>
  )
}
