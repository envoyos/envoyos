/**
 * One app grant: edit or remove it, check a call through it, and its recent requests.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { NotFound } from "../../../components/NotFound.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { bindingsAtom } from "../atoms/bindings.ts"
import { BindingDialog } from "../components/BindingDialog.tsx"
import { OperationPreview } from "../components/OperationPreview.tsx"
import { RecentRequests } from "../components/RecentRequests.tsx"
import { RevokeBinding } from "../components/RevokeBinding.tsx"
import type { Binding } from "../model/binding.ts"
import { bindingActions } from "../model/bindingActions.ts"

function Details({ binding }: { binding: Binding }) {
  const { href } = useScreen()
  const [open, setOpen] = useState<"edit" | "revoke">()

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Button size="sm" variant="secondary" onClick={() => setOpen("edit")}>
          {binding.active ? "Edit access" : "Restore access"}
        </Button>
        {bindingActions.revoke.available(binding) && (
          <Button size="sm" variant="ghost" onClick={() => setOpen("revoke")}>{bindingActions.revoke.label}</Button>
        )}
        {open === "edit" && <BindingDialog current={binding} close={() => setOpen(undefined)} />}
        {open === "revoke" && <RevokeBinding binding={binding} close={() => setOpen(undefined)} />}
      </div>
      {binding.active && <OperationPreview key={binding.revision} binding={binding} />}
      <a className="mb-3 inline-block text-accent-700 hover:underline" href={href("accounts", binding.connection)}>
        View connected account
      </a>
      <RecentRequests match={(request) => request.binding === binding.id} />
    </>
  )
}

/**
 * The grant the route names. The list route renders its pending and failure states.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BindingScreen() {
  const { bindingId } = useParams({ from: "/_app/bindings/$bindingId" })
  const { href, view, name } = useScreen()
  const result = useAtomValue(bindingsAtom)
  const binding = Option.getOrElse(AsyncResult.value(result), () => []).find(({ id }) => id === bindingId)

  if (!binding) {
    return AsyncResult.isSuccess(result) && (
      <NotFound
        title="We couldn’t find this app access grant"
        description="It may have been removed."
        back={{ href: href(view.page), label: "Back to " + name.toLowerCase() }}
      />
    )
  }

  return <Details key={binding.id} binding={binding} />
}
