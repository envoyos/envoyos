import { AppLabel } from "@envoyos/react-host/AppLabel"
import { CircleAlertIcon } from "@envoyos/ui/icons"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { providerName } from "../features/intelligence/model/providerName.ts"
import { StatusValue } from "./Status.tsx"

export function FilterValue({ label, value }: { label: string; value: string }) {
  if (!value) return null
  if (label === "Status") return <StatusValue name={value} />
  if (label === "Application") return <AppLabel app={value} />
  if (label === "Provider") {
    return (
      <>
        <span className="shrink-0 [&>*]:size-3.5">
          <ProviderMark provider={value} />
        </span>
        <span className="capitalize">{providerName(value)}</span>
      </>
    )
  }
  if (label === "Priority") {
    return (
      <>
        <CircleAlertIcon className={/high|urgent/i.test(value) ? "text-danger" : "text-icon"} />
        {value}
      </>
    )
  }
  return <span className="truncate">{value.replaceAll("_", " ")}</span>
}

export function renderFilterValue(label: string, value: string) {
  return <FilterValue label={label} value={value} />
}
