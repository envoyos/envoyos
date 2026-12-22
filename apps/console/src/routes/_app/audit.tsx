/**
 * The Audit page: the identity audit log, newest first.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { auditAtom } from "../../features/access/atoms/access.ts"
import { AccessSkeleton } from "../../features/access/components/AccessSkeleton.tsx"
import { AuditScreen } from "../../features/access/screens/AuditScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Shows one page of the audit log, with the open record beside the list. `?before=` holds the server cursor of the
 * page.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/audit")({
  staticData: { page: "audit", detailPage: true },
  loaderDeps: ({ search }) => ({ before: String(Reflect.get(search, "before") ?? "") }),
  loader: ({ context, deps }) => preload(context.registry, auditAtom(deps.before)),
  pendingComponent: AccessSkeleton,
  errorComponent: RouteFailure,
  component: AuditScreen
})
