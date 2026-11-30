import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { toast } from "sonner";

import { loadSettings } from "@/lib/settings-storage";

import "./index.css";

// A failed command that no screen handled would otherwise fail silently.
window.addEventListener("unhandledrejection", (event: PromiseRejectionEvent) => {
  const reason: unknown = event.reason;
  toast.error("Something went wrong", { description: reason instanceof Error ? reason.message : String(reason) });
});

// Settings must be in memory before the persisted stores are created, so the
// app is imported only afterwards. Until then the splash in index.html shows.
async function start() {
  await loadSettings();
  const { App } = await import("@/app/app");
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void start();
