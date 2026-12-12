import { Button } from "@envoyos/tide-ui/button"

export function SaveError(
  { problem, retry }: { readonly problem: string | null; readonly retry: () => void }
) {
  if (problem) {
    return (
      <span role="alert" className="flex flex-wrap items-center gap-1 text-[13px] text-danger-fg">
        {problem}
        <Button size="sm" variant="ghost" onClick={retry}>Retry</Button>
      </span>
    )
  }
  return null
}
