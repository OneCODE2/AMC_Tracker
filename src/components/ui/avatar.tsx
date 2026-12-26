import { cn } from "@/lib/cn";

export function Avatar({
  name,
  size = "sm",
  className,
}: {
  name: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const sizeClass =
    size === "xs"
      ? "h-5 w-5 text-[10px]"
      : size === "md"
        ? "h-8 w-8 text-[12px]"
        : size === "lg"
          ? "h-10 w-10 text-[14px]"
          : "h-6 w-6 text-[11px]";

  return (
    <span
      title={name}
      className={cn(
        "inline-flex items-center justify-center rounded-ds-border-radius-circle bg-ds-background-brand-bold text-ds-text-inverse font-semibold shrink-0 select-none",
        sizeClass,
        className,
      )}
    >
      {initials || "?"}
    </span>
  );
}
