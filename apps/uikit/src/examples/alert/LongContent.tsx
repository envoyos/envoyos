/**
 * Alert example: alerts in a narrow column, with long text, a custom icon and no icon.
 * @stability unstable
 * @since 0.0.1
 */
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { PlugIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

/**
 * Alerts in a narrow column, with long text, a custom icon and no icon.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function LongContent() {
  const retryExport = () =>
    toast.promise(() => new Promise((resolve) => setTimeout(resolve, 1600)), {
      loading: "Exporting 3 projects…",
      success: { title: "Export ready", description: "Design system, 3 projects, 214 files." },
      error: "Export failed again"
    })

  return (
    <div className="flex w-full max-w-[280px] flex-col gap-3">
      <Alert
        tone="danger"
        title="Export failed for 3 projects in the Design system workspace"
        action={
          <Button size="sm" variant="outline" onClick={retryExport}>
            Retry
          </Button>
        }
      >
        The session expired before the export finished. Sign in again, then retry from the exports list. Nothing was
        exported twice.
      </Alert>
      <Alert
        tone="info"
        icon={<PlugIcon aria-hidden="true" />}
        title="A new version is available"
        action={
          <Button
            size="sm"
            variant="outline"
            onClick={() => toast.success("Updated to version 2.4", { description: "Your work was kept." })}
          >
            Reload
          </Button>
        }
      />
      <Alert tone="success" icon={false} title="Without an icon">
        For a dense list where the tint already says it.
      </Alert>
    </div>
  )
}
