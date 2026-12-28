"use client";

import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type ToastKind = "information" | "success" | "warning" | "error";

interface ToastItem {
  id: string;
  kind: ToastKind;
  title: string;
  description?: string;
}

interface ToastContextValue {
  showToast: (toast: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

/**
 * Bottom-left Flag/Notification stack matching Vesta Neptune (`position="bottom-left"`, `autoClose=5000`).
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: Omit<ToastItem, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      setTimeout(() => dismiss(id), 5000);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed bottom-4 left-4 z-[1000] flex flex-col gap-ds-space-100 w-[360px] max-w-[calc(100vw-2rem)] pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={cn(
              "pointer-events-auto flex items-start gap-ds-space-150 rounded-ds-border-radius-200 bg-ds-surface-overlay p-ds-space-200 border border-ds-border shadow-[var(--token--ds-shadow-overlay)]",
            )}
          >
            <span className="mt-0.5 shrink-0">
              {t.kind === "success" ? (
                <CheckCircle2 className="h-4 w-4 text-ds-icon-success" />
              ) : t.kind === "warning" ? (
                <AlertTriangle className="h-4 w-4 text-ds-icon-warning" />
              ) : t.kind === "error" ? (
                <XCircle className="h-4 w-4 text-ds-icon-danger" />
              ) : (
                <Info className="h-4 w-4 text-ds-icon-information" />
              )}
            </span>
            <div className="min-w-0 flex-1 flex flex-col gap-1">
              <p className="text-[14px] font-semibold text-ds-text">{t.title}</p>
              {t.description && <p className="text-[13px] text-ds-text-subtle">{t.description}</p>}
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => dismiss(t.id)}
              className="text-ds-icon-subtle hover:text-ds-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
