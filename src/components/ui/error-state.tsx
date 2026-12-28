"use client";

import { AlertCircle, RefreshCw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "./button";

export function ErrorState({
  title = "Something went wrong",
  message = "We couldn't load this data. Please try again.",
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-ds-border-radius-200 border border-ds-border-danger bg-ds-background-danger p-ds-space-300 flex flex-col sm:flex-row sm:items-center justify-between gap-ds-space-200"
    >
      <div className="flex items-start gap-ds-space-150">
        <AlertCircle className="h-5 w-5 text-ds-icon-danger shrink-0 mt-0.5" />
        <div>
          <p className="text-[14px] font-semibold text-ds-text">{title}</p>
          <p className="mt-0.5 text-[13px] text-ds-text-subtle">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button
          appearance="default"
          iconBefore={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={onRetry}
          className="shrink-0"
        >
          Retry
        </Button>
      )}
    </div>
  );
}

interface BoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
}

interface BoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false, errorMessage: "" };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || "Unexpected rendering error.",
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error details are rendered in the fallback UI without leaking internals to the user.
  }

  render() {
    if (this.state.hasError) {
      return (
        <ErrorState
          title={this.props.fallbackTitle ?? "This section encountered an error"}
          message={this.state.errorMessage}
          onRetry={() => this.setState({ hasError: false, errorMessage: "" })}
        />
      );
    }
    return this.props.children;
  }
}
