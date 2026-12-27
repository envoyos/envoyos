/**
 * Pick a service by its logo.
 * @stability unstable
 * @since 0.0.1
 */
import { DialogBody, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"

import { providerLabel } from "../../../lib/providers.ts"
import { services } from "../model/services.ts"
import { AccountMark } from "./AccountMark.tsx"

/**
 * The first step of connecting an account.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ServiceGrid({ pick }: { pick: (provider: string) => void }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>Connect an account</DialogTitle>
      </DialogHeader>
      <DialogBody className="pb-5">
        <ul className="grid grid-cols-3 gap-2">
          {services.map((id) => (
            <li key={id}>
              <button
                type="button"
                className="focus-ring grid h-24 w-full cursor-pointer content-center justify-items-center gap-2.5 rounded-xl border border-hairline bg-panel px-2 text-[13px] font-medium text-fg transition-colors duration-150 hover:bg-hover active:bg-selected"
                onClick={() => pick(id)}
              >
                <AccountMark provider={id} large />
                {id === "openapi" ? "Other API" : providerLabel("account", id)}
              </button>
            </li>
          ))}
        </ul>
      </DialogBody>
    </>
  )
}
