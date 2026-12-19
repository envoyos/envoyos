/**
 * Records Content-Security-Policy violations, so a journey fails when a served policy blocks the page's own code.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { type BrowserContext, test as base } from "@playwright/test"

/**
 * Violations recorded in one browser context.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PolicyViolations {
  /** Each violation, from the `securitypolicyviolation` event or a console error, without the allowed ones. */
  readonly violations: ReadonlyArray<string>
  /** Allowed violations, keyed by a substring of the recorded text, each with the reason the test gave. */
  readonly allowed: ReadonlyMap<string, string>
  /** Accepts violations whose text contains `pattern`. State why the test needs it. */
  readonly allow: (pattern: string, reason: string) => void
}

/**
 * Starts recording policy violations in every page and frame of `context`, including report-only ones.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export async function recordPolicyViolations(context: BrowserContext): Promise<PolicyViolations> {
  const allowed = new Map<string, string>()
  const seen: Array<string> = []

  await context.exposeBinding("envoyosPolicyViolation", (_source, text: string) => {
    seen.push(text)
  })
  await context.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      const report = (window as { envoyosPolicyViolation?: (text: string) => void }).envoyosPolicyViolation
      report?.(
        event.disposition + " " + event.effectiveDirective + " blocked " + (event.blockedURI || "inline") + " on " +
          event.documentURI
      )
    })
  })
  context.on("console", (message) => {
    if (message.type() === "error" && /Content Security Policy/i.test(message.text())) seen.push(message.text())
  })

  return {
    get violations() {
      return seen.filter((text) => ![...allowed.keys()].some((pattern) => text.includes(pattern)))
    },
    allowed,
    allow: (pattern, reason) => {
      allowed.set(pattern, reason)
    }
  }
}

/**
 * Playwright `test` that fails after the body if any page or frame reported a policy violation. Use
 * `policyViolations.allow` for a violation the test causes on purpose, with the reason.
 *
 * @stability unstable
 * @category tests
 * @since 0.0.1
 */
export const policyTest = base.extend<{ policyViolations: PolicyViolations }>({
  policyViolations: [async ({ context }, use, testInfo) => {
    const recorder = await recordPolicyViolations(context)

    await use(recorder)

    for (const [pattern, reason] of recorder.allowed) {
      testInfo.annotations.push({ type: "policy violation allowed", description: pattern + ": " + reason })
    }
    base.expect(recorder.violations, "A page violated its Content-Security-Policy").toEqual([])
  }, { auto: true }]
})
