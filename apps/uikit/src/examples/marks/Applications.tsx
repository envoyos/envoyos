/**
 * Marks example: every application mark with its label, and the fallback for an unknown app.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel, AppMark, appNames } from "@envoyos/react-host/AppLabel"

/**
 * Every application mark with its label, and the fallback for an unknown app.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Applications() {
  return [...appNames, "custom-app"].map((app) => (
    <div key={app} className="flex min-w-24 flex-col items-center gap-3 text-xs">
      <AppMark app={app} large />
      <AppLabel app={app} />
    </div>
  ))
}
