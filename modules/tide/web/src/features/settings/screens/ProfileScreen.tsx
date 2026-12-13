import { useAtomSet } from "@effect/atom-react/Hooks"
import { SignedIn } from "@envoyos/tide-domain/api/AuthApi"
import { UserId } from "@envoyos/tide-domain/Ids"
import { User } from "@envoyos/tide-domain/users/User"
import { Button } from "@envoyos/tide-ui/button"
import { Input } from "@envoyos/tide-ui/input"
import { SettingsRow, SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"
import * as DateTime from "effect/DateTime"
import * as Exit from "effect/Exit"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import { LogOutIcon } from "lucide-react"
import { type ChangeEvent, useCallback } from "react"
import { currentUserAtom } from "../../../atoms/session.ts"
import { sessionReactivityKey } from "../../../lib/api/client.ts"
import { accountUrl } from "../../../lib/api/origins.ts"
import { appName } from "../../../lib/identity.ts"
import { renameMeAtom } from "../atoms/settings.ts"

import { Loaded } from "../components/Loaded.tsx"
import { ProfilePhoto } from "../components/ProfilePhoto.tsx"
import { typedName } from "../components/RenameDialog.tsx"
import { SaveError } from "../components/SaveError.tsx"
import { useAutosave } from "../hooks/useAutosave.ts"

const SIGN_OUT = <LogOutIcon />

const SAMPLE = new SignedIn({
  user: new User({
    id: UserId.make("user_01jf8zq3m27ab8c4d5e6f7g8h1"),
    name: "Your name",
    createdAt: DateTime.makeUnsafe(0)
  }),
  scopes: [],
  via: "session"
})

/** Who the user is in tide: their name. */
export function ProfileScreen() {
  return <Loaded atom={currentUserAtom} sample={SAMPLE} what="your profile">{renderProfile}</Loaded>
}

function renderProfile(signedIn: SignedIn) {
  return <Profile name={signedIn.user.name} />
}

function Profile({ name }: { readonly name: string }) {
  return (
    <div className="grid gap-5">
      <SettingsSection title={`${appName} profile`}>
        <ProfilePhoto name={name} />
        <NameRow name={name} />
        <SettingsRow icon={SIGN_OUT} title="workspace">
          <Button variant="outline" size="sm" onClick={() => location.assign(accountUrl)}>Manage account</Button>
        </SettingsRow>
      </SettingsSection>
    </div>
  )
}

const validName = Schema.decodeUnknownOption(typedName(50))

function NameRow({ name }: { readonly name: string }) {
  const rename = useAtomSet(renameMeAtom, { mode: "promiseExit" })
  const save = useCallback(async (value: string) => {
    const next = validName(value)
    if (Option.isNone(next)) return "Enter a name."
    const exit = await rename({ payload: { name: next.value }, reactivityKeys: [sessionReactivityKey] })
    return Exit.isSuccess(exit) ? null : "Couldn’t save your name."
  }, [rename])
  const { value, change, flush, ...state } = useAutosave(name, save)
  const edit = useCallback((event: ChangeEvent<HTMLInputElement>) => change(event.currentTarget.value), [change])
  return (
    <div className="grid gap-2 py-3">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="profile-name" className="font-semibold">Name</label>
        <SaveError {...state} />
      </div>
      <Input id="profile-name" value={value} onChange={edit} onBlur={flush} autoComplete="name" maxLength={50} />
    </div>
  )
}
