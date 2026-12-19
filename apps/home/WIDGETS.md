# Home widgets

Right-click the desktop and choose **Add widgets** or open **Personalization → Widgets**. Search by name or category. Select a preview to change its size and options, or use **+** to add it immediately. Star favorites for quick access. **On desktop** lists each copy.

## Arrange the desktop

Choose **Edit layout**. Drag a widget or focus it and use the arrow keys. Drag its lower corner to resize. Home snaps to supported sizes and keeps separate positions for phones and larger screens. **Lock layout** prevents moves and resizing. Press Escape or choose **Done**.

Open the settings button on a widget to change its appearance, duplicate it or remove it. Glass, tinted and monochrome finishes have opacity and blur controls. Select **Stack with** to share another widget’s space. Swipe sideways or use the arrows to switch cards. The settings preview shows your changes before you save. Reopen settings to rotate every minute, every hour or when the desktop activity counts change. Rotation waits while you hover or focus a widget in the stack. Only the visible card runs.

In single-row layouts, select an organizer to open its editor. Larger organizers support inline edits. Hover over a slideshow or focus its controls to pause it, change photos or choose new files.

## Create a widget

Choose **Create widget**. Add and reorder blocks. Insert `{time}`, `{date}`, `{inbox}`, `{approvals}` or `{runs}` into text. Home fills them locally. Unavailable counts show a dash. Preview interactions stay in the editor. Choose **Add to desktop** to save the design. Right-click the widget and choose **Edit design** to change it later.

**AI draft** requires an owner session and a structured model assigned to the system role `home-widget` in Console. Only your description goes to the model. Review the proposed blocks before choosing **Use draft**. The preview uses local examples.

The **JSON** playground takes an [SDK layout](../../packages/sdk/README.md#live-widgets) and a test snapshot. Choose **Load example**, change the test values and try the controls. The playground displays each simulated action. **Copy layout** copies the blocks for an app manifest. Home saves only the layout. Personal designs can store field values but cannot call app jobs or follow app paths.

## Data and access

- Home saves layouts, settings and personal content in preferences. Each copy has its own settings. Owners sync these preferences across devices. Signed-out changes stay in this browser.
- Photos and music stay on this device. Add up to 18 files totaling 64 MiB per widget. Removing the widget deletes its local media. Duplicating it copies settings only.
- GitHub and Open-Meteo feeds require explicit permission. Changing the account, repository or coordinates requires permission again. Device readings depend on browser support. Preview uses sample feeds.
- Installed apps can contribute signed layouts. A live widget can read values and run declared actions through the owner’s session. Copies with the same provider and settings share a snapshot. Job history retains inputs and results. A job may finish after Home stops waiting. Check the app before retrying an action.
- [Web widgets](WEB-WIDGETS.md) run offline from a ZIP on this device. Only install trusted packages. Home isolates them, limits frame updates and unloads hidden frames. Browser isolation cannot guarantee a CPU or memory limit.

Use `?preview=widgets` to try Journal’s writing goal, switch notebooks and mark today’s writing complete. The preview simulates the worker in memory and never submits a job.
