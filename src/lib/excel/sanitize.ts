import type { Cell, CellValue } from "exceljs";

/**
 * Prevent Excel formula injection when exporting user-controlled strings.
 */
export function sanitizeExcelText(value: string | null | undefined): string {
  if (!value) return "";
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

/**
 * Normalise warehouse codes like "WH 01", "WH - 01", "wh-1", "WH-01" -> "WH-01".
 */
export function normalizeWarehouseCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase();
  const match = cleaned.match(/^WH\s*-?\s*(\d{1,2})$/);
  if (!match || !match[1]) return null;
  return `WH-${match[1].padStart(2, "0")}`;
}

/**
 * Normalise catalog/equipment names for case- and whitespace-insensitive uniqueness.
 */
export function normalizeCatalogName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

export function slugifyCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Safely extract plain text from any ExcelJS cell value (including rich text & formula results).
 */
export function readCellString(value: CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text ?? "").join("");
    }
    if ("result" in value) {
      return readCellString(value.result as CellValue);
    }
    if ("text" in value && typeof value.text === "string") {
      return value.text;
    }
  }
  return "";
}

/**
 * Extract plain text from an ExcelJS cell comment/note (handles string or rich-text object).
 */
export function readCellNote(cell: Cell): string | null {
  const note = cell.note;
  if (!note) return null;
  if (typeof note === "string") return note.trim() || null;
  if (typeof note === "object" && "texts" in note && Array.isArray(note.texts)) {
    const joined = note.texts.map((t) => t.text ?? "").join("").trim();
    return joined || null;
  }
  return null;
}

/**
 * Parse a cell value as a Date (YYYY-MM-DD UTC) or return null if blank/invalid.
 */
export function readCellDate(value: CellValue): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
    }
  }
  return null;
}

export function normalizeStatusCode(raw: string): "DONE" | "PENDING" | "SCHEDULED" | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  if (trimmed === "done") return "DONE";
  if (trimmed === "pending") return "PENDING";
  if (trimmed === "schedule" || trimmed === "scheduled") return "SCHEDULED";
  return null;
}

export function normalizeBillingTypeCode(raw: string): "COVERED_AMC" | "EXTRA_CHARGEABLE" {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.includes("chargeable") || trimmed.includes("extra")) {
    return "EXTRA_CHARGEABLE";
  }
  return "COVERED_AMC";
}
