import { cn } from "@/lib/cn";

export function Badge({
  appearance = "default",
  children,
  max = 99,
  className,
}: {
  appearance?: "added" | "default" | "important" | "primary" | "primaryInverted" | "removed";
  children: string | number;
  max?: number | false;
  className?: string;
}) {
  const styles =
    appearance === "primary"
      ? "bg-ds-background-brand-bold text-ds-text-inverse"
      : appearance === "primaryInverted"
        ? "bg-ds-surface text-ds-text-brand border border-ds-border"
        : appearance === "important"
          ? "bg-ds-background-danger-bold text-ds-text-inverse"
          : appearance === "added"
            ? "bg-ds-background-success text-ds-text-success"
            : appearance === "removed"
              ? "bg-ds-background-danger text-ds-text-danger"
              : "bg-ds-background-neutral text-ds-text";

  const num = Number(children);
  const display =
    max !== false && !Number.isNaN(num) && typeof children !== "boolean" && num > max
      ? `${max}+`
      : String(children);

  return (
    <span
      className={cn(
        "inline-flex items-center justify-center min-w-[1.25rem] h-4 px-ds-space-075 rounded-ds-border-radius-circle text-[11px] font-medium leading-none tabular-nums",
        styles,
        className,
      )}
    >
      {display}
    </span>
  );
}

export function Lozenge({
  appearance = "default",
  isBold = false,
  children,
  className,
}: {
  appearance?: "default" | "success" | "inprogress" | "moved" | "new" | "removed";
  isBold?: boolean;
  children: string;
  className?: string;
}) {
  const map: Record<string, string> = isBold
    ? {
        default: "bg-ds-border-bold text-ds-text-inverse",
        success: "bg-ds-background-success-bold text-ds-text-inverse",
        inprogress: "bg-ds-background-information-bold text-ds-text-inverse",
        moved: "bg-ds-background-warning-bold text-ds-text-warning-inverse",
        new: "bg-ds-background-discovery-bold text-ds-text-inverse",
        removed: "bg-ds-background-danger-bold text-ds-text-inverse",
      }
    : {
        default: "bg-ds-background-neutral text-ds-text",
        success: "bg-ds-background-success text-ds-text-success",
        inprogress: "bg-ds-background-information text-ds-text-information",
        moved: "bg-ds-background-warning text-ds-text-warning",
        new: "bg-ds-background-discovery text-ds-text-discovery",
        removed: "bg-ds-background-danger text-ds-text-danger",
      };

  return (
    <span
      className={cn(
        "inline-flex items-center px-ds-space-050 py-[2px] rounded-ds-border-radius-100 text-[11px] font-bold uppercase tracking-[0.02em] leading-none whitespace-nowrap",
        map[appearance],
        className,
      )}
    >
      {children}
    </span>
  );
}
