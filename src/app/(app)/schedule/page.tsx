"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Lozenge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { formatScheduleSlotStatus } from "@/lib/display-labels";

interface ScheduleSlot {
  id: string;
  monthNo: number;
  slotMonth: string;
  statusCode: string;
  importedUnverified: boolean;
  submittedVisitCount: number;
}

interface SchedulePayload {
  contract: {
    contractCode: string;
    startDate: string;
    endDate: string;
    endDateIsAssumed: boolean;
    vendor: { name: string };
  } | null;
  summary: {
    totalSlots: number;
    doneSlots: number;
    verifiedDoneSlots: number;
    unverifiedImportedDone: number;
  };
  rows: Array<{
    warehouseId: string;
    code: string;
    occupant: string;
    doneCount: number;
    verifiedDoneCount: number;
    slots: ScheduleSlot[];
  }>;
}

const MONTH_LABELS = ["Jul 26", "Aug 26", "Sep 26", "Oct 26", "Nov 26", "Dec 26", "Jan 27", "Feb 27", "Mar 27", "Apr 27", "May 27", "Jun 27"];

export default function ScheduleBoardPage() {
  const query = useQuery({
    queryKey: ["schedule-board"],
    queryFn: async () => {
      const res = await fetch("/api/v1/schedule");
      if (!res.ok) throw new Error("Failed to load schedule.");
      return ((await res.json()) as { data: SchedulePayload }).data;
    },
  });

  const data = query.data;

  return (
    <div className="space-y-ds-space-250">
      <PageHeader
        title="AMC Schedule Board"
        description="12-month visit schedule grid (fixes the workbook trailing-space 'Done ' formula bug)."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "AMC Schedule" }]}
      />

      {data && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-ds-space-200">
            <Card label="Total Slots" value={String(data.summary.totalSlots)} hint="8 warehouses × 12 months" />
            <Card label="Done Slots (Total)" value={String(data.summary.doneSlots)} hint="Workbook formula showed 0" />
            <Card label="Verified by Visit" value={String(data.summary.verifiedDoneSlots)} hint="Submitted visit recorded" />
            <Card label="Imported Unverified" value={String(data.summary.unverifiedImportedDone)} hint="Needs signed sheet check" />
          </div>

          {data.summary.unverifiedImportedDone > 0 && (
            <SectionMessage appearance="warning" title="Imported 'Done' slots lack submitted visit records">
              Click any cell below to record and submit a real visit. Submitting a visit marks the slot{" "}
              <strong>DONE (Verified)</strong> automatically.
            </SectionMessage>
          )}

          <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface overflow-x-auto shadow-[var(--token--ds-shadow-raised)]">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-ds-border bg-ds-surface-sunken">
                  <th className="px-ds-space-150 py-ds-space-100 sticky left-0 bg-ds-surface-sunken font-semibold text-ds-text-subtle">
                    Warehouse
                  </th>
                  {MONTH_LABELS.map((label, idx) => (
                    <th key={label} className="px-ds-space-075 py-ds-space-100 text-center whitespace-nowrap text-ds-text-subtle">
                      <div className="font-semibold">M{idx + 1}</div>
                      <div className="text-[10px] font-normal text-ds-text-subtlest">{label}</div>
                    </th>
                  ))}
                  <th className="px-ds-space-150 py-ds-space-100 text-center font-semibold text-ds-text-subtle">Done</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ds-border">
                {data.rows.map((row) => (
                  <tr key={row.warehouseId} className="hover:bg-ds-surface-hovered">
                    <td className="px-ds-space-150 py-ds-space-100 sticky left-0 bg-ds-surface whitespace-nowrap">
                      <Link href={`/warehouses/${row.warehouseId}`} className="font-mono font-bold text-ds-link hover:underline">
                        {row.code}
                      </Link>
                      <div className="text-[11px] text-ds-text-subtlest">{row.occupant}</div>
                    </td>
                    {row.slots.map((slot) => (
                      <td key={slot.id} className="px-ds-space-075 py-ds-space-100 text-center">
                        <Link
                          href={`/visits?warehouseId=${row.warehouseId}&slotId=${slot.id}`}
                          className="inline-block hover:opacity-80"
                          title={`Record visit for ${row.code} M${slot.monthNo}`}
                        >
                          <Lozenge
                            appearance={
                              slot.statusCode === "DONE"
                                ? slot.importedUnverified
                                  ? "moved"
                                  : "success"
                                : slot.statusCode === "PENDING"
                                  ? "removed"
                                  : slot.statusCode === "MISSED"
                                    ? "removed"
                                    : "default"
                            }
                          >
                            {slot.statusCode === "DONE" && slot.importedUnverified
                              ? "Done*"
                              : slot.statusCode === "SCHEDULED"
                                ? "Sched"
                                : formatScheduleSlotStatus(slot.statusCode)}
                          </Lozenge>
                        </Link>
                      </td>
                    ))}
                    <td className="px-ds-space-150 py-ds-space-100 text-center font-bold tabular-nums text-ds-text">
                      {row.doneCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function Card({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-200 shadow-[var(--token--ds-shadow-raised)] flex flex-col gap-1">
      <p className="text-[12px] font-semibold text-ds-text-subtle">{label}</p>
      <p className="text-ds-font-metric-medium text-ds-text tabular-nums">{value}</p>
      <p className="text-[11px] text-ds-text-subtlest">{hint}</p>
    </div>
  );
}
