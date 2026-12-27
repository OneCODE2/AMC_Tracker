"use client";

import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { formatVersionStatus } from "@/lib/display-labels";

interface PrintPayload {
  warehouse: { id: string; code: string; displayName: string };
  activeVersion: {
    versionNo: number;
    status: string;
    effectiveFrom: string;
    lines: Array<{
      id: string;
      typeName: string;
      categoryName: string;
      presence: string;
      quantity: number | null;
      notes: string | null;
      rawSourceValue: string | null;
      frequencyLabel: string | null;
      serviceStatus: "NOT_SET" | "OK" | "DUE";
      nextDueDate: string | null;
    }>;
  } | null;
}

export default function PrintableWarehouseRegisterPage() {
  const { id } = useParams<{ id: string }>();

  const query = useQuery({
    queryKey: ["warehouse-print", id],
    queryFn: async () => {
      const res = await fetch(`/api/v1/warehouses/${id}/equipment-list`);
      if (!res.ok) throw new Error("Warehouse not found.");
      return ((await res.json()) as { data: PrintPayload }).data;
    },
  });

  const data = query.data;
  const totalPresent = (data?.activeVersion?.lines ?? []).reduce(
    (s, l) => s + (l.presence === "PRESENT" && l.quantity ? l.quantity : 0),
    0,
  );

  return (
    <div className="bg-white text-black p-6 rounded-lg max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between print:hidden">
        <p className="text-[13px] text-neutral-600">Print-ready equipment register for site inspection &amp; audits.</p>
        <Button appearance="primary" iconBefore={<Printer className="h-4 w-4" />} onClick={() => window.print()}>
          Print Register
        </Button>
      </div>

      {data && (
        <>
          <div className="border-b-2 border-black pb-4 flex items-start justify-between">
            <div>
              <h1 className="text-xl font-bold">Orange City Logistic Park, Nagpur</h1>
              <p className="text-sm">Fire Protection Equipment Register — <strong>{data.warehouse.code}</strong> ({data.warehouse.displayName})</p>
            </div>
            <div className="text-right text-xs">
              <div>Version: <strong>v{data.activeVersion?.versionNo ?? "—"} ({formatVersionStatus(data.activeVersion?.status)})</strong></div>
              <div>Total Present Items: <strong>{totalPresent}</strong></div>
              <div>Printed: {new Date().toLocaleDateString()}</div>
            </div>
          </div>

          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-black bg-neutral-100 text-left">
                <th className="p-2 border border-neutral-300">Category</th>
                <th className="p-2 border border-neutral-300">Equipment Type</th>
                <th className="p-2 border border-neutral-300">Presence Status</th>
                <th className="p-2 border border-neutral-300">Frequency / Service</th>
                <th className="p-2 border border-neutral-300 text-right">Qty</th>
                <th className="p-2 border border-neutral-300">Notes</th>
              </tr>
            </thead>
            <tbody>
              {(data.activeVersion?.lines ?? []).map((l) => (
                <tr
                  key={l.id}
                  className={
                    l.presence === "PRESENT" && l.serviceStatus === "OK"
                      ? "bg-green-50"
                      : l.presence === "PRESENT" && l.serviceStatus === "DUE"
                        ? "bg-red-50"
                        : ""
                  }
                >
                  <td className="p-2 border border-neutral-300">{l.categoryName}</td>
                  <td className="p-2 border border-neutral-300 font-medium">{l.typeName}</td>
                  <td className="p-2 border border-neutral-300">{l.presence}</td>
                  <td className="p-2 border border-neutral-300">
                    {l.frequencyLabel ? (
                      <span
                        className={
                          l.serviceStatus === "DUE"
                            ? "font-semibold text-red-700"
                            : "font-semibold text-green-700"
                        }
                      >
                        {l.frequencyLabel} · {l.serviceStatus}
                        {l.nextDueDate ? ` (Due ${l.nextDueDate})` : ""}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="p-2 border border-neutral-300 text-right tabular-nums">{l.quantity ?? "—"}</td>
                  <td className="p-2 border border-neutral-300">{l.notes ?? l.rawSourceValue ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="pt-8 grid grid-cols-2 gap-8 text-xs">
            <div className="border-t border-black pt-2">APEX Fire Pro-Tech Representative (Name, Sign &amp; Date)</div>
            <div className="border-t border-black pt-2">Facility Manager / Occupant Sign-off (Name, Sign &amp; Date)</div>
          </div>
        </>
      )}
    </div>
  );
}
