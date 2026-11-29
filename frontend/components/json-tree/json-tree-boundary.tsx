import { Component, type ReactNode } from "react";

/**
 * Keeps a failure while drawing the tree (a document nested thousands of levels deep overflows the
 * stack) from taking the panel down: shows `fallback` instead.
 */
export class JsonTreeBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
