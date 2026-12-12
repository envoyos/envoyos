import type { Account, AccountXProfile } from "@envoyos/tide-domain/accounts/Account"
import type { AccountRef } from "@envoyos/tide-ui/tide/account-avatar"

/** An account as `@envoyos/tide-ui` shows it: with its captured X profile (image, name, check) once a capture showed it. */
export const accountRefOf = (account: Account, profile: AccountXProfile | null = null): AccountRef => ({
  id: account.id,
  handle: account.handle,
  colour: account.colour,
  avatarUrl: profile?.avatarUrl ?? null,
  name: profile?.name ?? null,
  verified: profile?.verified ?? false
})
