import { z } from "zod";

export const createWorkOrderSchema = z.object({
  warehouseId: z.string().uuid(),
  equipmentTypeId: z.string().uuid().nullable().optional(),
  listLineId: z.string().uuid().nullable().optional(),
  assetId: z.string().uuid().nullable().optional(),
  reportedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  billingTypeCode: z.enum(["COVERED_AMC", "EXTRA_CHARGEABLE"]).default("COVERED_AMC"),
  payerTypeCode: z.enum(["UNSPECIFIED", "PARK_OPERATOR", "OCCUPANT"]).default("UNSPECIFIED"),
  faultCode: z.string().trim().max(60).nullable().optional(),
  actionCode: z.string().trim().max(60).nullable().optional(),
  problemText: z.string().trim().max(2000).nullable().optional(),
  actionText: z.string().trim().max(2000).nullable().optional(),
  remarks: z.string().trim().max(2000).nullable().optional(),
  isUrgent: z.boolean().default(false),
  unregisteredOrExcluded: z.boolean().default(false),
  billingOverrideReason: z.string().trim().max(500).nullable().optional(),
  // Optional initial part line — note unitPrice & quantity MAY be null at creation (AT-8)
  initialLine: z
    .object({
      description: z.string().trim().min(1).max(300),
      quantity: z.number().positive().nullable().optional(),
      unitPrice: z.number().nonnegative().nullable().optional(),
      billingTypeCode: z.enum(["COVERED_AMC", "EXTRA_CHARGEABLE"]).optional(),
    })
    .optional(),
});

export const addWorkOrderLineSchema = z.object({
  description: z.string().trim().min(1).max(300),
  itemId: z.string().uuid().nullable().optional(),
  uomCode: z.string().trim().max(20).nullable().optional(),
  quantity: z.number().positive().nullable().optional(),
  unitPrice: z.number().nonnegative().nullable().optional(),
  taxRatePct: z.number().min(0).max(100).nullable().optional(),
  billingTypeCode: z.enum(["COVERED_AMC", "EXTRA_CHARGEABLE"]),
});

export const approveWorkOrderSchema = z.object({
  comment: z.string().trim().max(1000).optional(),
});

export const linkVisitSchema = z.object({
  visitId: z.string().uuid(),
  visitNote: z.string().trim().max(500).optional(),
});

export interface ApprovableLine {
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  billingTypeCode: string;
}

export function computeLineTotal(quantity: number | null, unitPrice: number | null): number | null {
  return quantity !== null && unitPrice !== null ? Number((quantity * unitPrice).toFixed(2)) : null;
}

/**
 * Pure business-rule check for work order approval (`AT-8`).
 * - Creator cannot approve own work order (separation of duties).
 * - When `requireApprovalForChargeable` is enabled and work order (or any line) is EXTRA_CHARGEABLE,
 *   every chargeable line MUST have quantity > 0 and unitPrice >= 0 (not null).
 */
export function validateWorkOrderApproval(params: {
  createdById: string;
  approverId: string;
  billingTypeCode: string;
  lines: ApprovableLine[];
  requireApprovalForChargeable: boolean;
}): { ok: true } | { ok: false; status: 403 | 422; code: string; message: string } {
  if (params.createdById === params.approverId) {
    return {
      ok: false,
      status: 403,
      code: "SELF_APPROVAL_FORBIDDEN",
      message: "Separation of duties: you cannot approve a work order you created.",
    };
  }

  if (!params.requireApprovalForChargeable) {
    return { ok: true };
  }

  const chargeableLines = params.lines.filter((l) => l.billingTypeCode === "EXTRA_CHARGEABLE");
  const isChargeable = params.billingTypeCode === "EXTRA_CHARGEABLE" || chargeableLines.length > 0;

  if (isChargeable) {
    if (chargeableLines.length === 0) {
      return {
        ok: false,
        status: 422,
        code: "PRICE_REQUIRED",
        message: "At least one priced chargeable line item (quantity and unit price) is required before approval.",
      };
    }

    for (const line of chargeableLines) {
      if (line.quantity === null || line.quantity <= 0) {
        return {
          ok: false,
          status: 422,
          code: "QTY_REQUIRED",
          message: `Quantity > 0 is required for chargeable line "${line.description}" before approval.`,
        };
      }
      if (line.unitPrice === null || line.unitPrice < 0) {
        return {
          ok: false,
          status: 422,
          code: "PRICE_REQUIRED",
          message: `Unit price is required for chargeable line "${line.description}" before approval.`,
        };
      }
    }
  }

  return { ok: true };
}
