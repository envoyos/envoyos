/**
 * Checkbox example: a parent checkbox that checks or clears a group and shows mixed in between.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Checkbox, CheckboxGroup } from "@envoyos/ui/checkbox"
import { Label } from "@envoyos/ui/label"
import { TextMorph } from "@envoyos/ui/text-morph"

const TOPICS = ["Product updates", "Security alerts", "Billing receipts", "Weekly summary"]

/**
 * A parent checkbox that checks or clears a group and shows mixed in between.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ParentGroup() {
  const [topics, setTopics] = useState<Array<string>>(["Security alerts", "Billing receipts"])

  return (
    <CheckboxGroup value={topics} onValueChange={setTopics} allValues={TOPICS} aria-label="Email topics">
      <div className="flex items-center justify-between gap-6">
        <Label className="font-semibold">
          <Checkbox parent />
          Email me about
        </Label>
        <TextMorph className="text-[13px] text-fg-subtle tabular-nums">
          {`${topics.length} of ${TOPICS.length}`}
        </TextMorph>
      </div>
      <div className="flex flex-col gap-3 pl-7">
        {TOPICS.map((topic) => (
          <Label key={topic} className="text-sm font-normal">
            <Checkbox value={topic} />
            {topic}
          </Label>
        ))}
      </div>
    </CheckboxGroup>
  )
}
