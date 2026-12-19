/**
 * Worker limits and execution history.
 * @stability unstable
 * @since 0.0.1
 */
import { Illustration } from "@envoyos/ui/illustration"

import { useScreen } from "../../../hooks/useScreen.ts"
import { MachineActivity } from "../components/MachineActivity.tsx"

/**
 * Compare the approved ceiling with the worker's reported capacity. A link to a machine that is not paired, or was
 * removed, shows a not-found state instead of an empty page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachineScreen() {
  const { selected, href } = useScreen()

  if (selected) return <MachineActivity worker={selected} />

  return (
    <section className="grid min-h-[min(45dvh,24rem)] content-center justify-items-center gap-3 p-5 text-center text-fg-muted [&_h2]:font-medium [&_h2]:text-fg">
      <Illustration name="Servers" />
      <h2>Machine not found</h2>
      <p className="max-w-sm text-xs leading-relaxed">
        It may have been revoked, or the link is incomplete. Check the list of paired machines.
      </p>
      <a href={href("machines")} className="text-xs text-accent hover:underline">Back to machines</a>
    </section>
  )
}
