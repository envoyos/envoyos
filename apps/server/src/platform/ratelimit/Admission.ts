// Bounds are process-wide. Never trust a caller-supplied IP for quota identity.
export function admission() {
  const limits = { read: 600, write: 120, docs: 60 }
  let counts = { read: 0, write: 0, docs: 0 }
  let reset = 0

  return (method: string, path: string, now: number) => {
    if (now >= reset) {
      counts = { read: 0, write: 0, docs: 0 }
      reset = now + 60000
    }

    const key = path === "/docs" ? "docs" : method === "POST" ? "write" : "read"
    return ++counts[key] <= limits[key] ? 0 : Math.ceil((reset - now) / 1000)
  }
}
