import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { installation } from "@envoyos/react/Branding"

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
