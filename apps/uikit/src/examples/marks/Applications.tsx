/**
 * Marks example: application marks with their labels. An app without branding shows the generic mark.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel, AppMark } from "@envoyos/react-host/AppLabel"

const apps = ["journal", "library", "drive", "photos", "custom-app"]

/**
 * Application marks with their labels. An app without branding shows the generic mark.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Applications() {
  return apps.map((app) => (
    <div key={app} className="flex min-w-24 flex-col items-center gap-3 text-xs">
      <AppMark app={app} large />
      <AppLabel app={app} />
    </div>
  ))
}
