/**
 * The panel's Setup section: every situation of the setup, for Overview's card and the Services page.
 * @stability unstable
 * @since 0.0.1
 */
import { SetupControls } from "@envoyos/react-host/setup/preview/SetupSection"

import { setup } from "../actions/setup.ts"

/**
 * The Setup section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SetupSection() {
  return <SetupControls actions={setup} />
}
