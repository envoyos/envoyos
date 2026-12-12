/**
 * Live launcher entry point.
 * @stability unstable
 * @since 0.0.1
 */
import "@envoyos/ui/system.css"
import { createRoot } from "react-dom/client"

import { Home } from "./Home.tsx"

createRoot(document.getElementById("root")!).render(<Home />)
