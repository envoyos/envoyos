/**
 * The preview entry. It builds the scenario's preview for the life of the tab, then renders the signed-in Console
 * over the served API beside the panel. The page loads this module only behind `?preview`.
 * @stability unstable
 * @since 0.0.1
 */
import { origins } from "@envoyos/react/Branding"
import { Effect } from "effect"
import { createRoot } from "react-dom/client"

import { Console } from "../App.tsx"
import { OpeningWorkspace } from "../features/shell/components/ScreenState.tsx"
import { SignIn } from "../SignIn.tsx"
import { ConsolePanel, start as startPreview } from "./install.ts"
import type { Scenario } from "./scenarios.ts"

const program = Effect.fnUntraced(function*(container: HTMLElement, scenario: Scenario) {
  const root = createRoot(container)
  root.render(<OpeningWorkspace />)

  const { operator, preview } = yield* startPreview(scenario)
  root.render(
    <Console
      create={() => operator}
      scenario={scenario}
      origin={origins("app").api}
      hourCycle="h23"
      denied={<SignIn preview setupLink={false} />}
      controls={<ConsolePanel preview={preview} />}
    />
  )
})

/**
 * Start the preview of `scenario` in `container`. The build bundles this module on its own, so it is an entry point
 * with its own runtime.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const start = (container: HTMLElement, scenario: Scenario) => {
  // oxlint-disable-next-line eslint/no-restricted-properties -- the preview bundle's entry point launches its runtime
  Effect.runFork(
    program(container, scenario).pipe(
      Effect.tapCause((cause) => Effect.logError("Console preview failed to start", cause))
    )
  )
}
