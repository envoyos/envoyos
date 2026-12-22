/**
 * Access panel example: a shared document inside an access panel with a brand header.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessPanel } from "@envoyos/react-host/AccessPanel"
import { Button } from "@envoyos/ui/button"

/**
 * A shared document inside an access panel with a brand header.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function SharedDocument() {
  return (
    <AccessPanel embedded title="Design review">
      <section>
        <p className="text-fg-muted">Review the component library and its interaction states.</p>
        <Button render={<a href="/components/surfaces" />}>View controls</Button>
      </section>
    </AccessPanel>
  )
}
