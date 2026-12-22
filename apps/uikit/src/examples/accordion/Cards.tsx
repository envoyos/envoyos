/**
 * Accordion example: frequently asked questions as cards, with the first one open.
 * @stability unstable
 * @since 0.0.1
 */
import { Accordion, AccordionItem, AccordionPanel, AccordionTrigger } from "@envoyos/ui/accordion"

const FAQ = [
  {
    value: "accessible",
    question: "Is it accessible?",
    answer:
      "Yes. It follows the WAI-ARIA accordion pattern, with full keyboard support and the right roles on every part."
  },
  {
    value: "styled",
    question: "Is it styled?",
    answer: "It comes with calm defaults that follow your theme tokens. Pass a className to change anything."
  },
  {
    value: "multiple",
    question: "Can several items be open?",
    answer: "Yes. Set multiple and each item opens and closes on its own."
  },
  {
    value: "animated",
    question: "Is it animated?",
    answer: "Panels animate their measured height, and the icon turns with a small spring. Reduced motion skips both."
  }
] as const

const FIRST_OPEN = ["accessible"]

/**
 * Frequently asked questions as cards, with the first one open.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Cards() {
  return (
    <Accordion defaultValue={FIRST_OPEN} className="max-w-[560px]">
      {FAQ.map((item) => (
        <AccordionItem key={item.value} value={item.value}>
          <AccordionTrigger>{item.question}</AccordionTrigger>
          <AccordionPanel>{item.answer}</AccordionPanel>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
