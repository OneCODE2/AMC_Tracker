import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import type { PrismaClient } from "@prisma/client";
import { normalizeCatalogName, sanitizeExcelText, slugifyCode } from "@/lib/excel/sanitize";
import type { ParsedOclpWorkbook } from "./oclp-parser";

const WORKBOOK_TYPE_SEED: Array<{
  code: string;
  name: string;
  parentCode?: string;
  isTrackableAsset?: boolean;
}> = [
  { code: "FIRE_PUMP", name: "Fire Pumps", isTrackableAsset: true },
  { code: "HYDRANT_SYSTEM", name: "Hydrant System" },
  { code: "HYDRANT_LINE", name: "Hydrant Line", parentCode: "HYDRANT_SYSTEM" },
  { code: "HYDRANT_VALVE", name: "Hydrant Valves", parentCode: "HYDRANT_SYSTEM" },
  { code: "HOSE_REEL", name: "Hose Reels", parentCode: "HYDRANT_SYSTEM" },
  { code: "ISOLATION_VALVE", name: "Isolation Valve", parentCode: "HYDRANT_SYSTEM" },
  { code: "PRIMING_LINE", name: "Priming Line", parentCode: "FIRE_PUMP" },
  { code: "AIR_RELEASE_VALVE", name: "Air Release Valve", parentCode: "HYDRANT_SYSTEM" },
  { code: "SPRINKLER_SYSTEM", name: "Sprinkler System" },
  { code: "DETECTION_SYSTEM", name: "Detection System" },
  { code: "FACP", name: "Fire Alarm Panel (FACP)", parentCode: "DETECTION_SYSTEM", isTrackableAsset: true },
  { code: "SMOKE_DETECTOR", name: "Smoke Detectors", parentCode: "DETECTION_SYSTEM" },
  { code: "MCP", name: "Manual Call Point (MCP)", parentCode: "DETECTION_SYSTEM" },
  { code: "HOOTER", name: "Hooters", parentCode: "DETECTION_SYSTEM" },
  { code: "PORTABLE_EXTINGUISHER", name: "Portable Fire Extinguishers" },
  { code: "EMERGENCY_EXIT_LIGHT", name: "Emergency Exit Lights" },
];

function mapEquipmentTextToCode(raw: string): string {
  const norm = normalizeCatalogName(raw);
  if (norm.includes("pump")) return "FIRE_PUMP";
  if (norm.includes("hydrant valve")) return "HYDRANT_VALVE";
  if (norm.includes("hydrant line")) return "HYDRANT_LINE";
  if (norm.includes("hydrant system")) return "HYDRANT_SYSTEM";
  if (norm.includes("hose reel")) return "HOSE_REEL";
  if (norm.includes("isolation")) return "ISOLATION_VALVE";
  if (norm.includes("priming")) return "PRIMING_LINE";
  if (norm.includes("air release")) return "AIR_RELEASE_VALVE";
  if (norm.includes("sprinkler")) return "SPRINKLER_SYSTEM";
  if (norm.includes("smoke")) return "SMOKE_DETECTOR";
  if (norm.includes("panel") || norm.includes("facp")) return "FACP";
  if (norm.includes("manual call") || norm.includes("mcp")) return "MCP";
  if (norm.includes("hooter")) return "HOOTER";
  if (norm.includes("detection")) return "DETECTION_SYSTEM";
  if (norm.includes("extinguisher")) return "PORTABLE_EXTINGUISHER";
  if (norm.includes("exit light")) return "EMERGENCY_EXIT_LIGHT";
  return slugifyCode(raw) || "UNKNOWN";
}

/**
 * Idempotent, single-transaction import of the parsed OCLP workbook.
 * Re-running produces ZERO duplicate warehouses, slots, equipment lines, assets, visits, or work orders.
 */
export async function applyOclpImport(
  prisma: PrismaClient,
  parsed: ParsedOclpWorkbook,
  options: { companyId: string; actorId: string; filename: string; fileBuffer: Buffer },
) {
  const fileSha256 = createHash("sha256").update(options.fileBuffer).digest("hex");

  return prisma.$transaction(
    async (tx) => {
      // 1. Ensure Fire Equipment category & NOS unit exist
      const category = await tx.equipmentCategory.upsert({
        where: { companyId_code: { companyId: options.companyId, code: "FIRE_EQUIPMENT" } },
        update: {},
        create: {
          companyId: options.companyId,
          code: "FIRE_EQUIPMENT",
          name: "Fire Equipment",
          sortOrder: 1,
          isActive: true,
        },
      });

      const nosUom = await tx.unitOfMeasure.upsert({
        where: { companyId_code: { companyId: options.companyId, code: "NOS" } },
        update: {},
        create: { companyId: options.companyId, code: "NOS", label: "Numbers", symbol: "nos" },
      });

      // 2. Seed catalog types (system -> component hierarchy)
      const typeByCode = new Map<string, string>();
      for (const def of WORKBOOK_TYPE_SEED) {
        const normName = normalizeCatalogName(def.name);
        const existing = await tx.equipmentType.findFirst({
          where: { categoryId: category.id, normalisedName: normName },
        });
        const row =
          existing ??
          (await tx.equipmentType.create({
            data: {
              companyId: options.companyId,
              categoryId: category.id,
              uomId: nosUom.id,
              code: def.code,
              name: def.name,
              normalisedName: normName,
              isTrackableAsset: Boolean(def.isTrackableAsset),
              isActive: true,
            },
          }));
        typeByCode.set(def.code, row.id);
      }

      // Wire parent system links
      for (const def of WORKBOOK_TYPE_SEED) {
        if (!def.parentCode) continue;
        const id = typeByCode.get(def.code);
        const parentId = typeByCode.get(def.parentCode);
        if (id && parentId) {
          await tx.equipmentType.update({ where: { id }, data: { parentId } });
        }
      }

      // 3. Site & Vendor
      const site = await tx.site.upsert({
        where: { companyId_code: { companyId: options.companyId, code: "OCLP-NGP" } },
        update: { rawSourceName: parsed.rawSiteName || "Orange City Logsitic Park, Nagpur" },
        create: {
          companyId: options.companyId,
          code: "OCLP-NGP",
          name: parsed.siteName,
          rawSourceName: parsed.rawSiteName || "Orange City Logsitic Park, Nagpur",
        },
      });

      const vendor = await tx.vendor.upsert({
        where: { companyId_code: { companyId: options.companyId, code: "APEX-FIRE" } },
        update: { name: parsed.vendorName },
        create: {
          companyId: options.companyId,
          code: "APEX-FIRE",
          name: parsed.vendorName,
          isActive: true,
        },
      });

      // 4. Create/update ImportJob record
      const importJob = await tx.importJob.create({
        data: {
          companyId: options.companyId,
          sourceType: "LEGACY_OCLP",
          filename: options.filename,
          fileSha256,
          status: "APPLIED",
          summary: parsed.summary,
          uploadedById: options.actorId,
          appliedAt: new Date(),
        },
      });

      // 5. Warehouses, Occupancies, Equipment List v1 (idempotent!)
      const whByCode = new Map<string, { id: string; code: string }>();
      const lineByWhAndType = new Map<string, string>();
      const flagRecords: Array<{
        companyId: string;
        warehouseId: string | null;
        entityType: string;
        entityId: string;
        flagCode: string;
        severity: string;
        message: string;
      }> = [];
      const errorRecords: Array<{
        importJobId: string;
        sheetName: string;
        rowNumber: number;
        columnName: string;
        rawValue: string;
        severity: string;
        errorCode: string;
        reason: string;
        suggestedFix: string;
      }> = [];

      for (const wh of parsed.warehouses) {
        const warehouse = await tx.warehouse.upsert({
          where: { siteId_code: { siteId: site.id, code: wh.code } },
          update: { displayName: `${wh.code} (${wh.occupantName})` },
          create: {
            companyId: options.companyId,
            siteId: site.id,
            code: wh.code,
            displayName: `${wh.code} (${wh.occupantName})`,
            statusCode: "ACTIVE",
            notes: wh.pumpNote,
          },
        });
        whByCode.set(wh.code, { id: warehouse.id, code: wh.code });

        // Occupancy (idempotent check)
        const existingOcc = await tx.occupancy.findFirst({
          where: { warehouseId: warehouse.id, occupantName: wh.occupantName, endDate: null },
        });
        if (!existingOcc) {
          await tx.occupancy.create({
            data: {
              companyId: options.companyId,
              warehouseId: warehouse.id,
              occupantName: wh.occupantName,
              startDate: parsed.amcStartDate,
            },
          });
        }

        // Equipment List v1 (create only if v1 doesn't already exist — never clobber edits!)
        let listV1 = await tx.equipmentListVersion.findFirst({
          where: { warehouseId: warehouse.id, versionNo: 1, deletedAt: null },
        });
        if (!listV1) {
          // Ensure no other PUBLISHED exists before publishing v1
          const existingPublished = await tx.equipmentListVersion.findFirst({
            where: { warehouseId: warehouse.id, status: "PUBLISHED", deletedAt: null },
          });
          listV1 = await tx.equipmentListVersion.create({
            data: {
              companyId: options.companyId,
              warehouseId: warehouse.id,
              versionNo: 1,
              status: existingPublished ? "DRAFT" : "PUBLISHED",
              effectiveFrom: parsed.amcStartDate,
              changeReason: "Imported baseline from OCLP workbook",
              createdById: options.actorId,
              approvedById: existingPublished ? null : null,
            },
          });
        }

        for (const line of wh.equipmentLines) {
          const typeId = typeByCode.get(line.typeCode);
          if (!typeId) continue;
          const upsertedLine = await tx.equipmentListLine.upsert({
            where: {
              versionId_equipmentTypeId_variant: {
                versionId: listV1.id,
                equipmentTypeId: typeId,
                variant: "",
              },
            },
            update: {},
            create: {
              versionId: listV1.id,
              equipmentTypeId: typeId,
              variant: "",
              presence: line.presence,
              quantity: line.quantity,
              rawSourceValue: line.rawValue || null,
            },
          });
          lineByWhAndType.set(`${wh.code}:${line.typeCode}`, upsertedLine.id);
        }

        // Also seed NOT_SURVEYED rows for Extinguishers & Emergency Exit Lights (only if absent)
        for (const extraCode of ["PORTABLE_EXTINGUISHER", "EMERGENCY_EXIT_LIGHT"]) {
          const extraTypeId = typeByCode.get(extraCode);
          if (!extraTypeId) continue;
          const line = await tx.equipmentListLine.upsert({
            where: {
              versionId_equipmentTypeId_variant: {
                versionId: listV1.id,
                equipmentTypeId: extraTypeId,
                variant: "",
              },
            },
            update: {},
            create: {
              versionId: listV1.id,
              equipmentTypeId: extraTypeId,
              variant: "",
              presence: "NOT_SURVEYED",
              quantity: null,
              notes: "Missing from Fire Equipment List; requires site survey.",
            },
          });
          lineByWhAndType.set(`${wh.code}:${extraCode}`, line.id);
        }

        // Flag WH-08 detectors without FACP (D17)
        const facpLine = wh.equipmentLines.find((l) => l.typeCode === "FACP");
        const smokeLine = wh.equipmentLines.find((l) => l.typeCode === "SMOKE_DETECTOR");
        if (facpLine?.presence === "NONE" && smokeLine?.presence === "PRESENT" && (smokeLine.quantity ?? 0) > 0) {
          flagRecords.push({
            companyId: options.companyId,
            warehouseId: warehouse.id,
            entityType: "warehouse",
            entityId: warehouse.id,
            flagCode: "DETECTOR_WITHOUT_PANEL",
            severity: "WARNING",
            message: `${wh.code} lists ${smokeLine.quantity} smoke detectors but 0 FACP panels. Confirm panel location.`,
          });
        }
      }

      // 6. Shared Pump House Assets (UNCONFIRMED — do NOT resolve 2 & 3 vs 3 & 4 conflict!)
      const pumpTypeId = typeByCode.get("FIRE_PUMP")!;
      const sharedSpecs = [
        {
          assetTag: "PUMP-HOUSE-01-02",
          homeCode: "WH-01",
          servedCodes: ["WH-01", "WH-02"],
          capacity: "2 Jockey + 2 Main + 1 Diesel (5 pumps)",
          status: "UNCONFIRMED",
          note: "Workbook notes C4 & C5 state 'Common Pump House for 1 & 2'. Formula C13 excludes WH-02.",
        },
        {
          assetTag: "PUMP-HOUSE-03-04",
          homeCode: "WH-03",
          servedCodes: ["WH-03", "WH-04"],
          capacity: "3 Jockey + 3 Main + 1 Diesel (7 pumps)",
          status: "UNCONFIRMED",
          note: "CONFLICT: Notes C6 & C7 state 'Common Pump House for 2 & 3', but formula C13 excludes WH-04 (implying 3 & 4). Verify on site.",
        },
      ];

      for (const spec of sharedSpecs) {
        const homeWh = whByCode.get(spec.homeCode);
        if (!homeWh) continue;
        const asset = await tx.asset.upsert({
          where: { companyId_assetTag: { companyId: options.companyId, assetTag: spec.assetTag } },
          update: { sharingVerificationStatus: spec.status, capacity: spec.capacity },
          create: {
            companyId: options.companyId,
            equipmentTypeId: pumpTypeId,
            homeWarehouseId: homeWh.id,
            listLineId: lineByWhAndType.get(`${spec.homeCode}:FIRE_PUMP`) ?? null,
            assetTag: spec.assetTag,
            capacity: spec.capacity,
            sharingVerificationStatus: spec.status,
            attributes: { sourceNote: spec.note, pumpCount: spec.homeCode === "WH-01" ? 5 : 7 },
          },
        });

        for (const sc of spec.servedCodes) {
          const servedWh = whByCode.get(sc);
          if (!servedWh) continue;
          await tx.assetWarehouse.upsert({
            where: { assetId_warehouseId: { assetId: asset.id, warehouseId: servedWh.id } },
            update: { isHome: sc === spec.homeCode, notes: spec.note },
            create: {
              assetId: asset.id,
              warehouseId: servedWh.id,
              isHome: sc === spec.homeCode,
              notes: spec.note,
            },
          });
        }

        flagRecords.push({
          companyId: options.companyId,
          warehouseId: homeWh.id,
          entityType: "asset",
          entityId: asset.id,
          flagCode: "PUMP_SHARING_UNCONFIRMED",
          severity: spec.homeCode === "WH-03" ? "HIGH" : "WARNING",
          message: spec.note,
        });
      }

      // 7. AMC Contract & 96 Schedule Slots (8 x 12)
      const contract = await tx.amcContract.upsert({
        where: { companyId_contractCode: { companyId: options.companyId, contractCode: "AMC-OCLP-2026-27" } },
        update: {},
        create: {
          companyId: options.companyId,
          siteId: site.id,
          vendorId: vendor.id,
          contractCode: "AMC-OCLP-2026-27",
          startDate: parsed.amcStartDate,
          endDate: parsed.amcEndDateAssumed,
          endDateIsAssumed: true,
          visitsPerMonth: 1,
          statusCode: "ACTIVE",
        },
      });

      for (const wh of parsed.warehouses) {
        const whRow = whByCode.get(wh.code);
        if (!whRow) continue;

        const cw = await tx.contractWarehouse.upsert({
          where: { contractId_warehouseId: { contractId: contract.id, warehouseId: whRow.id } },
          update: {},
          create: { contractId: contract.id, warehouseId: whRow.id },
        });

        for (const m of wh.scheduleMonths) {
          await tx.scheduleSlot.upsert({
            where: { contractWarehouseId_slotMonth: { contractWarehouseId: cw.id, slotMonth: m.slotMonth } },
            update: {
              statusCode: m.statusCode ?? "SCHEDULED",
              rawSourceStatus: m.rawStatus || null,
              importedUnverified: true,
            },
            create: {
              companyId: options.companyId,
              contractWarehouseId: cw.id,
              warehouseId: whRow.id,
              monthNo: m.monthNo,
              slotMonth: m.slotMonth,
              statusCode: m.statusCode ?? "SCHEDULED",
              rawSourceStatus: m.rawStatus || null,
              importedUnverified: true,
            },
          });

          if (m.statusCode === "DONE") {
            const hasLog = parsed.acceptedLogRows.some(
              (l) =>
                l.warehouseCode === wh.code &&
                l.visitDate.getUTCFullYear() === m.slotMonth.getUTCFullYear() &&
                l.visitDate.getUTCMonth() === m.slotMonth.getUTCMonth(),
            );
            if (!hasLog) {
              flagRecords.push({
                companyId: options.companyId,
                warehouseId: whRow.id,
                entityType: "schedule_slot",
                entityId: `${cw.id}:${m.monthNo}`,
                flagCode: "DONE_WITHOUT_VISIT_LOG",
                severity: "HIGH",
                message: `${wh.code} Month ${m.monthNo} marked "Done " (trailing space) in tracker with 0 dated log entries.`,
              });
            }
          }
        }
      }

      // 8. Accept 25 dated rows as imported Work Orders (idempotent by wo_number!)
      for (const entry of parsed.acceptedLogRows) {
        const whRow = whByCode.get(entry.warehouseCode);
        if (!whRow) continue;
        const eqCode = mapEquipmentTextToCode(entry.equipmentName);
        const eqTypeId = typeByCode.get(eqCode) ?? null;
        const listLineId = lineByWhAndType.get(`${entry.warehouseCode}:${eqCode}`) ?? null;
        const woNumber = `OCLP-IMP-${String(entry.srNo).padStart(3, "0")}`;

        const whMeta = parsed.warehouses.find((w) => w.code === entry.warehouseCode);
        const regLine = whMeta?.equipmentLines.find((l) => l.typeCode === eqCode);
        const unregisteredOrExcluded =
          Boolean(regLine && regLine.presence !== "PRESENT") ||
          (eqCode === "DETECTION_SYSTEM" && (entry.warehouseCode === "WH-03" || entry.warehouseCode === "WH-05"));

        const wo = await tx.workOrder.upsert({
          where: { companyId_woNumber: { companyId: options.companyId, woNumber } },
          update: {},
          create: {
            companyId: options.companyId,
            warehouseId: whRow.id,
            equipmentTypeId: eqTypeId,
            listLineId,
            woNumber,
            reportedOn: entry.visitDate,
            statusCode: entry.billingTypeCode === "EXTRA_CHARGEABLE" ? "AWAITING_APPROVAL" : "OPEN",
            billingTypeCode: entry.billingTypeCode,
            payerTypeCode: "UNSPECIFIED",
            problemText: entry.problemFound || null,
            actionText: entry.actionTaken || null,
            remarks: entry.partText || null,
            unregisteredOrExcluded,
            isImported: true,
            rawSourceSrNo: entry.srNo,
            createdById: options.actorId,
          },
        });

        // Create single imported part line with null price/qty if text exists (idempotent check)
        if (entry.partText) {
          const existingLine = await tx.workOrderLine.findFirst({
            where: { workOrderId: wo.id, rawSourcePartText: entry.partText },
          });
          if (!existingLine) {
            await tx.workOrderLine.create({
              data: {
                workOrderId: wo.id,
                description: entry.partText,
                quantity: null,
                unitPrice: null,
                lineTotal: null,
                billingTypeCode: entry.billingTypeCode,
                rawSourcePartText: entry.partText,
              },
            });
          }
        }

        if (!entry.technicianName) {
          errorRecords.push({
            importJobId: importJob.id,
            sheetName: "Daily Visit and Issue Log",
            rowNumber: entry.rowNumber,
            columnName: "Technician",
            rawValue: "",
            severity: "WARNING",
            errorCode: "MISSING_TECHNICIAN",
            reason: `Sr. ${entry.srNo} (${entry.warehouseCode}) has no technician recorded.`,
            suggestedFix: "Assign the technician who performed the visit.",
          });
        }
        if (entry.billingTypeCode === "EXTRA_CHARGEABLE") {
          errorRecords.push({
            importJobId: importJob.id,
            sheetName: "Daily Visit and Issue Log",
            rowNumber: entry.rowNumber,
            columnName: "Unit Price (INR)",
            rawValue: "",
            severity: "WARNING",
            errorCode: "MISSING_PRICE",
            reason: `Sr. ${entry.srNo} is Extra Chargeable with blank qty and unit price.`,
            suggestedFix: "Enter qty and approved unit price before approving.",
          });
        }
        if (eqCode === "DETECTION_SYSTEM" && (entry.warehouseCode === "WH-03" || entry.warehouseCode === "WH-05")) {
          flagRecords.push({
            companyId: options.companyId,
            warehouseId: whRow.id,
            entityType: "work_order",
            entityId: wo.id,
            flagCode: "DETECTION_SCOPE_REVIEW",
            severity: "WARNING",
            message: `Sr. ${entry.srNo} logs Detection System work at ${entry.warehouseCode} (detectors excluded, FACP=1). Confirm if work was on FACP.`,
          });
        }
      }

      // 9. Quarantine all 340 undated rows (never imported as visits/work orders!)
      if (parsed.quarantinedLogRows.length > 0) {
        await tx.quarantinedRecord.createMany({
          data: parsed.quarantinedLogRows.map((q) => ({
            importJobId: importJob.id,
            sheetName: q.sheetName,
            rowNumber: q.rowNumber,
            sourceSrNo: q.sourceSrNo,
            reasonCode: q.reasonCode,
            payload: q.payload,
          })),
          skipDuplicates: true,
        });
      }

      // 10. Report Spare Parts sheet gaps (0 items imported!)
      for (const notice of parsed.sparePartNotices) {
        if (notice.status === "PARTIAL_NO_PRICE") {
          errorRecords.push({
            importJobId: importJob.id,
            sheetName: "Spare Parts and Price List",
            rowNumber: notice.rowNumber,
            columnName: "Spare Part/ Service Description",
            rawValue: notice.billingType,
            severity: "WARNING",
            errorCode: "SPARE_PART_INCOMPLETE",
            reason: `Row Sr. ${notice.srNo} has billing type "${notice.billingType}" only; no description, unit, or price. Not imported.`,
            suggestedFix: "Obtain full rate card from APEX Fire Pro-Tech.",
          });
        }
      }

      if (errorRecords.length > 0) {
        await tx.importRowError.createMany({ data: errorRecords });
      }

      // 11. Idempotent DataQualityFlag insertion (deduplicated by companyId + flagCode + entityId)
      for (const flag of flagRecords) {
        const existingFlag = await tx.dataQualityFlag.findFirst({
          where: {
            companyId: flag.companyId,
            flagCode: flag.flagCode,
            entityId: flag.entityId,
          },
        });
        if (!existingFlag) {
          await tx.dataQualityFlag.create({ data: flag });
        }
      }

      // 12. Append-only AuditLog entry
      await tx.auditLog.create({
        data: {
          companyId: options.companyId,
          actorId: options.actorId,
          action: "IMPORT_OCLP_APPLIED",
          entityType: "import_job",
          entityId: importJob.id,
          newValue: { filename: options.filename, sha256: fileSha256, ...parsed.summary },
        },
      });

      return {
        importJobId: importJob.id,
        summary: parsed.summary,
        flagsCreated: flagRecords.length,
      };
    },
    { maxWait: 20_000, timeout: 300_000 },
  );
}

/**
 * Generate a downloadable Excel error & quarantine report for an ImportJob.
 */
export async function buildErrorReportWorkbook(
  prisma: PrismaClient,
  importJobId: string,
  companyId: string,
): Promise<Buffer | null> {
  const job = await prisma.importJob.findFirst({
    where: { id: importJobId, companyId },
    include: {
      errors: { orderBy: [{ sheetName: "asc" }, { rowNumber: "asc" }] },
      quarantine: { orderBy: [{ sheetName: "asc" }, { rowNumber: "asc" }] },
    },
  });
  if (!job) return null;

  const wb = new ExcelJS.Workbook();
  const errSheet = wb.addWorksheet("Warnings & Errors");
  errSheet.addRow(["Sheet", "Row", "Column", "Raw Value", "Severity", "Code", "Reason", "Suggested Fix"]);
  errSheet.getRow(1).font = { bold: true };
  for (const e of job.errors) {
    errSheet.addRow([
      sanitizeExcelText(e.sheetName),
      e.rowNumber,
      sanitizeExcelText(e.columnName),
      sanitizeExcelText(e.rawValue),
      e.severity,
      e.errorCode,
      sanitizeExcelText(e.reason),
      sanitizeExcelText(e.suggestedFix),
    ]);
  }

  const qSheet = wb.addWorksheet("Quarantined Rows");
  qSheet.addRow(["Sheet", "Row", "Sr. No.", "Reason Code", "Warehouse", "Equipment", "Billing Type", "Technician"]);
  qSheet.getRow(1).font = { bold: true };
  for (const q of job.quarantine) {
    const p = (q.payload ?? {}) as Record<string, unknown>;
    qSheet.addRow([
      sanitizeExcelText(q.sheetName),
      q.rowNumber,
      q.sourceSrNo ?? "",
      q.reasonCode,
      sanitizeExcelText(String(p.warehouse ?? "")),
      sanitizeExcelText(String(p.equipment ?? "")),
      sanitizeExcelText(String(p.billingType ?? "")),
      sanitizeExcelText(String(p.technician ?? "")),
    ]);
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
