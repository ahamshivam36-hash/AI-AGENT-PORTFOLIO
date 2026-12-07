import path from "node:path";
import { Readable } from "node:stream";
import { Workbook, type CellValue, type Worksheet } from "exceljs-community";
import { sanitizeCellText } from "../shared/format.js";
import { MAX_FILE_BYTES, MAX_ROWS } from "../shared/schema.js";

export interface RawSpreadsheetRow {
  rowNumber: number;
  cellsByHeader: Record<string, unknown>;
}

export interface ParsedSheetSuccess {
  ok: true;
  filename: string;
  fileFormat: "xlsx" | "csv";
  byteSize: number;
  sheetName: string;
  headers: string[];
  rawRows: RawSpreadsheetRow[];
}

export interface ParsedSheetError {
  ok: false;
  filename: string;
  fileFormat: "xlsx" | "csv";
  byteSize: number;
  sheetName: string;
  headers: string[];
  rowCount: number;
  errorCode: "WRONG_FILE_TYPE" | "FILE_TOO_LARGE" | "EMPTY_SHEET" | "PARSE_ERROR";
  errorMessage: string;
}

export type ParsedSheetResult = ParsedSheetSuccess | ParsedSheetError;

function detectFileFormat(filename: string): "xlsx" | "csv" | null {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".xlsx") return "xlsx";
  if (ext === ".csv") return "csv";
  return null;
}

function hasZipSignature(buffer: Buffer): boolean {
  return (
    buffer.byteLength >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07)
  );
}

function looksBinaryForCsv(buffer: Buffer): boolean {
  if (hasZipSignature(buffer)) return true;
  const sampleLen = Math.min(buffer.byteLength, 512);
  const head = buffer.subarray(0, sampleLen);
  if (head.subarray(0, 4).toString("ascii") === "%PDF") return true;
  if (
    sampleLen >= 4 &&
    head[0] === 0x89 &&
    head[1] === 0x50 &&
    head[2] === 0x4e &&
    head[3] === 0x47
  ) {
    return true;
  }
  for (let i = 0; i < head.length; i += 1) {
    if (head[i] === 0x00) {
      return true;
    }
  }
  return false;
}

function stripUtf8Bom(buffer: Buffer): Buffer {
  if (
    buffer.byteLength >= 3 &&
    buffer[0] === 0xef &&
    buffer[1] === 0xbb &&
    buffer[2] === 0xbf
  ) {
    return buffer.subarray(3);
  }
  return buffer;
}

export function unwrapExcelCellValue(value: CellValue | undefined): unknown {
  if (value === null || value === undefined) {
    return "";
  }
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === "object") {
    if ("error" in value) {
      return "";
    }
    if ("result" in value) {
      return value.result ?? "";
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join("");
    }
    if ("text" in value && typeof value.text === "string") {
      return value.text;
    }
    if ("hyperlink" in value && "text" in value) {
      return String(value.text ?? "");
    }
  }
  return value;
}

function isBlankCell(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (val instanceof Date) return false;
  if (typeof val === "number") return Number.isNaN(val);
  return String(val).trim().length === 0;
}

function extractWorksheetData(worksheet: Worksheet): {
  headers: string[];
  rawRows: RawSpreadsheetRow[];
} {
  if (worksheet.rowCount === 0) {
    return { headers: [], rawRows: [] };
  }

  const headerRow = worksheet.getRow(1);
  const maxCol = Math.max(headerRow.cellCount, worksheet.columnCount, 0);
  const colToHeader = new Map<number, string>();
  const rawHeaders: Array<{ col: number; text: string }> = [];

  for (let c = 1; c <= maxCol; c += 1) {
    const rawVal = unwrapExcelCellValue(headerRow.getCell(c).value);
    const cleaned = sanitizeCellText(rawVal, 80);
    if (cleaned.length > 0) {
      rawHeaders.push({ col: c, text: cleaned });
      colToHeader.set(c, cleaned);
    }
  }

  if (rawHeaders.length === 0) {
    return { headers: [], rawRows: [] };
  }

  const headers = rawHeaders.map((h) => h.text);
  const rawRows: RawSpreadsheetRow[] = [];
  const lastRow = Math.min(worksheet.rowCount, MAX_ROWS + 1);

  for (let r = 2; r <= lastRow; r += 1) {
    const row = worksheet.getRow(r);
    const cellsByHeader: Record<string, unknown> = {};
    let rowHasValue = false;

    for (const [colIdx, headerName] of colToHeader.entries()) {
      const val = unwrapExcelCellValue(row.getCell(colIdx).value);
      if (!isBlankCell(val)) {
        rowHasValue = true;
      }
      if (!(headerName in cellsByHeader)) {
        cellsByHeader[headerName] = val;
      }
    }

    if (rowHasValue) {
      rawRows.push({ rowNumber: r, cellsByHeader });
    }
  }

  return { headers, rawRows };
}

export async function parseSpreadsheetBuffer(
  buffer: Buffer,
  filename: string
): Promise<ParsedSheetResult> {
  const safeName = sanitizeCellText(filename || "upload", 120) || "upload";
  const byteSize = buffer.byteLength;
  const detectedFormat = detectFileFormat(safeName);

  if (byteSize > MAX_FILE_BYTES) {
    return {
      ok: false,
      filename: safeName,
      fileFormat: detectedFormat ?? "xlsx",
      byteSize,
      sheetName: "",
      headers: [],
      rowCount: 0,
      errorCode: "FILE_TOO_LARGE",
      errorMessage: `File exceeds the ${(MAX_FILE_BYTES / (1024 * 1024)).toFixed(0)} MB upload limit.`,
    };
  }

  if (!detectedFormat) {
    return {
      ok: false,
      filename: safeName,
      fileFormat: "xlsx",
      byteSize,
      sheetName: "",
      headers: [],
      rowCount: 0,
      errorCode: "WRONG_FILE_TYPE",
      errorMessage:
        "Unsupported file extension. Please upload an .xlsx or .csv spreadsheet.",
    };
  }

  if (byteSize === 0) {
    return {
      ok: false,
      filename: safeName,
      fileFormat: detectedFormat,
      byteSize,
      sheetName: "",
      headers: [],
      rowCount: 0,
      errorCode: "EMPTY_SHEET",
      errorMessage: "The uploaded spreadsheet file is empty (0 bytes).",
    };
  }

  if (detectedFormat === "xlsx" && !hasZipSignature(buffer)) {
    return {
      ok: false,
      filename: safeName,
      fileFormat: "xlsx",
      byteSize,
      sheetName: "",
      headers: [],
      rowCount: 0,
      errorCode: "WRONG_FILE_TYPE",
      errorMessage:
        "File has an .xlsx extension but is not a valid OOXML workbook archive.",
    };
  }

  if (detectedFormat === "csv" && looksBinaryForCsv(buffer)) {
    return {
      ok: false,
      filename: safeName,
      fileFormat: "csv",
      byteSize,
      sheetName: "",
      headers: [],
      rowCount: 0,
      errorCode: "WRONG_FILE_TYPE",
      errorMessage:
        "File has a .csv extension but appears to contain binary or non-CSV data.",
    };
  }

  try {
    const workbook = new Workbook();
    let worksheet: Worksheet | undefined;

    if (detectedFormat === "xlsx") {
      await workbook.xlsx.load(
        buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]
      );
      worksheet = workbook.worksheets[0];
    } else {
      const cleanCsv = stripUtf8Bom(buffer);
      if (cleanCsv.toString("utf8").trim().length === 0) {
        return {
          ok: false,
          filename: safeName,
          fileFormat: "csv",
          byteSize,
          sheetName: "CSV",
          headers: [],
          rowCount: 0,
          errorCode: "EMPTY_SHEET",
          errorMessage: "The CSV spreadsheet contains no rows or headers.",
        };
      }
      worksheet = await workbook.csv.read(Readable.from(cleanCsv), {
        dateFormats: [],
        map: (value) =>
          value === null || value === undefined ? "" : String(value),
      });
    }

    if (!worksheet) {
      return {
        ok: false,
        filename: safeName,
        fileFormat: detectedFormat,
        byteSize,
        sheetName: "",
        headers: [],
        rowCount: 0,
        errorCode: "EMPTY_SHEET",
        errorMessage: "Workbook contains no worksheets.",
      };
    }

    const { headers, rawRows } = extractWorksheetData(worksheet);
    const sheetName =
      sanitizeCellText(worksheet.name || (detectedFormat === "csv" ? "CSV" : "Sheet1"), 60) ||
      "Sheet1";

    if (headers.length === 0) {
      return {
        ok: false,
        filename: safeName,
        fileFormat: detectedFormat,
        byteSize,
        sheetName,
        headers: [],
        rowCount: 0,
        errorCode: "EMPTY_SHEET",
        errorMessage: "Spreadsheet has no header row or task data.",
      };
    }

    return {
      ok: true,
      filename: safeName,
      fileFormat: detectedFormat,
      byteSize,
      sheetName,
      headers,
      rawRows,
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Unknown parsing failure";
    return {
      ok: false,
      filename: safeName,
      fileFormat: detectedFormat,
      byteSize,
      sheetName: "",
      headers: [],
      rowCount: 0,
      errorCode: "PARSE_ERROR",
      errorMessage: `Unable to read spreadsheet: ${sanitizeCellText(detail, 140)}`,
    };
  }
}
