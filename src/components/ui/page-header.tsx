import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function PageHeader({
  title,
  description,
  breadcrumbs,
  actions,
  bottomBar,
}: {
  title: string;
  description?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: ReactNode;
  bottomBar?: ReactNode;
}) {
  return (
    <div className="mb-ds-space-250 space-y-ds-space-100">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="flex items-center gap-ds-space-050 text-[12px] text-ds-text-subtle">
          {breadcrumbs.map((crumb, idx) => (
            <span key={`${crumb.label}-${idx}`} className="inline-flex items-center gap-ds-space-050">
              {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-ds-icon-subtlest" />}
              {crumb.href ? (
                <Link href={crumb.href} className="hover:underline hover:text-ds-text">
                  {crumb.label}
                </Link>
              ) : (
                <span className="text-ds-text">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-ds-space-200">
        <div className="min-w-0">
          <h1 className="text-ds-font-heading-large text-ds-text">{title}</h1>
          {description && <p className="mt-ds-space-050 text-[14px] text-ds-text-subtle">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-ds-space-100 shrink-0">{actions}</div>}
      </div>
      {bottomBar && <div className="pt-ds-space-050">{bottomBar}</div>}
    </div>
  );
}
