import { createFileRoute, redirect } from "@tanstack/react-router"

/**
 * The overview has one URL, `/`. Old links keep their search.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/overview")({
  beforeLoad: () => {
    throw redirect({ to: "/", search: true, replace: true })
  }
})
