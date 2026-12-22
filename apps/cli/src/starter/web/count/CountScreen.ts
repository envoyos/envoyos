/**
 * The generated `web/src/features/count/screens/CountScreen.tsx`: count words in text that stays in the browser.
 * @stability unstable
 * @since 0.0.1
 */
import { imports } from "../Imports.ts"

/**
 * The generated `CountScreen.tsx` of the word counter. With `system`, it uses the `@envoyos/ui` kit.
 * @internal
 */
export const countScreen = (system: boolean) =>
  imports(
    [
      system && "import { Field, FieldLabel } from \"@envoyos/ui/field\"",
      system && "import { Textarea } from \"@envoyos/ui/textarea\"",
      "import { useState } from \"react\""
    ],
    ["import { count } from \"../model/count.ts\""]
  ) +
  `
export function CountScreen() {
  const [text, setText] = useState("")
  const words = count(text)

  return (
${
  system
    ? `    <Field>
      <FieldLabel>Text</FieldLabel>
      <Textarea rows={10} value={text} onChange={(event) => setText(event.currentTarget.value)} />
      <output aria-live="polite">{words === 1 ? "1 word" : words + " words"}</output>
    </Field>`
    : `    <label className="flex flex-col gap-1 text-sm font-medium">
      Text
      <textarea
        rows={10}
        value={text}
        onChange={(event) => setText(event.currentTarget.value)}
        className="rounded-md border px-3 py-2"
      />
      <output aria-live="polite">{words === 1 ? "1 word" : words + " words"}</output>
    </label>`
}
  )
}
`
