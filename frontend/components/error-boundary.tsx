import { Component, type ErrorInfo, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { icons } from "@/lib/icons";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Catches errors thrown while rendering. The error goes to a toast and only the
 * failed part is replaced, by a Retry line, so the rest of the window keeps
 * working. Wrap the smallest part that can fail.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Render error", error, info.componentStack);
    toast.error("Something went wrong", {
      description: error.message,
      action: { label: "Retry", onClick: this.retry },
    });
  }

  retry = () => this.setState({ error: null });

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
        <icons.error className="size-4 shrink-0" aria-hidden />
        This couldn't be shown.
        <Button variant="outline" size="sm" onClick={this.retry}>
          <icons.refresh /> Retry
        </Button>
      </div>
    );
  }
}
