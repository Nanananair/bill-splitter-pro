import { StrictMode } from "react"
import { registerSW } from "virtual:pwa-register"
import { createRoot } from "react-dom/client"
import { App } from "./App"
import { SharedBillPage } from "./components/shared/SharedBillPage"
import { ThemeProvider } from "./components/ThemeProvider"
import "./index.css"

// Keep the installed app up to date without prompting.
registerSW({ immediate: true })

const rootEl = document.getElementById("root")
if (!rootEl) throw new Error("Missing #root in index.html")

// /b/<id> is someone's shared bill; it never touches this device's own bill.
const shared = window.location.pathname.match(/^\/b\/([^/]*)\/?$/)

createRoot(rootEl).render(
  <StrictMode>
    <ThemeProvider>
      {shared ? <SharedBillPage id={shared[1] ?? ""} /> : <App />}
    </ThemeProvider>
  </StrictMode>,
)
