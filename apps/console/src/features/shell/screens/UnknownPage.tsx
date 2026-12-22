/**
 * A path no Console page answers, inside the shell.
 * @stability unstable
 * @since 0.0.1
 */
import { NotFound } from "../../../components/NotFound.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * Keep the navigation and offer the overview.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UnknownPage() {
  const { href } = useScreen()

  return <NotFound title="This page doesn’t exist." back={{ href: href("overview"), label: "Go to the overview" }} />
}
