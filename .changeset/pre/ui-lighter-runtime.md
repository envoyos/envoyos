---
"@envoyos/ui": minor
---

The kit ships less JavaScript. Skeletons draw their bars with the kit stylesheet instead of Skullet, so `SkeletonProvider` no longer takes `reveal`. The checkbox tick and the calendar's month slide are CSS, other animations load `motion`'s features after first paint, and the new `@envoyos/ui/lib/shortcut` module (`useShortcut`) replaces TanStack Hotkeys, ignoring IME composition and leaving plain keys to text fields.
