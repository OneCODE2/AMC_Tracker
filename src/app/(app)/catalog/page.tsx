"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Lozenge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";

interface CategoryRow {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
}

interface EquipmentTypeRow {
  id: string;
  code: string;
  name: string;
  isTrackableAsset: boolean;
  category: { id: string; code: string; name: string };
  parent: { id: string; name: string } | null;
  ownerWarehouse: { id: string; code: string } | null;
}

interface WarehouseOption {
  id: string;
  code: string;
  displayName: string;
}

export default function CatalogPage() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [catOpen, setCatOpen] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);
  const [catName, setCatName] = useState("");
  const [typeName, setTypeName] = useState("");
  const [typeCatId, setTypeCatId] = useState("");
  const [typeOwnerWhId, setTypeOwnerWhId] = useState("");
  const [typeTrackable, setTypeTrackable] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const catsQuery = useQuery({
    queryKey: ["catalog-categories"],
    queryFn: async () => {
      const res = await fetch("/api/v1/catalog/categories");
      if (!res.ok) throw new Error("Failed to load categories.");
      return ((await res.json()) as { data: CategoryRow[] }).data;
    },
  });

  const typesQuery = useQuery({
    queryKey: ["catalog-types"],
    queryFn: async () => {
      const res = await fetch("/api/v1/catalog/types");
      if (!res.ok) throw new Error("Failed to load equipment types.");
      return ((await res.json()) as { data: EquipmentTypeRow[] }).data;
    },
  });

  const whQuery = useQuery({
    queryKey: ["warehouses"],
    queryFn: async () => {
      const res = await fetch("/api/v1/warehouses");
      if (!res.ok) return [];
      return ((await res.json()) as { data: WarehouseOption[] }).data;
    },
  });

  const addCatMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await fetch("/api/v1/catalog/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Could not create category.");
      return json;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["catalog-categories"] });
      setCatName("");
      setCatOpen(false);
      setFormError(null);
      showToast({ kind: "success", title: "Category added", description: "Available immediately with no code change." });
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : "Failed."),
  });

  const addTypeMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/catalog/types", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryId: typeCatId || catsQuery.data?.[0]?.id,
          name: typeName,
          ownerWarehouseId: typeOwnerWhId || null,
          isTrackableAsset: typeTrackable,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Could not create equipment type.");
      return json;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["catalog-types"] });
      setTypeName("");
      setTypeOwnerWhId("");
      setTypeTrackable(false);
      setTypeOpen(false);
      setFormError(null);
      showToast({ kind: "success", title: "Equipment type added" });
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : "Failed."),
  });

  const columns = useMemo<ColumnDef<EquipmentTypeRow, unknown>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Equipment Type",
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-ds-text">{row.original.name}</p>
            <p className="text-[11px] font-mono text-ds-text-subtlest">{row.original.code}</p>
          </div>
        ),
      },
      { accessorFn: (r) => r.category.name, id: "category", header: "Category" },
      {
        accessorFn: (r) => r.parent?.name ?? "— (Top level)",
        id: "parent",
        header: "Parent System",
      },
      {
        id: "scope",
        header: "Scope",
        cell: ({ row }) =>
          row.original.ownerWarehouse ? (
            <Lozenge appearance="moved">{`LOCAL: ${row.original.ownerWarehouse.code}`}</Lozenge>
          ) : (
            <Lozenge appearance="inprogress">GLOBAL</Lozenge>
          ),
      },
      {
        id: "asset",
        header: "Tracked Asset",
        cell: ({ row }) =>
          row.original.isTrackableAsset ? (
            <Lozenge appearance="success">SERIALIZED</Lozenge>
          ) : (
            <span className="text-ds-text-subtlest">Counted</span>
          ),
      },
    ],
    [],
  );

  function submitCat(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    addCatMutation.mutate(catName);
  }

  function submitType(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    addTypeMutation.mutate();
  }

  return (
    <div className="space-y-ds-space-250">
      <PageHeader
        title="Equipment Catalog"
        description="Data-driven categories, system→component hierarchy, and warehouse-local types."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Equipment Catalog" }]}
        actions={
          <>
            <Button iconBefore={<Plus className="h-4 w-4" />} onClick={() => { setFormError(null); setCatOpen(true); }}>
              Add Category
            </Button>
            <Button
              appearance="primary"
              iconBefore={<Plus className="h-4 w-4" />}
              onClick={() => { setFormError(null); setTypeOpen(true); }}
            >
              Add Equipment Type
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap gap-ds-space-100">
        {(catsQuery.data ?? []).map((c) => (
          <div
            key={c.id}
            className="inline-flex items-center gap-ds-space-075 rounded-ds-border-radius-200 border border-ds-border bg-ds-surface px-ds-space-150 py-ds-space-075 text-[13px] shadow-[var(--token--ds-shadow-raised)]"
          >
            <span className="font-semibold text-ds-text">{c.name}</span>
            <span className="text-[11px] font-mono text-ds-text-subtlest">{c.code}</span>
          </div>
        ))}
      </div>

      <DataTable
        columns={columns}
        data={typesQuery.data ?? []}
        emptyTitle={typesQuery.isLoading ? "Loading catalog..." : "No equipment types yet"}
        emptyDescription="Import the OCLP workbook or add a type directly."
      />

      <Modal open={catOpen} onClose={() => setCatOpen(false)} title="Add Equipment Category" size="sm">
        <form onSubmit={submitCat} className="space-y-ds-space-200">
          {formError && <SectionMessage appearance="error">{formError}</SectionMessage>}
          <TextField
            label="Category Name"
            placeholder="e.g. HVAC Systems, Electrical"
            isRequired
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
          />
          <div className="flex justify-end gap-ds-space-100">
            <Button onClick={() => setCatOpen(false)}>Cancel</Button>
            <Button type="submit" appearance="primary" isLoading={addCatMutation.isPending}>
              Create Category
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={typeOpen} onClose={() => setTypeOpen(false)} title="Add Equipment Type" size="md">
        <form onSubmit={submitType} className="space-y-ds-space-200">
          {formError && <SectionMessage appearance="error">{formError}</SectionMessage>}
          <div className="flex flex-col gap-ds-space-050">
            <label className="text-[12px] font-semibold text-ds-text-subtle">Category *</label>
            <select
              value={typeCatId || catsQuery.data?.[0]?.id || ""}
              onChange={(e) => setTypeCatId(e.target.value)}
              className="h-10 rounded-ds-border-radius-100 border border-ds-border-input bg-ds-background-input px-ds-space-100 text-[14px] text-ds-text"
            >
              {(catsQuery.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <TextField
            label="Equipment Type Name"
            placeholder="e.g. CO2 Suppression Panel"
            isRequired
            value={typeName}
            onChange={(e) => setTypeName(e.target.value)}
          />
          <div className="flex flex-col gap-ds-space-050">
            <label className="text-[12px] font-semibold text-ds-text-subtle">
              Scope (leave blank for global, or restrict to one warehouse)
            </label>
            <select
              value={typeOwnerWhId}
              onChange={(e) => setTypeOwnerWhId(e.target.value)}
              className="h-10 rounded-ds-border-radius-100 border border-ds-border-input bg-ds-background-input px-ds-space-100 text-[14px] text-ds-text"
            >
              <option value="">Global (all warehouses)</option>
              {(whQuery.data ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {w.displayName} (local only)
                </option>
              ))}
            </select>
          </div>
          <label className="inline-flex items-center gap-ds-space-100 text-[13px] text-ds-text">
            <input
              type="checkbox"
              checked={typeTrackable}
              onChange={(e) => setTypeTrackable(e.target.checked)}
            />
            Track as individual serialized asset (pumps, panels, etc.)
          </label>
          <div className="flex justify-end gap-ds-space-100">
            <Button onClick={() => setTypeOpen(false)}>Cancel</Button>
            <Button type="submit" appearance="primary" isLoading={addTypeMutation.isPending}>
              Create Type
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
