import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { installation } from "@envoyos/react/Branding"
import { Button } from "@envoyos/ui/button"
import { Illustration } from "@envoyos/ui/illustration"

function LoadingScreen() {
  return (
    <div
      role="status"
      className="grid h-full place-content-center justify-items-center gap-5 text-[13px] font-medium text-fg-subtle"
    >
      <span className="opacity-65 grayscale motion-safe:animate-pulse">
        <IdentityMark app="console" size={34} />
      </span>
      Loading your workspace…
    </div>
  )
}

export function OpeningWorkspace(
  { collapsed = installation?.defaults?.sidebar === "closed" }: { collapsed?: boolean }
) {
  return (
    <div className="flex h-dvh bg-sidebar md:p-2">
      <main
        className={"min-w-0 flex-1 bg-bg md:rounded-xl md:border md:border-hairline md:shadow-sm " +
          (collapsed ? "" : "md:ms-[236px]")}
      >
        <LoadingScreen />
      </main>
    </div>
  )
}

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
