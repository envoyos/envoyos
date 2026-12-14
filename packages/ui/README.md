# EnvoyOS UI

React controls, icons, tables, charts and theme tokens for browser apps. Each component has its own ESM entry point and TypeScript declarations. You can use the kit without the EnvoyOS runtime, an account or an API server.

## Start with a button

Install the UI archive with React and React DOM 19.3.1 or a compatible 19.x release. Use the same React version for both peers. For TypeScript, include the matching React types. Configure Tailwind CSS 4 in your build. With Vite, add `tailwindcss()` from `@tailwindcss/vite` to the plugins array.

Create a stylesheet beside your application's source files and import it once from your browser entry point.

```css
@import "@envoyos/ui/system.css";
@source "./";
```

The shared stylesheet scans the shipped controls and includes the Inter font, color tokens, focus styles and dark mode rules. The second line tells Tailwind to scan your own components too. Adjust the path if the stylesheet lives outside your source directory.

```tsx
import { Button } from "@envoyos/ui/button"

export function SaveButton({ saving }: { saving: boolean }) {
  return <Button type="submit" loading={saving}>Save changes</Button>
}
```

A loading button prevents form submission. Use `Form` and `FormSubmit` from `@envoyos/ui/form` to coordinate pending state and field errors. Editing a field during asynchronous validation cancels that submission.

## Add a theme switch

Call `initializeTheme()` from `@envoyos/ui/theme` before mounting React. Render `<ThemeSwitch labels />` to let the user choose light, dark or system colors. The choice is stored on the current origin. If the browser denies writes, it lasts for the current page.

## Package boundaries

Use the subpaths in the package export map. The browser bundle resolves provider artwork from the SVGs included with the kit. Pass application labels, links and authorization decisions from your own host.

In the platform repository, run `pnpm preview:uikit` for interactive examples or `pnpm test:browser UiKit.spec.ts` for Chromium regression checks. Run `pnpm --filter @envoyos/ui build` to regenerate declarations, JavaScript and assets.

## Interaction rules

- Use a named button for an action and a link for navigation. Keep row actions separate from the record link. Test keyboard shortcuts with two tables mounted.
- Align labels and inputs to the left. Use Select for short sets and Combobox for searchable choices. Show units beside numeric fields. Convert display amounts to storage units once at the request boundary.
- Keep input intact after a failed write. On acknowledgement refresh dependent queries, close the editor and restore focus. Keep one-time secrets open until the recipient has copied them.
- Show progress during transfers. Offer pause or cancellation only while the operation can still stop. Announce success after verification.
- Use the [catalog](../../apps/uikit/README.md) to check each control on a page, in a dialog and in a popover. Check the built package with `pnpm test:consumer`.
