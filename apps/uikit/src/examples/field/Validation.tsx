/**
 * Field example: a workspace address checked on submit, with a pending button and a taken-address error.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { CircleCheckIcon, GlobeIcon, PlusIcon } from "@envoyos/ui/icons"
import { InputAddon, InputGroup, InputGroupInput, InputIcon } from "@envoyos/ui/input"
import { type FormEvent, useState } from "react"

// Addresses already in use, so claiming one again fails.
const TAKEN = new Set(["acme", "globex", "initech"])

const ADDRESS = /^[a-z\d-]{3,32}$/

/**
 * A workspace address checked on submit, with a pending button and a taken-address error.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Validation() {
  const [slug, setSlug] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const address = slug.trim().toLowerCase()
    if (address === "") {
      setError("Choose an address first")

      return
    }

    if (!ADDRESS.test(address)) {
      setError("Use 3 to 32 lowercase letters, numbers or hyphens")

      return
    }

    // Stands in for the request that claims the address.
    setPending(true)
    new Promise((resolve) => setTimeout(resolve, 700)).then(() => {
      setPending(false)

      if (TAKEN.has(address)) {
        setError(`${address}.app.dev is already taken`)

        return
      }

      setCreated(`${address}.app.dev`)
    })
  }

  return (
    <form onSubmit={submit} className="flex w-full max-w-96 flex-col gap-4" noValidate>
      <Field invalid={error !== null}>
        <FieldLabel>Workspace address</FieldLabel>
        <InputGroup>
          <InputIcon>
            <GlobeIcon aria-hidden="true" />
          </InputIcon>
          <InputGroupInput
            value={slug}
            onValueChange={(value) => {
              setSlug(value)
              setError(null)
              setCreated(null)
            }}
            placeholder="my-team"
            autoComplete="off"
          />
          <InputAddon>.app.dev</InputAddon>
        </InputGroup>
        {error ?
          <FieldError>{error}</FieldError> :
          created ?
          (
            <FieldDescription className="flex items-center gap-1.5 text-valid-fg">
              <CircleCheckIcon aria-hidden="true" className="size-[15px]" />
              {created} is yours
            </FieldDescription>
          ) :
          <FieldDescription>Try acme to see it fail.</FieldDescription>}
      </Field>
      <Button type="submit" block loading={pending}>
        <PlusIcon aria-hidden="true" />
        Create workspace
      </Button>
    </form>
  )
}
