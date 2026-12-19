/**
 * Read credentials only from the submitted form, outside React state.
 * @stability unstable
 * @since 0.0.1
 */
import { post } from "@envoyos/protocol/Consent"

/** @internal */
export function submitPassword(form: HTMLFormElement, mode: string, secret: string, expect?: "owner") {
  const fields = new FormData(form)
  return post("password", {
    mode: mode === "bootstrap" ? "setup" : mode,
    username: fields.get("username"),
    password: fields.get("password"),
    secret: secret || undefined,
    expect,
    ...(mode === "bootstrap" && {
      workspaceName: form.querySelector<HTMLInputElement>("#workspace-name")!.value.trim(),
      displayName: form.querySelector<HTMLInputElement>("#owner-name")!.value.trim() || undefined,
      avatar: form.querySelector<HTMLInputElement>("#owner-photo")!.value || undefined
    })
  })
}
