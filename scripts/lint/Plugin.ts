/**
 * Local oxlint plugin registered in `.oxlintrc.json`.
 * @stability unstable
 * @since 0.0.1
 */
import noUncheckedFailure from "./NoUncheckedFailure.ts"

/**
 * The EnvoyOS oxlint plugin. Its rules guard conventions that the shared Effect rules do not cover.
 * @stability unstable
 * @category plugins
 * @since 0.0.1
 */
export default {
  meta: { name: "envoyos" },
  rules: {
    "no-unchecked-failure": noUncheckedFailure
  }
}
