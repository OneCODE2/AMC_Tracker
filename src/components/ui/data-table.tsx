"use client";

import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Skeleton } from "./skeleton";
import { ZeroState } from "./zero-state";

/**
 * Reusable data table modeled directly on Vesta Neptune's `GenericTable`
 * (`@tanstack/react-table` + ADS tokens + sorting + pagination footer + zero state).
 */
export function DataTable<TData>({
  columns,
  data,
  isLoading = false,
  skeletonRows = 6,
  emptyTitle = "No records found",
  emptyDescription,
  toolbar,
  pageSize = 25,
  className,
}: {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  isLoading?: boolean;
  skeletonRows?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  toolbar?: ReactNode;
  pageSize?: number;
  className?: string;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize } },
  });

  const rows = table.getRowModel().rows;
  const pageIndex = table.getState().pagination.pageIndex;
  const pageCount = table.getPageCount();

  return (
    <div
      className={cn(
        "rounded-ds-border-radius-200 border border-ds-border bg-ds-surface overflow-hidden shadow-[var(--token--ds-shadow-raised)]",
        className,
      )}
    >
      {toolbar && (
        <div className="flex flex-wrap items-center justify-between gap-ds-space-150 px-ds-space-200 py-ds-space-150 border-b border-ds-border bg-ds-surface">
          {toolbar}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b border-ds-border bg-ds-surface-sunken">
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      className={cn(
                        "px-ds-space-200 py-ds-space-100 text-[12px] font-semibold text-ds-text-subtle whitespace-nowrap",
                        canSort && "select-none cursor-pointer hover:text-ds-text",
                      )}
                      onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                    >
                      <span className="inline-flex items-center gap-ds-space-050">
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                        {canSort && (
                          <span className="text-ds-icon-subtlest">
                            {sorted === "asc" ? (
                              <ArrowUp className="h-3.5 w-3.5" />
                            ) : sorted === "desc" ? (
                              <ArrowDown className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowUpDown className="h-3 w-3 opacity-70" />
                            )}
                          </span>
                        )}
                      </span>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-ds-border">
            {isLoading ? (
              Array.from({ length: skeletonRows }).map((_, rIdx) => (
                <tr key={`skeleton-${rIdx}`}>
                  {columns.map((__, cIdx) => (
                    <td key={`skeleton-${rIdx}-${cIdx}`} className="px-ds-space-200 py-ds-space-150">
                      <Skeleton className="h-4 w-full max-w-[180px]" />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>
                  <ZeroState title={emptyTitle} description={emptyDescription} size="small" />
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="hover:bg-ds-surface-hovered transition-colors duration-small">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-ds-space-200 py-ds-space-150 text-ds-text align-middle">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data.length > 0 && (
        <div className="flex items-center justify-between px-ds-space-200 py-ds-space-100 border-t border-ds-border bg-ds-surface-sunken text-[12px] text-ds-text-subtle">
          <span className="tabular-nums">
            Showing {rows.length} of {data.length} record{data.length === 1 ? "" : "s"}
          </span>
          <div className="flex items-center gap-ds-space-100">
            <span className="tabular-nums">
              Page {pageIndex + 1} of {Math.max(1, pageCount)}
            </span>
            <button
              type="button"
              aria-label="Previous page"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
              className="inline-flex h-7 w-7 items-center justify-center rounded-ds-border-radius-100 border border-ds-border bg-ds-surface hover:bg-ds-surface-hovered disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next page"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
              className="inline-flex h-7 w-7 items-center justify-center rounded-ds-border-radius-100 border border-ds-border bg-ds-surface hover:bg-ds-surface-hovered disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
