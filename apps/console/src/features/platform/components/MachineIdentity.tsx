import { usePreference } from "@envoyos/react/Access"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@envoyos/ui/dialog"
import {
  CloudIcon,
  CpuIcon,
  DatabaseIcon,
  HardDriveIcon,
  LaptopIcon,
  MonitorIcon,
  PencilIcon,
  ServerIcon
} from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Option, Schema } from "effect"
import { useState } from "react"
import { type Entry, keyOf, title } from "../../../lib/records.ts"

const icons = {
  Server: ServerIcon,
  Desktop: MonitorIcon,
  Laptop: LaptopIcon,
  Cloud: CloudIcon,
  Compute: CpuIcon,
  Database: DatabaseIcon,
  Storage: HardDriveIcon
}
const settings = Schema.Record(Schema.String, Schema.Struct({ name: Schema.String, icon: Schema.String }))
const decode = Schema.decodeOption(Schema.fromJsonString(settings))

function useIdentities(preview: boolean) {
  const [saved, save] = usePreference(preview ? "console.demo.machines" : "console.machines", "{}", "json")
  const identities = Option.getOrElse(decode(saved), () => ({} as typeof settings.Type))
  return { identities, save }
}

/** @stability unstable */
export function useMachineRows(rows: ReadonlyArray<Entry>, preview: boolean) {
  const { identities } = useIdentities(preview)
  return rows.map((row) => {
    const identity = identities[keyOf(row)]
    return identity ? { ...row, title: identity.name, machineIcon: identity.icon } : row
  })
}

/** @stability unstable */
export function MachineIcon({ row, size = 16 }: { row: Entry; size?: number }) {
  const Icon = Object.entries(icons).find(([key]) => key === row.machineIcon)?.[1] ?? ServerIcon
  return <Icon aria-hidden="true" size={size} />
}

/** @stability unstable */
export function MachineIdentity({ row, preview }: { row: Entry; preview: boolean }) {
  const { identities, save } = useIdentities(preview)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [icon, setIcon] = useState("Server")
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setName(title(row))
          setIcon(String(row.machineIcon ?? "Server"))
        }
        setOpen(next)
      }}
    >
      <DialogTrigger variant="ghost" size="sm" aria-label="Edit machine name and icon">
        <PencilIcon />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit machine</DialogTitle>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            if (!name.trim()) return
            save(JSON.stringify({ ...identities, [keyOf(row)]: { name: name.trim(), icon } }))
            setOpen(false)
          }}
        >
          <DialogBody>
            <label className="grid gap-2">
              Display name<Input
                value={name}
                maxLength={80}
                required
                onChange={(event) => setName(event.currentTarget.value)}
              />
            </label>
            <fieldset className="mt-4">
              <legend className="mb-2">Icon</legend>
              <div className="flex flex-wrap gap-1">
                {Object.entries(icons).map(([label, Icon]) => (
                  <Button
                    key={label}
                    type="button"
                    variant={label === icon ? "secondary" : "ghost"}
                    aria-pressed={icon === label}
                    aria-label={label}
                    title={label}
                    className="size-9 px-0 aria-pressed:text-accent aria-pressed:ring-1 aria-pressed:ring-accent"
                    onClick={() => setIcon(label)}
                  >
                    <Icon />
                  </Button>
                ))}
              </div>
            </fieldset>
          </DialogBody>
          <DialogFooter>
            <DialogClose size="md" variant="ghost">Cancel</DialogClose>
            <Button type="submit" disabled={!name.trim()}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
