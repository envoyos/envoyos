/**
 * The Credentials page: saved credentials by provider, usage and rotation history.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { credentialsAtom } from "../../features/access/atoms/access.ts"
import { AccessSkeleton } from "../../features/access/components/AccessSkeleton.tsx"
import { CredentialsScreen } from "../../features/access/screens/CredentialsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Saved credentials, without their values. `?before=` holds the server cursor of the page.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/credentials")({
  staticData: { page: "credentials", detailPage: true },
  loaderDeps: ({ search }) => ({ before: String(Reflect.get(search, "before") ?? "") }),
  loader: ({ context, deps }) => preload(context.registry, credentialsAtom(deps.before)),
  pendingComponent: AccessSkeleton,
  errorComponent: RouteFailure,
  component: CredentialsScreen
})
