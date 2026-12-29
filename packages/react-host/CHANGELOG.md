# @envoyos/react-host

## 0.1.0-beta.6

### Patch Changes

- 0859f5f: App icons that are pictures, such as Account with your logo, get the same rounded shape and size as the other icons. On the desktop, the highlight wraps the icon instead of filling the space around it.
- 405375e: Home opens with your apps, their icons and your picture in place, instead of drawing the default desktop first and changing it a moment later. Console opens with your workspace name and picture too. Browsers now keep the picture and the app icons between visits.
- Updated dependencies [405375e]
  - @envoyos/api@0.1.0-beta.6
  - @envoyos/preview@0.1.0-beta.6
  - @envoyos/client@0.1.0-beta.6
  - @envoyos/protocol@0.1.0-beta.6
  - @envoyos/react@0.1.0-beta.6
  - @envoyos/sdk@0.1.0-beta.6
  - @envoyos/telemetry-browser@0.1.0-beta.6
  - @envoyos/ui@0.1.0-beta.6

## 0.1.0-beta.5

### Patch Changes

- Updated dependencies [a4beb65]
- Updated dependencies [6fe3025]
- Updated dependencies [d06d015]
- Updated dependencies [d06d015]
- Updated dependencies [7d5a2b1]
- Updated dependencies [d06d015]
- Updated dependencies [d06d015]
  - @envoyos/api@0.1.0-beta.5
  - @envoyos/ui@0.1.0-beta.5
  - @envoyos/protocol@0.1.0-beta.5
  - @envoyos/client@0.1.0-beta.5
  - @envoyos/preview@0.1.0-beta.5
  - @envoyos/telemetry-browser@0.1.0-beta.5
  - @envoyos/react@0.1.0-beta.5
  - @envoyos/sdk@0.1.0-beta.5

## 0.1.0-beta.4

### Patch Changes

- @envoyos/api@0.1.0-beta.4
  - @envoyos/client@0.1.0-beta.4
  - @envoyos/telemetry-browser@0.1.0-beta.4
  - @envoyos/react@0.1.0-beta.4
  - @envoyos/sdk@0.1.0-beta.4
  - @envoyos/ui@0.1.0-beta.4

## 0.1.0-beta.3

### Patch Changes

- c5eba27: Browser telemetry now reports render errors that an error boundary caught: pass `onCaughtError` from `@envoyos/telemetry-browser/CaughtErrors` to `createRoot`. `install` takes the caught-error queue as a fifth argument and no longer returns `capture`. A hidden page sends every pending event at once, and each batch carries a `dropped` count of the events the page lost.
- 00e0fcb: The launcher announces how many results match, opens the first shown result on Enter, and takes a `count` label. Preference readers no longer re-render on every render of the preferences provider.
- Updated dependencies [b633768]
- Updated dependencies [b0f96d1]
- Updated dependencies [cde2bea]
- Updated dependencies [33b261d]
- Updated dependencies [e019aab]
- Updated dependencies [e019aab]
- Updated dependencies [92ed51c]
- Updated dependencies [92ed51c]
- Updated dependencies [92ed51c]
- Updated dependencies [0f3eb04]
- Updated dependencies [0f3eb04]
- Updated dependencies [0f3eb04]
- Updated dependencies [c5eba27]
- Updated dependencies [7182f2b]
- Updated dependencies [1e2bbf5]
- Updated dependencies [ef9fe72]
- Updated dependencies [6d1385b]
- Updated dependencies [34b3ac3]
- Updated dependencies [1ea5f24]
- Updated dependencies [eff84d8]
- Updated dependencies [731e613]
- Updated dependencies [4c96243]
- Updated dependencies [51c4818]
- Updated dependencies [0132a93]
- Updated dependencies [d0c41c4]
- Updated dependencies [b298b8b]
- Updated dependencies [b0f96d1]
- Updated dependencies [0132a93]
- Updated dependencies [d9b32ea]
- Updated dependencies [7610457]
- Updated dependencies [65b7d23]
- Updated dependencies [60e5d29]
- Updated dependencies [75f3845]
- Updated dependencies [1c87ff3]
- Updated dependencies [a8c12d8]
  - @envoyos/api@0.1.0-beta.3
  - @envoyos/sdk@0.1.0-beta.3
  - @envoyos/react@0.1.0-beta.3
  - @envoyos/ui@0.1.0-beta.3
  - @envoyos/telemetry-browser@0.1.0-beta.3
  - @envoyos/client@0.1.0-beta.3

## 0.1.0-beta.2

### Patch Changes

- Updated dependencies [347b790]
  - @envoyos/react@0.1.0-beta.2
  - @envoyos/ui@0.1.0-beta.2
  - @envoyos/client@0.1.0-beta.2

## 0.1.0-beta.1

### Patch Changes

- @envoyos/client@0.1.0-beta.1
  - @envoyos/react@0.1.0-beta.1
  - @envoyos/ui@0.1.0-beta.1

## 0.1.0-beta.0

### Patch Changes

- Updated dependencies [3fc9b7c]
- Updated dependencies [9d222e8]
- Updated dependencies [19f3531]
- Updated dependencies [cb33b7e]
  - @envoyos/react@0.1.0-beta.0
  - @envoyos/ui@0.1.0-beta.0
  - @envoyos/client@0.1.0-beta.0
