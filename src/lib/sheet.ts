// Pure helpers for SPAM MODELOS: numbering, TSV/CSV parsing and export rows.
// Passwords are never stored here; exports and bulk copies carry only name, username and email.

export type SheetField = "name" | "username" | "email";
export const SHEET_FIELDS: SheetField[] = ["name", "username", "email"];
export const SHEET_HEADERS = ["Nº", "Nome", "Usuário", "E-mail"];

export interface SheetRow {
  name: string;
  username: string;
  email: string;
}
export interface SheetModel {
  name: string;
  rows: SheetRow[];
}

export const MAX_LEN: Record<SheetField, number> = { name: 255, username: 255, email: 320 };

export function rowNumber(index: number): string {
  return String(index + 1).padStart(2, "0");
}

/** Strips control characters and clamps length before a value is sent to the database. */
export function sanitizeCell(value: string, field: SheetField): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").slice(0, MAX_LEN[field]);
}

const ALLOWED_REF = /^(https:\/\/|bitwarden:\/\/|onepassword:\/\/|otpauth:\/\/)/i;
export function isValidCredentialReference(value: string): boolean {
  return value === "" || (value.length <= 2048 && ALLOWED_REF.test(value));
}

/** Parses tab-separated text (as copied from Excel/Sheets) into a grid. */
export function parseTsv(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
  return lines.map((l) => l.split("\t"));
}

/** Parses CSV with quotes; auto-detects ; or , delimiters. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/\r\n?/g, "\n");
  const firstLine = src.split("\n")[0] ?? "";
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Converts imported grid rows to sheet rows, dropping a header row and any "01 - " numbering and any 4th (password) column. */
export function gridToRows(grid: string[][]): SheetRow[] {
  let g = grid.filter((r) => r.some((c) => c.trim() !== ""));
  const first = g[0]?.map((c) => c.trim().toLowerCase()) ?? [];
  const hasNumberCol = first[0] === "nº" || first[0] === "n" || first[0] === "#";
  if (first.includes("nome") || first.includes("e-mail") || first.includes("email")) g = g.slice(1);
  return g.map((r) => {
    let cells = r;
    if (hasNumberCol || /^\d{1,4}$/.test((r[0] ?? "").trim())) cells = r.slice(1);
    const name = (cells[0] ?? "").replace(/^\s*\d{1,4}\s*-\s*/, "").trim();
    return {
      name: sanitizeCell(name, "name"),
      username: sanitizeCell((cells[1] ?? "").trim(), "username"),
      email: sanitizeCell((cells[2] ?? "").trim(), "email"),
    };
  });
}

export function modelToGrid(model: SheetModel, withTitle: boolean): string[][] {
  const out: string[][] = [];
  if (withTitle) out.push([model.name]);
  out.push(SHEET_HEADERS);
  model.rows.forEach((r, i) => out.push([rowNumber(i), r.name, r.username, r.email]));
  return out;
}

export function modelsToGrid(models: SheetModel[]): string[][] {
  const out: string[][] = [];
  models.forEach((m, i) => {
    if (i > 0) out.push([]);
    out.push(...modelToGrid(m, true));
  });
  return out;
}

export function toTsv(grid: string[][]): string {
  return grid.map((r) => r.map((c) => c.replace(/[\t\n]/g, " ")).join("\t")).join("\n");
}

function csvCell(c: string): string {
  // Neutralise spreadsheet formula injection.
  const safe = /^[=+\-@]/.test(c) ? `'${c}` : c;
  return /[",;\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
export function toCsv(grid: string[][]): string {
  return grid.map((r) => r.map(csvCell).join(",")).join("\n");
}

/** Copy of a model's structure: title, header and numbered empty rows. */
export function structureTsv(model: SheetModel): string {
  return toTsv(modelToGrid({ name: model.name, rows: model.rows.map(() => ({ name: "", username: "", email: "" })) }, true));
}

export function matchesSearch(modelName: string, row: SheetRow, q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return [modelName, row.name, row.username, row.email].some((v) => v.toLowerCase().includes(s));
}
