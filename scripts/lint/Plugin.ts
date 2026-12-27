/**
 * Local oxlint plugin registered in `.oxlintrc.json`.
 * @stability unstable
 * @since 0.0.1
 */
import noAsyncFunction from "./NoAsyncFunction.ts"
import noBareTry from "./NoBareTry.ts"
import noCallProvide from "./NoCallProvide.ts"
import noDecorativeSeparator from "./NoDecorativeSeparator.ts"
import noModuleState from "./NoModuleState.ts"
import noNativeControl from "./NoNativeControl.ts"
import noScatteredConfig from "./NoScatteredConfig.ts"
import noStringFailure from "./NoStringFailure.ts"
import noTaggedResponse from "./NoTaggedResponse.ts"
import noUncheckedFailure from "./NoUncheckedFailure.ts"
import requireDieReason from "./RequireDieReason.ts"

/**
 * The EnvoyOS oxlint plugin. Its rules guard conventions that the shared Effect rules do not cover.
 * @stability unstable
 * @category plugins
 * @since 0.0.1
 */
export default {
  meta: { name: "envoyos" },
  rules: {
    "no-async-function": noAsyncFunction,
    "no-bare-try": noBareTry,
    "no-call-provide": noCallProvide,
    "no-decorative-separator": noDecorativeSeparator,
    "no-module-state": noModuleState,
    "no-native-control": noNativeControl,
    "no-scattered-config": noScatteredConfig,
    "no-string-failure": noStringFailure,
    "no-tagged-response": noTaggedResponse,
    "no-unchecked-failure": noUncheckedFailure,
    "require-die-reason": requireDieReason
  }
}
