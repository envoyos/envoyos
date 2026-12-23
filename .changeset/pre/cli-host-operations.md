---
"@envoyos/cli": minor
---

`app release` derives the schema range from the app's migrations, `app contract` follows GitHub's release redirect, and `app build` names the manifest key it refused. Host commands gain `backup list`, repeatable `--link` and `--confirm` on `app install` and `app update`, help text for every command and flag, Console links for revocations, and failure messages that say why Core refused an app. Failed app updates retry up to three times, and an automatic Core update that failed before the stack stopped is tried again. `contexts.json`, the Core release descriptor and recovery kits now carry a format version: remove an older `contexts.json` and add your contexts again, re-sign Core releases, and save new recovery kits.
