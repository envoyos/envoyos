# Glass UI

Use `Glass` for a translucent React surface over a picture or app content. The package has one peer dependency, React 19.3.1 or later in the 19 series. It needs no theme provider, animation library or stylesheet.

```tsx
import { Glass } from "@envoyos/glass-ui"

export function Toolbar() {
  return (
    <Glass radius={24} blur={12} tint="rgba(15, 26, 42, 0.4)" style={{ color: "white", padding: 16 }}>
      <nav aria-label="Library">
        <a href="/books">Books</a>
      </nav>
    </Glass>
  )
}
```

The wrapper accepts div props. Put semantic controls inside it. Set `radius`, `bevel` and `blur` in pixels. Use `bevel={0}` for plain frosted glass. Set `fallback` to a readable solid color for reduced transparency and browsers without backdrop blur. Browsers without SVG backdrop filters use blur and edge lighting.

Use a few stable surfaces. The component computes optical maps when the pane changes size. Moving a pane with transforms reuses those maps. Allow data images in the host image policy for the optical textures.

The pane profile and light transport are adapted from [LiquiKit](https://liquikit.dev/r/glass.json). The MIT notice ships in `NOTICE`.
