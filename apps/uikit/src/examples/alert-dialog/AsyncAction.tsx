/**
 * Alert dialog example: revoking an API key keeps the dialog open until the request settles.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@envoyos/ui/alert-dialog"
import { Button } from "@envoyos/ui/button"
import { KeyRoundIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const KEYS = [
  { id: "key_1", name: "Production", hint: "sk_live_…4f2a", used: "Used 2 minutes ago" },
  { id: "key_2", name: "Staging", hint: "sk_test_…91bc", used: "Used yesterday" },
  { id: "key_3", name: "CI", hint: "sk_test_…0d7e", used: "Never used" }
]

/**
 * Revoking an API key keeps the dialog open until the request settles.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function AsyncAction() {
  const [keys, setKeys] = useState(KEYS)

  // The returned Promise keeps the dialog open, with the button pending, until it settles.
  const revoke = (id: string, name: string) =>
    new Promise((resolve) => setTimeout(resolve, 1400)).then(() => {
      setKeys((list) => list.filter((key) => key.id !== id))
      toast.success(`${name} key revoked`)
    })

  return (
    <div className="flex w-full max-w-[440px] flex-col gap-3">
      <ul className="overflow-hidden rounded-xl bg-bg shadow-hairline">
        {keys.map((key) => (
          <li
            key={key.id}
            className="flex h-14 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-field text-icon-strong [&_svg]:size-4">
              <KeyRoundIcon aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium">
                {key.name} <span className="font-mono text-[13px] font-normal text-fg-muted">{key.hint}</span>
              </span>
              <span className="truncate text-sm text-fg-muted">{key.used}</span>
            </div>
            <AlertDialog>
              <AlertDialogTrigger variant="ghost" className="text-danger-fg">Revoke</AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader icon={<KeyRoundIcon aria-hidden="true" />}>
                  <AlertDialogTitle>Revoke the {key.name} key?</AlertDialogTitle>
                  <AlertDialogDescription>Apps that use it stop working right away.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction action={() => revoke(key.id, key.name)}>Revoke</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </li>
        ))}
        {keys.length === 0
          ? <li className="flex h-14 items-center justify-center text-fg-muted">No API keys</li>
          : null}
      </ul>
      {keys.length < KEYS.length ?
        (
          <Button variant="ghost" className="self-center" onClick={() => setKeys(KEYS)}>
            Reset
          </Button>
        ) :
        null}
    </div>
  )
}
