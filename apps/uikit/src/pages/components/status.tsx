import { Status, statusKinds, StatusMark } from "@envoyos/ui/status"
import { Preview, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"
export const meta: PageMeta = {
  title: "Status",
  group: "Feedback",
  lead: "Pair a colored symbol with a label in lists, cards and filters."
}
export default function StatusPage() {
  return (
    <>
      <Section title="Labels and pills">
        <Preview code={"<Status kind=\"progress\">In progress</Status>\n<Status kind=\"failed\" pill>Failed</Status>"}>
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
            {statusKinds.map((kind) => {
              const label = kind === "progress" ? "In progress" : kind[0]!.toUpperCase() + kind.slice(1)
              return (
                <div key={kind} className="flex items-start flex-col gap-2 rounded-lg bg-panel p-3">
                  <Status kind={kind}>{label}</Status>
                  <Status kind={kind} pill>{label}</Status>
                </div>
              )
            })}
          </div>
        </Preview>
      </Section>
      <Section title="Inline marks">
        <Preview code={"<StatusMark kind=\"planned\" />"}>
          {statusKinds.map((kind) => (
            <span key={kind} title={kind}>
              <StatusMark kind={kind} />
            </span>
          ))}
        </Preview>
      </Section>
    </>
  )
}
