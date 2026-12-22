/**
 * Typography example: Prose styles plain HTML, such as rendered Markdown.
 * @stability unstable
 * @since 0.0.1
 */
import { Prose } from "@envoyos/ui/typography"

/**
 * Prose styles plain HTML, such as rendered Markdown.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ProseSummary() {
  return (
    <Prose>
      <h2>Weekly summary</h2>
      <p>
        Documentation did most of the work this week. Pages with a <strong>code sample at the top</strong>{" "}
        got twice the visits, and <code>guides</code> brought in the most signups.{" "}
        <a href="https://example.com/docs/pages" target="_blank" rel="noreferrer">See every page</a>.
      </p>
      <h3>Top pages</h3>
      <div>
        <table>
          <thead>
            <tr>
              <th>Page</th>
              <th>Views</th>
              <th>Signups</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Getting started in five minutes</td>
              <td>48,210</td>
              <td>312</td>
            </tr>
            <tr>
              <td>What we learned from 1,000 installs</td>
              <td>21,904</td>
              <td>88</td>
            </tr>
            <tr>
              <td>Release notes</td>
              <td>3,117</td>
              <td>9</td>
            </tr>
          </tbody>
        </table>
      </div>
      <blockquote>Keep the docs close to the code. It's still the best lever you have.</blockquote>
      <ul>
        <li>Release between 08:00 and 10:00</li>
        <li>
          Ask the core team first
          <ul>
            <li>Then contributors</li>
          </ul>
        </li>
      </ul>
      <hr />
      <p>Next summary on Monday.</p>
    </Prose>
  )
}
