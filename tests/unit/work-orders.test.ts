import { describe, expect, it } from "vitest";
import { computeLineTotal, createWorkOrderSchema, validateWorkOrderApproval } from "@/modules/work-orders/service";

describe("Work order creation & approval rules (AT-8)", () => {
  it("allows logging a fault without a price", () => {
    const parsed = createWorkOrderSchema.safeParse({
      warehouseId: "11111111-1111-4111-8111-111111111111",
      reportedOn: "2026-07-07",
      billingTypeCode: "EXTRA_CHARGEABLE",
      problemText: "Suction pipe damaged",
      initialLine: { description: "Foot valve", quantity: null, unitPrice: null },
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects self-approval (separation of duties)", () => {
    const res = validateWorkOrderApproval({
      createdById: "user-1",
      approverId: "user-1",
      billingTypeCode: "EXTRA_CHARGEABLE",
      lines: [{ description: "Foot valve", quantity: 1, unitPrice: 1500, billingTypeCode: "EXTRA_CHARGEABLE" }],
      requireApprovalForChargeable: true,
    });
    expect(res).toMatchObject({ ok: false, status: 403, code: "SELF_APPROVAL_FORBIDDEN" });
  });

  it("rejects approval of chargeable work order without price or quantity (422)", () => {
    const noLines = validateWorkOrderApproval({
      createdById: "user-1",
      approverId: "user-2",
      billingTypeCode: "EXTRA_CHARGEABLE",
      lines: [],
      requireApprovalForChargeable: true,
    });
    expect(noLines).toMatchObject({ ok: false, status: 422, code: "PRICE_REQUIRED" });

    const missingPrice = validateWorkOrderApproval({
      createdById: "user-1",
      approverId: "user-2",
      billingTypeCode: "EXTRA_CHARGEABLE",
      lines: [{ description: "Foot valve", quantity: 1, unitPrice: null, billingTypeCode: "EXTRA_CHARGEABLE" }],
      requireApprovalForChargeable: true,
    });
    expect(missingPrice).toMatchObject({ ok: false, status: 422, code: "PRICE_REQUIRED" });

    const missingQty = validateWorkOrderApproval({
      createdById: "user-1",
      approverId: "user-2",
      billingTypeCode: "EXTRA_CHARGEABLE",
      lines: [{ description: "Foot valve", quantity: null, unitPrice: 1500, billingTypeCode: "EXTRA_CHARGEABLE" }],
      requireApprovalForChargeable: true,
    });
    expect(missingQty).toMatchObject({ ok: false, status: 422, code: "QTY_REQUIRED" });
  });

  it("approves chargeable work order when priced by another user", () => {
    const res = validateWorkOrderApproval({
      createdById: "user-1",
      approverId: "user-2",
      billingTypeCode: "EXTRA_CHARGEABLE",
      lines: [{ description: "Foot valve", quantity: 2, unitPrice: 1500, billingTypeCode: "EXTRA_CHARGEABLE" }],
      requireApprovalForChargeable: true,
    });
    expect(res).toEqual({ ok: true });
  });

  it("allows approval without price when approval gate is disabled in settings", () => {
    const res = validateWorkOrderApproval({
      createdById: "user-1",
      approverId: "user-2",
      billingTypeCode: "EXTRA_CHARGEABLE",
      lines: [{ description: "Foot valve", quantity: null, unitPrice: null, billingTypeCode: "EXTRA_CHARGEABLE" }],
      requireApprovalForChargeable: false,
    });
    expect(res).toEqual({ ok: true });
  });

  it("computes rounded line totals only when both quantity and unit price are present", () => {
    expect(computeLineTotal(2, 1500.345)).toBe(3000.69);
    expect(computeLineTotal(null, 1500)).toBeNull();
    expect(computeLineTotal(2, null)).toBeNull();
  });
});
