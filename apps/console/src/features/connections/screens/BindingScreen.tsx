/**
 * Binding details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useState } from "react"
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { BindingDialog } from "../components/BindingDialog.tsx"
import { OperationPreview } from "../components/OperationPreview.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BindingScreen() {
  const [open, setOpen] = useState(false)
  const screen = useScreen()
  const row = screen.selected

  if (!row) return null

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
          {row.active ? "Edit access" : "Restore access"}
        </Button>
        {open && <BindingDialog current={row} close={() => setOpen(false)} />}
      </div>
      {row.active === true && <OperationPreview key={String(row.revision)} binding={row} />}
      {typeof row.connection === "string" && (
        <a className="mb-3 inline-block text-accent-700 hover:underline" href={screen.href("accounts", row.connection)}>
          View connected account
        </a>
      )}
      <RelatedActivity {...screen} page="executions" match={(request) => request.binding === row.id} />
    </>
  )
}
