"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Flame, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Lozenge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { humanizeCode } from "@/lib/display-labels";

interface AssetRow {
  id: string;
  assetTag: string;
  serialNumber: string | null;
  capacity: string | null;
  conditionCode: string;
  sharingVerificationStatus: "SINGLE" | "UNCONFIRMED" | "CONFIRMED";
  equipmentType: { id: string; code: string; name: string };
  homeWarehouse: { id: string; code: string; displayName: string };
  servedByLinks: Array<{ isHome: boolean; warehouse: { id: string; code: string } }>;
}

interface WarehouseOption {
  id: string;
  code: string;
  displayName: string;
}

interface TypeOption {
  id: string;
  name: string;
  isTrackableAsset: boolean;
}

export default function AssetsPage() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [assetTag, setAssetTag] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [capacity, setCapacity] = useState("");
  const [homeWhId, setHomeWhId] = useState("");
  const [typeId, setTypeId] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const assetsQuery = useQuery({
    queryKey: ["assets"],
    queryFn: async () => {
      const res = await fetch("/api/v1/assets");
      if (!res.ok) throw new Error("Failed to load assets.");
      return ((await res.json()) as { data: AssetRow[] }).data;
    },
  });

  const whQuery = useQuery({
    queryKey: ["warehouses"],
    queryFn: async () => ((await (await fetch("/api/v1/warehouses")).json()) as { data: WarehouseOption[] }).data ?? [],
  });

  const typesQuery = useQuery({
    queryKey: ["catalog-types"],
    queryFn: async () => ((await (await fetch("/api/v1/catalog/types")).json()) as { data: TypeOption[] }).data ?? [],
  });

  const confirmMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/v1/assets/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sharingVerificationStatus: "CONFIRMED" }),
      });
      if (!res.ok) throw new Error("Failed to confirm asset sharing.");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["assets"] });
      void qc.invalidateQueries({ queryKey: ["compare-matrix"] });
      showToast({ kind: "success", title: "Sharing confirmed", description: "Linked data quality flag resolved." });
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetTag,
          serialNumber: serialNumber || null,
          capacity: capacity || null,
          homeWarehouseId: homeWhId || whQuery.data?.[0]?.id,
          equipmentTypeId: typeId || typesQuery.data?.[0]?.id,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to create asset.");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["assets"] });
      setAssetTag("");
      setSerialNumber("");
      setCapacity("");
      setOpen(false);
      setErr(null);
      showToast({ kind: "success", title: "Tracked asset created" });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : "Failed."),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    createMutation.mutate();
  }

  return (
    <div className="space-y-ds-space-250">
      <PageHeader
        title="Tracked & Shared Assets"
        description="Individual pumps, panels, and shared pump houses (counted once at their home warehouse)."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Assets" }]}
        actions={
          <Button appearance="primary" iconBefore={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>
            Add Asset
          </Button>
        }
      />

      <SectionMessage appearance="warning" title="Pump-house sharing awaits site verification">
        The workbook notes for WH-03 &amp; WH-04 read &quot;Common Pump House for 2 &amp; 3&quot;, while formula C13 excludes
        WH-02 &amp; WH-04 (implying 3 &amp; 4). Verify on site before clicking Confirm Sharing.
      </SectionMessage>

      <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface overflow-x-auto shadow-[var(--token--ds-shadow-raised)]">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-ds-border bg-ds-surface-sunken text-[12px] font-semibold text-ds-text-subtle">
              <th className="px-ds-space-200 py-ds-space-100">Asset Tag</th>
              <th className="px-ds-space-200 py-ds-space-100">Type</th>
              <th className="px-ds-space-200 py-ds-space-100">Home WH</th>
              <th className="px-ds-space-200 py-ds-space-100">Serves Warehouses</th>
              <th className="px-ds-space-200 py-ds-space-100">Capacity / Serial</th>
              <th className="px-ds-space-200 py-ds-space-100">Verification</th>
              <th className="px-ds-space-200 py-ds-space-100">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ds-border">
            {(assetsQuery.data ?? []).map((a) => (
              <tr key={a.id} className="hover:bg-ds-surface-hovered">
                <td className="px-ds-space-200 py-ds-space-150 font-mono font-semibold text-ds-text">
                  <span className="inline-flex items-center gap-ds-space-075">
                    <Flame className="h-4 w-4 text-ds-icon-danger" />
                    {a.assetTag}
                  </span>
                </td>
                <td className="px-ds-space-200 py-ds-space-150">{a.equipmentType.name}</td>
                <td className="px-ds-space-200 py-ds-space-150 font-mono">{a.homeWarehouse.code}</td>
                <td className="px-ds-space-200 py-ds-space-150">
                  <div className="flex flex-wrap gap-1">
                    {a.servedByLinks.map((s) => (
                      <Lozenge key={s.warehouse.id} appearance={s.isHome ? "inprogress" : "default"}>
                        {s.isHome ? `${s.warehouse.code} · Home` : `${s.warehouse.code} · Shared`}
                      </Lozenge>
                    ))}
                  </div>
                </td>
                <td className="px-ds-space-200 py-ds-space-150 text-[12px] text-ds-text-subtle">
                  {a.capacity ?? "—"}
                  {a.serialNumber ? ` · SN: ${a.serialNumber}` : ""}
                </td>
                <td className="px-ds-space-200 py-ds-space-150">
                  <Lozenge
                    appearance={
                      a.sharingVerificationStatus === "CONFIRMED"
                        ? "success"
                        : a.sharingVerificationStatus === "UNCONFIRMED"
                          ? "moved"
                          : "default"
                    }
                  >
                    {humanizeCode(a.sharingVerificationStatus)}
                  </Lozenge>
                </td>
                <td className="px-ds-space-200 py-ds-space-150">
                  {a.sharingVerificationStatus === "UNCONFIRMED" && (
                    <Button
                      spacing="compact"
                      iconBefore={<CheckCircle2 className="h-3.5 w-3.5" />}
                      onClick={() => confirmMutation.mutate(a.id)}
                    >
                      Confirm Sharing
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Tracked Asset" size="md">
        <form onSubmit={onSubmit} className="space-y-ds-space-200">
          {err && <SectionMessage appearance="error">{err}</SectionMessage>}
          <TextField label="Asset Tag" isRequired placeholder="e.g. FACP-WH07-01" value={assetTag} onChange={(e) => setAssetTag(e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-ds-space-150">
            <div className="flex flex-col gap-ds-space-050">
              <label className="text-[12px] font-semibold text-ds-text-subtle">Home Warehouse *</label>
              <select
                value={homeWhId || whQuery.data?.[0]?.id || ""}
                onChange={(e) => setHomeWhId(e.target.value)}
                className="h-10 rounded-ds-border-radius-100 border border-ds-border-input bg-ds-background-input px-ds-space-100 text-[13px]"
              >
                {(whQuery.data ?? []).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.displayName}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-ds-space-050">
              <label className="text-[12px] font-semibold text-ds-text-subtle">Equipment Type *</label>
              <select
                value={typeId || typesQuery.data?.[0]?.id || ""}
                onChange={(e) => setTypeId(e.target.value)}
                className="h-10 rounded-ds-border-radius-100 border border-ds-border-input bg-ds-background-input px-ds-space-100 text-[13px]"
              >
                {(typesQuery.data ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <TextField label="Serial Number (optional)" value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} />
          <TextField label="Capacity / Make / Model" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
          <div className="flex justify-end gap-ds-space-100">
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" appearance="primary" isLoading={createMutation.isPending}>
              Save Asset
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
