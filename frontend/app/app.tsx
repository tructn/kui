import { ErrorBoundary } from "@/components/error-boundary";

import { AppShell } from "./app-shell";
import { Providers } from "./providers";

export function App() {
  return (
    <Providers>
      <ErrorBoundary>
        <AppShell />
      </ErrorBoundary>
    </Providers>
  );
}
