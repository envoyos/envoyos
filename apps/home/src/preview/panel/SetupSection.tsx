/**
 * The First-run setup section: every situation of the setup, and the sample keys that make a step fail.
 * @stability unstable
 * @since 0.0.1
 */
import { SetupControls } from "@envoyos/react-host/setup/preview/SetupSection"

import { setup } from "../actions/setup.ts"

/**
 * The First-run setup section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SetupSection() {
  return <SetupControls actions={setup} />
}
