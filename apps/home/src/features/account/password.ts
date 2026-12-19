/**
 * Read credentials only from the submitted form, outside React state.
 * @stability unstable
 * @since 0.0.1
 */
import { identity } from "./identity.ts"

/** @internal */
export function submitPassword(
  form: HTMLFormElement,
  mode: "bootstrap" | "login" | "change" | "recover" | "restore",
  secret: string,
  expect?: "owner"
) {
  const fields = new FormData(form)
  const displayName = form.querySelector<HTMLInputElement>("#owner-name")?.value.trim()
  const avatar = form.querySelector<HTMLInputElement>("#owner-photo")?.value

  return identity((client) =>
    client.identityCeremony.password({
      payload: {
        mode: mode === "bootstrap" ? "setup" : mode,
        username: String(fields.get("username") ?? ""),
        password: String(fields.get("password") ?? ""),
        ...(secret ? { secret } : {}),
        ...(expect ? { expect } : {}),
        ...(mode === "bootstrap" ?
          {
            workspaceName: form.querySelector<HTMLInputElement>("#workspace-name")!.value.trim(),
            ...(displayName ? { displayName } : {}),
            ...(avatar ? { avatar } : {})
          } :
          {})
      }
    })
  )
}
