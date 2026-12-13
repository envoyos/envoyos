import { Forbidden } from "@envoyos/tide-domain/Errors"
import { Cause } from "effect"
import { accountUrl } from "../../../lib/api/origins.ts"

export function needsVerification(cause: Cause.Cause<unknown>) {
  const error = Cause.squash(cause)
  return error instanceof Forbidden && error.reason === "freshRequired"
}

export function VerifyAccess() {
  return (
    <a href={accountUrl} className="underline" target="_blank" rel="noreferrer">
      Verify your identity in workspace, then try again.
    </a>
  )
}
