import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App.tsx";
import "./index.css";

if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
  if (import.meta.env.DEV) {
    navigator.serviceWorker
      .register("/dev-sw.js?dev-sw", { scope: "/" })
      .catch(() => {
        // Ignore SW registration failures inside restricted preview contexts
      });
  } else {
    try {
      registerSW({ immediate: true });
    } catch {
      // Ignore SW registration failures inside restricted preview contexts
    }
  }
}

createRoot(document.getElementById("root")!).render(<App />);
