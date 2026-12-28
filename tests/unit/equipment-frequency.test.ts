import { describe, expect, it } from "vitest";
import {
  evaluateServiceStatus,
  getServiceFrequency,
  serviceFrequencyInputSchema,
} from "@/modules/equipment-lists/service";

describe("service frequency helpers", () => {
  const now = new Date("2026-12-27T00:00:00.000Z");

  it("maps interval days to frequency labels", () => {
    expect(getServiceFrequency(30)?.label).toBe("Monthly");
    expect(getServiceFrequency(90)?.label).toBe("Quarterly");
    expect(getServiceFrequency(180)?.label).toBe("Half Yearly");
    expect(getServiceFrequency(365)?.label).toBe("Yearly");
    expect(getServiceFrequency(null)).toBeNull();
  });

  it("validates allowed frequency intervals and null reset", () => {
    expect(serviceFrequencyInputSchema.safeParse({ equipmentTypeId: "11111111-1111-4111-8111-111111111111", intervalDays: 30 }).success).toBe(true);
    expect(serviceFrequencyInputSchema.safeParse({ equipmentTypeId: "11111111-1111-4111-8111-111111111111", intervalDays: null }).success).toBe(true);
    expect(serviceFrequencyInputSchema.safeParse({ equipmentTypeId: "11111111-1111-4111-8111-111111111111", intervalDays: 45 }).success).toBe(false);
  });

  it("returns NOT_SET when frequency is unset", () => {
    expect(
      evaluateServiceStatus({
        intervalDays: null,
        lastServicedOn: null,
        configuredAt: now,
        now,
      }),
    ).toEqual({
      status: "NOT_SET",
      nextDueDate: null,
      dueBasis: null,
      daysRemaining: null,
    });
  });

  it("returns OK (green) immediately after setting frequency with no prior service", () => {
    const result = evaluateServiceStatus({
      intervalDays: 30,
      lastServicedOn: null,
      configuredAt: new Date("2026-12-27T00:00:00.000Z"),
      now,
    });
    expect(result.status).toBe("OK");
    expect(result.dueBasis).toBe("CONFIGURED_AT");
    expect(result.nextDueDate).toBe("2027-01-26");
    expect(result.daysRemaining).toBe(30);
  });

  it("returns DUE (red) when last service + frequency has elapsed", () => {
    const result = evaluateServiceStatus({
      intervalDays: 30,
      lastServicedOn: new Date("2026-11-20T00:00:00.000Z"),
      configuredAt: now,
      now,
    });
    expect(result.status).toBe("DUE");
    expect(result.dueBasis).toBe("LAST_SERVICE");
    expect(result.nextDueDate).toBe("2026-12-20");
    expect(result.daysRemaining).toBe(-7);
  });

  it("returns OK (green) when last service is within the configured interval", () => {
    const result = evaluateServiceStatus({
      intervalDays: 90,
      lastServicedOn: new Date("2026-11-01T00:00:00.000Z"),
      configuredAt: new Date("2026-07-01T00:00:00.000Z"),
      now,
    });
    expect(result.status).toBe("OK");
    expect(result.dueBasis).toBe("LAST_SERVICE");
    expect(result.nextDueDate).toBe("2027-01-30");
    expect(result.daysRemaining).toBe(34);
  });
});
