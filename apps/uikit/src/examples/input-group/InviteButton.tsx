/**
 * Input group example: an email input with its submit button inside, adding people to a team list.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { MailIcon, XIcon } from "@envoyos/ui/icons"
import { InputGroup, InputGroupInput, InputIcon } from "@envoyos/ui/input"
import { Item, ItemGroup } from "@envoyos/ui/item"
import { toast } from "@envoyos/ui/toast"
import { type FormEvent, useState } from "react"

interface Person {
  readonly name: string
  readonly email: string
  readonly role: "Owner" | "Member" | "Invited"
}

const TEAM: ReadonlyArray<Person> = [
  { name: "Ana Silva", email: "ana@example.com", role: "Owner" },
  { name: "Tomás Reyes", email: "tomas@example.com", role: "Member" }
]

/**
 * An email input with its submit button inside, adding people to a team list.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function InviteButton() {
  const [email, setEmail] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [people, setPeople] = useState(TEAM)

  const invite = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const address = email.trim().toLowerCase()
    if (address === "") {
      setError("Enter an email address")

      return
    }

    if (people.some((person) => person.email === address)) {
      setError(`${address} is already on the team`)

      return
    }

    setPeople([...people, { name: address.split("@")[0] ?? address, email: address, role: "Invited" }])
    setEmail("")
    toast.success(`Invite sent to ${address}`)
  }

  return (
    <form onSubmit={invite} noValidate className="flex w-full max-w-[440px] flex-col gap-4">
      <Field invalid={error !== null}>
        <FieldLabel>Invite teammates</FieldLabel>
        <InputGroup className="pe-1">
          <InputIcon>
            <MailIcon aria-hidden="true" />
          </InputIcon>
          <InputGroupInput
            type="email"
            value={email}
            onValueChange={(value) => {
              setEmail(value)
              setError(null)
            }}
            placeholder="name@example.com"
            autoComplete="off"
          />
          <Button type="submit" className="rounded-[10px]">
            Invite
          </Button>
        </InputGroup>
        {error === null ?
          <FieldDescription>They get an email with a link to join.</FieldDescription> :
          <FieldError>{error}</FieldError>}
      </Field>
      <ItemGroup>
        {people.map((person) => (
          <Item
            key={person.email}
            size="sm"
            media={<Avatar name={person.name} />}
            title={person.name}
            description={person.email}
            actions={
              <>
                <Badge tone={person.role === "Invited" ? "info" : "neutral"} size="sm">{person.role}</Badge>
                {/* A team keeps its owner, so the owner's row can't be removed. */}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${person.name}`}
                  disabled={person.role === "Owner"}
                  onClick={() => setPeople(people.filter((other) => other.email !== person.email))}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </>
            }
          />
        ))}
      </ItemGroup>
    </form>
  )
}
