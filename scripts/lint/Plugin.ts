import noUncheckedFailure from "./NoUncheckedFailure.ts"

/** The EnvoyOS oxlint plugin. Its rules guard conventions that the shared Effect rules do not cover. */
export default {
  meta: { name: "envoyos" },
  rules: {
    "no-unchecked-failure": noUncheckedFailure
  }
}
