/**
 * The generated `web/src/routes/_app.tsx`: the signed-in layout.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `routes/_app.tsx`, the signed-in layout named after the app.
 * @internal
 */
export const appRoute = (name: string) => `import { createFileRoute, Link, Outlet } from "@tanstack/react-router"

export const Route = createFileRoute("/_app")({ component: AppLayout })

function AppLayout() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4 sm:p-8">
      <h1 className="text-2xl font-semibold break-words">
        <Link to="/">{${JSON.stringify(name)}}</Link>
      </h1>
      <Outlet />
    </main>
  )
}
`
