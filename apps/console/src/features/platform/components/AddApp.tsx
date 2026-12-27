/**
 * The dialog behind "Add app".
 * @stability unstable
 * @since 0.0.1
 */
import type { HostStatus } from "@envoyos/protocol/Agent"
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"

import type { HostRequests } from "../hooks/useHostRequests.ts"
import { AppCatalog } from "./AppCatalog.tsx"

/**
 * The catalog in a dialog. An install keeps running after the owner closes it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AddApp({ host, requests, close }: {
  host: typeof HostStatus.Type
  requests: HostRequests
  close: () => void
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="sm:w-[560px]">
        <DialogHeader className="pb-2">
          <DialogTitle>Add an app</DialogTitle>
        </DialogHeader>
        <DialogBody className="@container">
          <AppCatalog host={host} requests={requests} />
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
