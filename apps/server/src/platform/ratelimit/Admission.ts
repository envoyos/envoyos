/**
 * Process-local request budgets.
 *
 * @stability unstable
 * @since 0.0.1
 */
// Bounds are process-wide. Never trust a caller-supplied IP for quota identity.
/**
 * Creates an admission counter returning the retry delay in seconds or zero.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function admission() {
  const limits = { worker: 1200, security: 30, read: 600, write: 120, docs: 60 }
  let counts = { worker: 0, security: 0, read: 0, write: 0, docs: 0 }
  let reset = 0

  return (method: string, path: string, now: number) => {
    if (now >= reset) {
      counts = { worker: 0, security: 0, read: 0, write: 0, docs: 0 }
      reset = now + 60000
    }

    const key = path.startsWith("/worker/") ? "worker" : method === "POST" &&
        ["/identity/begin", "/identity/finish", "/identity/inspect", "/identity/approve"].includes(path)
      ? "security"
      : path === "/docs"
      ? "docs"
      : method === "POST"
      ? "write"
      : "read"
    return ++counts[key] <= limits[key] ? 0 : Math.ceil((reset - now) / 1000)
  }
}
