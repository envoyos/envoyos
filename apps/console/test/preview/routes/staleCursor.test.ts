// @vitest-environment happy-dom
/** Preview route checks for a list page opened with an unknown cursor or a record that is not on the page. */
import { checkStaleCursor } from "../../fixtures/PreviewRoutes.ts"

checkStaleCursor()
