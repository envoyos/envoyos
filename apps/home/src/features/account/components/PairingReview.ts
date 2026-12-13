/**
 * Review of the request bound to the pairing code.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Preserve the full resource identifier and granted actions even on narrow screens.
 * @stability unstable
 * @category pairing
 * @since 0.0.1
 */
export function renderPairingReview(
  target: HTMLElement,
  code: string,
  environment: string,
  request: {
    readonly label: string
    readonly kind: string
    readonly app: string
    readonly resource: string | null
    readonly actions: ReadonlyArray<string>
    readonly pairUntil: number
  }
) {
  const fields = {
    Code: code,
    Name: request.label,
    Type: request.kind,
    Environment: environment,
    "Pair before": new Date(request.pairUntil).toLocaleString(),
    Application: request.app,
    Actions: request.actions.join(", "),
    Resource: request.resource ?? "All permitted resources",
    ...(request.kind === "terminal"
      ? { Access: "Read operational logs, jobs, backup status, machines, applications and grants for 30 days." }
      : {})
  }

  target.replaceChildren()

  for (const [label, value] of Object.entries(fields)) {
    const term = document.createElement("dt")
    const description = document.createElement("dd")

    term.textContent = label
    description.textContent = value
    target.append(term, description)
  }
}
