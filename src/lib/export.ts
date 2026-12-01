import { modelsToGrid, toCsv, toTsv, type SheetModel } from "./sheet";

export type ExportFormat = "csv" | "xlsx" | "tsv";

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slug(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "modelo";
}

/** Exports only name, username and email with row numbers. Passwords and credential references are never included. */
export async function exportModels(models: SheetModel[], format: ExportFormat, baseName?: string) {
  const grid = modelsToGrid(models);
  const date = new Date().toISOString().slice(0, 10);
  const name = `spam-modelos-${baseName ? slug(baseName) : "todos"}-${date}`;
  if (format === "csv") return download(new Blob(["\uFEFF" + toCsv(grid)], { type: "text/csv;charset=utf-8" }), `${name}.csv`);
  if (format === "tsv") return download(new Blob([toTsv(grid)], { type: "text/tab-separated-values;charset=utf-8" }), `${name}.tsv`);
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const data = grid.map((r) => r.map((value) => ({ value, type: String })));
  await writeXlsxFile(data).toFile(`${name}.xlsx`);
}
