import { describe, expect, it } from "vitest";
import { gridToRows, modelsToGrid, parseCsv, parseTsv, toCsv, isValidCredentialReference, matchesSearch } from "@/lib/sheet";

describe("sheet helpers", () => {
  it("exports keep numbering and never include a password column", () => {
    const grid = modelsToGrid([{ name: "MODELO 01", rows: [{ name: "Ana", username: "ana1", email: "a@x.com" }] }]);
    expect(grid[1]).toEqual(["Nº", "Nome", "Usuário", "E-mail"]);
    expect(grid[2]).toEqual(["01", "Ana", "ana1", "a@x.com"]);
    expect(grid.flat().join(" ").toLowerCase()).not.toContain("senha");
  });
  it("pasted rows drop numbering and the 4th (password) column", () => {
    const rows = gridToRows(parseTsv("01 - Ana\tana1\ta@x.com\tsegredo\n02 - Bia\tbia\tb@x.com"));
    expect(rows).toEqual([
      { name: "Ana", username: "ana1", email: "a@x.com" },
      { name: "Bia", username: "bia", email: "b@x.com" },
    ]);
  });
  it("csv parsing handles quotes and semicolons", () => {
    expect(parseCsv('Nome;Usuário\n"A; B";x')).toEqual([["Nome", "Usuário"], ["A; B", "x"]]);
  });
  it("csv export neutralises formulas", () => {
    expect(toCsv([["=1+1"]])).toBe("'=1+1");
  });
  it("credential references accept only safe schemes", () => {
    expect(isValidCredentialReference("https://vault.bitwarden.com/#/vault?itemId=1")).toBe(true);
    expect(isValidCredentialReference("javascript:alert(1)")).toBe(false);
  });
  it("search matches model name, name, username and email", () => {
    const r = { name: "Ana", username: "ana1", email: "a@x.com" };
    expect(matchesSearch("MODELO 03", r, "modelo 03")).toBe(true);
    expect(matchesSearch("M", r, "a@x")).toBe(true);
    expect(matchesSearch("M", r, "zzz")).toBe(false);
  });
});
