"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";

export interface WarehouseRow {
  id: string;
  code: string;
  displayName: string;
  statusCode: string;
  isDemo: boolean;
  site: { code: string; name: string };
  currentOccupant: string | null;
  serviceSummary?: { setOkCount: number; dueCount: number; unsetCount: number };
}

export interface ApprovalRow {
  id: string;
  woNumber: string;
  reportedOn: string;
  statusCode: string;
  isUrgent: boolean;
  problemText: string | null;
  warehouse: { id: string; code: string; displayName: string };
  lines: Array<{ id: string; hasPrice: boolean; lineTotal: number | null }>;
}

export interface WorkOrderRow {
  id: string;
  woNumber: string;
  reportedOn: string;
  statusCode: string;
  billingTypeCode: string;
  isUrgent: boolean;
  isImported: boolean;
  problemText: string | null;
  actionText: string | null;
  unregisteredOrExcluded: boolean;
  warehouse: { id: string; code: string };
  equipmentType: { name: string } | null;
  visits: Array<{ visit: { id: string } }>;
  lines: Array<{ unitPrice: number | null; hasPrice: boolean }>;
}

export function useWarehousesQuery() {
  return useQuery({
    queryKey: ["warehouses"],
    queryFn: async () => {
      const json = await apiFetch<{ data: WarehouseRow[] }>("/api/v1/warehouses");
      return json.data;
    },
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  });
}

export function useApprovalsQuery() {
  return useQuery({
    queryKey: ["approvals-inbox"],
    queryFn: async () => {
      const json = await apiFetch<{ data: ApprovalRow[]; meta: { canViewPrices: boolean; hasMore: boolean; nextCursor: string | null } }>(
        "/api/v1/approvals",
      );
      return json.data;
    },
    staleTime: 30_000,
    gcTime: 5 * 60_000,
  });
}

export function useWorkOrdersQuery() {
  return useQuery({
    queryKey: ["work-orders"],
    queryFn: () =>
      apiFetch<{
        data: WorkOrderRow[];
        meta: { canViewPrices: boolean; total: number; hasMore: boolean; nextCursor: string | null };
      }>("/api/v1/work-orders"),
    staleTime: 30_000,
    gcTime: 5 * 60_000,
  });
}
