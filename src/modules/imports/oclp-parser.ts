import ExcelJS from "exceljs";
import {
  normalizeBillingTypeCode,
  normalizeCatalogName,
  normalizeStatusCode,
  normalizeWarehouseCode,
  readCellDate,
  readCellNote,
  readCellString,
} from "@/lib/excel/sanitize";

export interface ParsedWarehouse {
  code: string;
  rawCodeTracker: string;
  rawCodeEquipment: string;
  occupantName: string;
  pumpNote: string | null;
  equipmentLines: Array<{
    typeCode: string;
    typeName: string;
    presence: "PRESENT" | "NONE" | "EXCLUDED_PRIVATE" | "NOT_SURVEYED";
    quantity: number | null;
    rawValue: string;
  }>;
  scheduleMonths: Array<{
    monthNo: number;
    slotMonth: Date;
    rawStatus: string;
    statusCode: "DONE" | "PENDING" | "SCHEDULED" | null;
    hadTrailingSpace: boolean;
  }>;
}

export interface ParsedLogEntry {
  rowNumber: number;
  srNo: number;
  visitDate: Date;
  warehouseCode: string;
  rawWarehouse: string;
  equipmentName: string;
  problemFound: string;
  actionTaken: string;
  partText: string;
  billingTypeCode: "COVERED_AMC" | "EXTRA_CHARGEABLE";
  rawBillingType: string;
  technicianName: string | null;
}

export interface ParsedQuarantinedRow {
  sheetName: string;
  rowNumber: number;
  sourceSrNo: number | null;
  reasonCode: string;
  reason: string;
  payload: Record<string, string | number | null>;
}

export interface ParsedSparePartNotice {
  rowNumber: number;
  srNo: number;
  billingType: string;
  status: "PARTIAL_NO_PRICE" | "EMPTY";
}

export interface ParsedOclpWorkbook {
  rawSiteName: string;
  siteName: string;
  vendorName: string;
  amcStartDate: Date;
  amcEndDateAssumed: Date;
  warehouses: ParsedWarehouse[];
  acceptedLogRows: ParsedLogEntry[];
  quarantinedLogRows: ParsedQuarantinedRow[];
  sparePartNotices: ParsedSparePartNotice[];
  dropdownEquipmentNames: string[];
  dropdownTechnicians: string[];
  summary: {
    warehouseCount: number;
    scheduleSlotCount: number;
    trueDoneCount: number;
    listedEquipmentTotal: number;
    deduplicatedEquipmentTotal: number;
    acceptedLogCount: number;
    quarantinedLogCount: number;
    extraChargeableLogCount: number;
    coveredLogCount: number;
    missingTechLogCount: number;
    sparePartsPartialCount: number;
    sparePartsEmptyCount: number;
  };
}

const EQUIPMENT_COLUMNS: Array<{ col: number; typeCode: string; typeName: string }> = [
  { col: 3, typeCode: "FIRE_PUMP", typeName: "Fire Pumps" },
  { col: 4, typeCode: "HYDRANT_VALVE", typeName: "Hydrant Valves" },
  { col: 5, typeCode: "HOSE_REEL", typeName: "Hose Reels" },
  { col: 6, typeCode: "SPRINKLER_SYSTEM", typeName: "Sprinkler System" },
  { col: 7, typeCode: "FACP", typeName: "Fire Alarm Panel (FACP)" },
  { col: 8, typeCode: "SMOKE_DETECTOR", typeName: "Smoke Detectors" },
  { col: 9, typeCode: "MCP", typeName: "Manual Call Point (MCP)" },
  { col: 10, typeCode: "HOOTER", typeName: "Hooters" },
];

export async function parseOclpWorkbookBuffer(buffer: Buffer | ArrayBuffer): Promise<ParsedOclpWorkbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as ArrayBuffer);
  return parseLoadedWorkbook(wb);
}

export async function parseOclpWorkbookFile(filePath: string): Promise<ParsedOclpWorkbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  return parseLoadedWorkbook(wb);
}

function parseLoadedWorkbook(wb: ExcelJS.Workbook): ParsedOclpWorkbook {
  const trackerSheet = wb.getWorksheet("AMC Tracker");
  const equipSheet = wb.getWorksheet("Fire Equipment List");
  const logSheet = wb.getWorksheet("Daily Visit and Issue Log");
  const spareSheet = wb.getWorksheet("Spare Parts and Price List");
  const dvSheet = wb.getWorksheet("Data Validation Data");

  if (!trackerSheet || !equipSheet || !logSheet) {
    throw new Error(
      "Invalid OCLP workbook: required sheets ('AMC Tracker', 'Fire Equipment List', 'Daily Visit and Issue Log') not found.",
    );
  }

  const rawSiteName = readCellString(trackerSheet.getRow(4).getCell(2).value).trim();
  const vendorName = readCellString(trackerSheet.getRow(5).getCell(2).value).trim() || "APEX Fire Pro-Tech";
  const amcStartDate = readCellDate(trackerSheet.getRow(4).getCell(7).value) ?? new Date(Date.UTC(2026, 6, 7));
  // ASSUMPTION (OQ-03): 12 months from 7 Jul 2026 -> 6 Jul 2027
  const amcEndDateAssumed = new Date(
    Date.UTC(amcStartDate.getUTCFullYear() + 1, amcStartDate.getUTCMonth(), amcStartDate.getUTCDate() - 1),
  );

  // Month reference cells E10..P10 (cols 5..16)
  const slotMonths: Date[] = [];
  for (let m = 0; m < 12; m++) {
    const dt = new Date(Date.UTC(amcStartDate.getUTCFullYear(), amcStartDate.getUTCMonth() + m, 1));
    slotMonths.push(dt);
  }

  // Parse tracker rows (11..18)
  const trackerMap = new Map<
    string,
    { rawCode: string; occupant: string; months: ParsedWarehouse["scheduleMonths"] }
  >();
  for (let r = 11; r <= 18; r++) {
    const row = trackerSheet.getRow(r);
    const rawCode = readCellString(row.getCell(1).value);
    const normCode = normalizeWarehouseCode(rawCode);
    if (!normCode) continue;
    const occupant = readCellString(row.getCell(2).value).trim();

    const months: ParsedWarehouse["scheduleMonths"] = [];
    for (let m = 0; m < 12; m++) {
      const rawStatus = readCellString(row.getCell(5 + m).value);
      months.push({
        monthNo: m + 1,
        slotMonth: slotMonths[m]!,
        rawStatus,
        statusCode: normalizeStatusCode(rawStatus),
        hadTrailingSpace: rawStatus !== rawStatus.trim() && rawStatus.trim().length > 0,
      });
    }
    trackerMap.set(normCode, { rawCode, occupant, months });
  }

  // Parse Fire Equipment List rows (4..11)
  const warehouses: ParsedWarehouse[] = [];
  let listedTotal = 0;
  let pumpRawTotal = 0;
  let pumpDedupTotal = 0;

  for (let r = 4; r <= 11; r++) {
    const row = equipSheet.getRow(r);
    const rawCode = readCellString(row.getCell(1).value);
    const normCode = normalizeWarehouseCode(rawCode);
    if (!normCode) continue;
    const occupant = readCellString(row.getCell(2).value).trim();
    const pumpCell = row.getCell(3);
    const pumpNote = readCellNote(pumpCell);
    const tracker = trackerMap.get(normCode);

    const equipmentLines: ParsedWarehouse["equipmentLines"] = [];
    for (const def of EQUIPMENT_COLUMNS) {
      const rawVal = row.getCell(def.col).value;
      const text = readCellString(rawVal).trim();

      if (!text) {
        equipmentLines.push({
          typeCode: def.typeCode,
          typeName: def.typeName,
          presence: "NOT_SURVEYED",
          quantity: null,
          rawValue: "",
        });
      } else if (text.toLowerCase().includes("not available")) {
        equipmentLines.push({
          typeCode: def.typeCode,
          typeName: def.typeName,
          presence: "EXCLUDED_PRIVATE",
          quantity: null,
          rawValue: text,
        });
      } else {
        const num = Number(text);
        if (Number.isFinite(num) && num === 0) {
          equipmentLines.push({
            typeCode: def.typeCode,
            typeName: def.typeName,
            presence: "NONE",
            quantity: 0,
            rawValue: text,
          });
        } else if (Number.isFinite(num) && num > 0) {
          const qty = Math.round(num);
          equipmentLines.push({
            typeCode: def.typeCode,
            typeName: def.typeName,
            presence: "PRESENT",
            quantity: qty,
            rawValue: text,
          });
          listedTotal += qty;
          if (def.typeCode === "FIRE_PUMP") {
            pumpRawTotal += qty;
            // Workbook formula C13 excludes WH-02 (row 5) and WH-04 (row 7)
            if (normCode !== "WH-02" && normCode !== "WH-04") {
              pumpDedupTotal += qty;
            }
          }
        } else {
          equipmentLines.push({
            typeCode: def.typeCode,
            typeName: def.typeName,
            presence: "NOT_SURVEYED",
            quantity: null,
            rawValue: text,
          });
        }
      }
    }

    warehouses.push({
      code: normCode,
      rawCodeTracker: tracker?.rawCode ?? "",
      rawCodeEquipment: rawCode,
      occupantName: occupant || tracker?.occupant || normCode,
      pumpNote,
      equipmentLines,
      scheduleMonths: tracker?.months ?? [],
    });
  }

  // Parse Daily Visit and Issue Log rows
  const acceptedLogRows: ParsedLogEntry[] = [];
  const quarantinedLogRows: ParsedQuarantinedRow[] = [];

  for (let r = 4; r <= logSheet.rowCount; r++) {
    const row = logSheet.getRow(r);
    const srRaw = readCellString(row.getCell(1).value).trim();
    if (!srRaw) continue; // Skip trailing blank row (e.g. row 369)
    const srNo = Number.parseInt(srRaw, 10);
    const visitDate = readCellDate(row.getCell(2).value);
    const rawWh = readCellString(row.getCell(4).value);
    const normWh = normalizeWarehouseCode(rawWh);
    const equipmentName = readCellString(row.getCell(5).value).trim();
    const problemFound = readCellString(row.getCell(6).value).trim();
    const actionTaken = readCellString(row.getCell(7).value).trim();
    const partText = readCellString(row.getCell(8).value).trim();
    const rawBilling = readCellString(row.getCell(9).value).trim();
    const technicianRaw = readCellString(row.getCell(13).value).trim();

    if (!visitDate) {
      quarantinedLogRows.push({
        sheetName: "Daily Visit and Issue Log",
        rowNumber: r,
        sourceSrNo: Number.isFinite(srNo) ? srNo : null,
        reasonCode: "MISSING_VISIT_DATE",
        reason: "Undated placeholder row quarantined (never imported as work).",
        payload: {
          srNo: Number.isFinite(srNo) ? srNo : null,
          warehouse: rawWh.trim(),
          equipment: equipmentName,
          billingType: rawBilling,
          technician: technicianRaw || null,
        },
      });
      continue;
    }

    if (!normWh) {
      quarantinedLogRows.push({
        sheetName: "Daily Visit and Issue Log",
        rowNumber: r,
        sourceSrNo: Number.isFinite(srNo) ? srNo : null,
        reasonCode: "INVALID_WAREHOUSE_CODE",
        reason: `Unrecognised warehouse code "${rawWh}".`,
        payload: { srNo, warehouse: rawWh, equipment: equipmentName },
      });
      continue;
    }

    acceptedLogRows.push({
      rowNumber: r,
      srNo: Number.isFinite(srNo) ? srNo : r - 3,
      visitDate,
      warehouseCode: normWh,
      rawWarehouse: rawWh,
      equipmentName,
      problemFound,
      actionTaken,
      partText,
      billingTypeCode: normalizeBillingTypeCode(rawBilling),
      rawBillingType: rawBilling,
      technicianName: technicianRaw || null,
    });
  }

  // Parse Spare Parts and Price List (0 price items imported; report 17 partial + 33 empty)
  const sparePartNotices: ParsedSparePartNotice[] = [];
  if (spareSheet) {
    for (let r = 4; r <= 53; r++) {
      const row = spareSheet.getRow(r);
      const srRaw = readCellString(row.getCell(1).value).trim();
      const srNo = Number.parseInt(srRaw, 10) || r - 3;
      const category = readCellString(row.getCell(2).value).trim();
      const desc = readCellString(row.getCell(3).value).trim();
      const price = readCellString(row.getCell(5).value).trim();
      const billing = readCellString(row.getCell(6).value).trim();
      if (!category && !desc && !price && billing) {
        sparePartNotices.push({ rowNumber: r, srNo, billingType: billing, status: "PARTIAL_NO_PRICE" });
      } else if (!category && !desc && !price && !billing) {
        sparePartNotices.push({ rowNumber: r, srNo, billingType: "", status: "EMPTY" });
      }
    }
  }

  // Parse Data Validation Data dropdowns (non-contiguous columns A, F)
  const dropdownEquipmentNames: string[] = [];
  const dropdownTechnicians: string[] = [];
  if (dvSheet) {
    const seenEq = new Set<string>();
    for (let r = 2; r <= dvSheet.rowCount; r++) {
      const eqName = readCellString(dvSheet.getRow(r).getCell(1).value).trim();
      if (eqName) {
        const key = normalizeCatalogName(eqName);
        if (!seenEq.has(key)) {
          seenEq.add(key);
          dropdownEquipmentNames.push(eqName);
        }
      }
      const techName = readCellString(dvSheet.getRow(r).getCell(6).value).trim();
      if (techName && !dropdownTechnicians.includes(techName)) {
        dropdownTechnicians.push(techName);
      }
    }
  }

  const trueDoneCount = warehouses.reduce(
    (sum, w) => sum + w.scheduleMonths.filter((m) => m.statusCode === "DONE").length,
    0,
  );
  const scheduleSlotCount = warehouses.reduce((sum, w) => sum + w.scheduleMonths.length, 0);
  const extraChargeableLogCount = acceptedLogRows.filter((r) => r.billingTypeCode === "EXTRA_CHARGEABLE").length;
  const coveredLogCount = acceptedLogRows.filter((r) => r.billingTypeCode === "COVERED_AMC").length;
  const missingTechLogCount = acceptedLogRows.filter((r) => !r.technicianName).length;
  const sparePartsPartialCount = sparePartNotices.filter((s) => s.status === "PARTIAL_NO_PRICE").length;
  const sparePartsEmptyCount = sparePartNotices.filter((s) => s.status === "EMPTY").length;

  return {
    rawSiteName,
    siteName: "Orange City Logistic Park, Nagpur",
    vendorName,
    amcStartDate,
    amcEndDateAssumed,
    warehouses,
    acceptedLogRows,
    quarantinedLogRows,
    sparePartNotices,
    dropdownEquipmentNames,
    dropdownTechnicians,
    summary: {
      warehouseCount: warehouses.length,
      scheduleSlotCount,
      trueDoneCount,
      listedEquipmentTotal: listedTotal,
      deduplicatedEquipmentTotal: listedTotal - (pumpRawTotal - pumpDedupTotal),
      acceptedLogCount: acceptedLogRows.length,
      quarantinedLogCount: quarantinedLogRows.length,
      extraChargeableLogCount,
      coveredLogCount,
      missingTechLogCount,
      sparePartsPartialCount,
      sparePartsEmptyCount,
    },
  };
}
