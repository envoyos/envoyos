/**
 * The controls that open the model dialog.
 * @stability unstable
 * @since 0.0.1
 */
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { Button } from "@envoyos/ui/button"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { PlusIcon } from "@envoyos/ui/icons"
import { useState } from "react"

import { RowMenu } from "../../../components/RowMenu.tsx"
import { modelTitle } from "../model/defaultModels.ts"
import { ModelDialog } from "./ModelDialog.tsx"

/**
 * The "Add model" button, or the row menu that edits `profile`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ModelSetup({ profile }: { profile?: typeof Profile.Type | undefined }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      {profile
        ? (
          <RowMenu label={modelTitle(profile.name)}>
            <DropdownMenuItem onSelect={() => setOpen(true)}>Edit model</DropdownMenuItem>
          </RowMenu>
        )
        : (
          <Button size="sm" onClick={() => setOpen(true)}>
            <PlusIcon size={14} />Add model
          </Button>
        )}
      {open && <ModelDialog current={profile} close={() => setOpen(false)} />}
    </>
  )
}
