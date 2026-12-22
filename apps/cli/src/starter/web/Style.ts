/**
 * The generated `web/src/style.css`. The kit brings its theme. Plain elements get a few base rules.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `web/src/style.css`. With `system`, it uses the `@envoyos/ui` kit.
 * @internal
 */
export const style = (system: boolean) =>
  system
    ? `@import "@envoyos/ui/system.css";

@source "./";
`
    : `@import "tailwindcss";

@source "./";

:root {
  color-scheme: light dark;
}

body {
  color: CanvasText;
  background: Canvas;
  font-family: system-ui, sans-serif;
}
`
