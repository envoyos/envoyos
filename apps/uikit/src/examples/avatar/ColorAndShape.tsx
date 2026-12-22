/**
 * Avatar example: a custom color, a derived color, and a square avatar for a product.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"

/**
 * A custom color, a derived color, and a square avatar for a product.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ColorAndShape() {
  return (
    <>
      <figure className="m-0 flex flex-col items-center gap-3">
        <Avatar name="Acme" color="#7c3aed" />
        <figcaption className="font-mono text-[11px] text-fg-subtle">Acme, custom color</figcaption>
      </figure>
      <figure className="m-0 flex flex-col items-center gap-3">
        <Avatar name="Hana Kim" />
        <figcaption className="font-mono text-[11px] text-fg-subtle">Hana Kim, derived color</figcaption>
      </figure>
      <figure className="m-0 flex flex-col items-center gap-3">
        <Avatar name="Globex" shape="square" color="#0b7a52" />
        <figcaption className="font-mono text-[11px] text-fg-subtle">square, for products</figcaption>
      </figure>
    </>
  )
}
