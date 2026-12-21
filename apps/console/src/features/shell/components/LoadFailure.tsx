import { Button } from "@envoyos/ui/button"
import { Illustration } from "@envoyos/ui/illustration"

// Kept apart from the opening frame, which the entry loads before the illustrations.
export function LoadFailure({ name, offline, retry }: { name: string; offline: boolean; retry: () => void }) {
  return (
    <div role="alert" className="grid min-h-[50dvh] content-center justify-items-center gap-3 p-6 text-center">
      <Illustration name={offline ? "Offline" : "Failed"} />
      <h2 className="text-sm font-medium">{offline ? "You’re offline" : "Couldn’t load " + name}</h2>
      <p className="max-w-xs text-pretty text-[13px] text-fg-muted">
        {offline
          ? "Reconnect to the internet, then try again."
          : "Try again in a moment. If this continues, check your workspace connection."}
      </p>
      <Button variant="secondary" size="sm" onClick={retry}>Try again</Button>
    </div>
  )
}
