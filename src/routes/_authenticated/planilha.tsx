import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { loadSheet, useSheet, type Model } from "@/hooks/use-sheet";
import { exportModels, type ExportFormat } from "@/lib/export";
import { gridToRows, isValidCredentialReference, matchesSearch, modelsToGrid, parseCsv, parseTsv, rowNumber, structureTsv, toTsv, SHEET_FIELDS } from "@/lib/sheet";
import { toast } from "sonner";

const sheetQuery = queryOptions({ queryKey: ["sheet"], queryFn: loadSheet, staleTime: Infinity });

export const Route = createFileRoute("/_authenticated/planilha")({
  loader: ({ context }) => context.queryClient.ensureQueryData(sheetQuery),
  head: () => ({
    meta: [
      { title: "Planilha — SPAM MODELOS" },
      { name: "description", content: "Área privada." },
      { property: "og:title", content: "Planilha — SPAM MODELOS" },
      { property: "og:description", content: "Área privada." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: () => <p className="p-6">Erro ao carregar os dados. Atualize a página.</p>,
  notFoundComponent: () => <p className="p-6">Não encontrado.</p>,
  component: Page,
});

const btn = "border border-border px-2 py-1 text-xs hover:bg-accent disabled:opacity-50";
const toSheet = (m: Model) => ({ name: m.name, rows: m.accounts });
const copy = async (t: string, msg: string) => {
  try { await navigator.clipboard.writeText(t); toast.success(msg); } catch { toast.error("Não foi possível copiar."); }
};

function ExportSelect({ onPick, label }: { onPick: (f: ExportFormat) => void; label: string }) {
  return (
    <select aria-label={label} className={`${btn} bg-background`} value="" onChange={(e) => { if (e.target.value) onPick(e.target.value as ExportFormat); }}>
      <option value="">{label}</option>
      <option value="csv">CSV</option>
      <option value="xlsx">Excel (.xlsx)</option>
      <option value="tsv">Texto (tabulações)</option>
    </select>
  );
}

function Page() {
  const { data } = useSuspenseQuery(sheetQuery);
  const s = useSheet(data);
  const [q, setQ] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const navigate = useNavigate();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const importTarget = useRef<string | null>(null);

  const visible = useMemo(
    () => s.models.map((m) => ({ m, rows: m.accounts.map((a, i) => ({ a, i })).filter(({ a }) => matchesSearch(m.name, a, q)) })).filter((x) => !q || x.rows.length),
    [s.models, q],
  );

  async function signOut() {
    if (s.hasPending() && !confirm("Há alterações não salvas. Sair mesmo assim?")) return;
    await qc.cancelQueries(); qc.clear(); await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  function focusCell(mid: string, r: number, c: number) {
    document.querySelector<HTMLInputElement>(`[data-cell="${mid}:${r}:${c}"]`)?.focus();
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>, mid: string, r: number, c: number) {
    const el = e.currentTarget;
    if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); focusCell(mid, r + 1, c); }
    else if (e.key === "ArrowUp") { e.preventDefault(); focusCell(mid, r - 1, c); }
    else if (e.key === "ArrowRight" && el.selectionStart === el.value.length) { e.preventDefault(); focusCell(mid, r, c + 1); }
    else if (e.key === "ArrowLeft" && el.selectionStart === 0) { e.preventDefault(); focusCell(mid, r, c - 1); }
  }

  async function fill(m: Model, startRow: number, startCol: number, grid: string[][]) {
    const need = startRow + grid.length - m.accounts.length;
    const added = need > 0 ? await s.addRows(m.id, need) : [];
    const accounts = [...m.accounts, ...added];
    grid.forEach((cells, i) => cells.forEach((v, j) => {
      const f = SHEET_FIELDS[startCol + j]; const acc = accounts[startRow + i];
      if (f && acc) s.editCell(acc.id, f, f === "name" ? v.replace(/^\s*\d{1,4}\s*-\s*/, "").trim() : v.trim());
    }));
  }
  function onPaste(e: ClipboardEvent<HTMLInputElement>, m: Model, r: number, c: number) {
    const t = e.clipboardData.getData("text/plain");
    if (!/[\t\n]/.test(t.replace(/\n$/, ""))) return;
    e.preventDefault();
    void fill(m, r, c, parseTsv(t));
  }
  async function onImportFile(file: File) {
    const m = s.models.find((x) => x.id === importTarget.current);
    if (!m || file.size > 2_000_000) { toast.error("Arquivo inválido ou muito grande."); return; }
    const text = await file.text();
    const rows = gridToRows(text.includes("\t") ? parseTsv(text) : parseCsv(text));
    let start = m.accounts.length;
    while (start > 0 && !m.accounts[start - 1]?.name && !m.accounts[start - 1]?.username && !m.accounts[start - 1]?.email) start--;
    await fill(m, start, 0, rows.map((r) => [r.name, r.username, r.email]));
    toast.success(`${rows.length} linha(s) importada(s) em ${m.name}.`);
  }

  const statusText = { idle: "", saving: "Salvando...", saved: "Salvo.", error: "Erro ao salvar." }[s.status];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-border bg-background px-3 py-2">
        <h1 className="mr-2 font-mono text-lg font-bold tracking-widest">SPAM MODELOS</h1>
        <input type="search" placeholder="Pesquisar nome, usuário, e-mail ou modelo" aria-label="Pesquisar" value={q} onChange={(e) => setQ(e.target.value)}
          className="min-w-0 flex-1 border border-border bg-background px-2 py-1 font-mono text-sm outline-hidden focus:border-ring" />
        <button className={btn} onClick={() => { const n = prompt("Nome do novo modelo:", `MODELO ${String(s.models.length + 1).padStart(2, "0")}`); if (n) void s.createModel(n); }}>Novo modelo</button>
        <button className={btn} onClick={() => copy(toTsv(modelsToGrid(s.models.map(toSheet))), "Todos os modelos copiados (sem senhas).")}>Copiar todos</button>
        <ExportSelect label="Exportar" onPick={(f) => void exportModels(s.models.map(toSheet), f)} />
        <button className={btn} onClick={signOut}>Sair</button>
        <span role="status" className={`ml-1 text-xs ${s.status === "error" ? "text-destructive" : "text-muted-foreground"}`}>
          {statusText}{s.status === "error" && <button className="ml-2 underline" onClick={() => void s.retry()}>Tentar novamente</button>}
        </span>
      </header>
      <input ref={fileRef} type="file" accept=".csv,.tsv,.txt" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onImportFile(f); e.target.value = ""; }} />
      <main className="space-y-6 p-3">
        {q && visible.length === 0 && <p className="text-sm text-muted-foreground">Nenhum registro encontrado.</p>}
        {visible.map(({ m, rows }, idx) => {
          const isCollapsed = collapsed.has(m.id) && !q;
          return (
            <section key={m.id} aria-label={m.name}>
              <div className="flex flex-wrap items-center gap-1 border border-b-0 border-border px-2 py-1">
                <button className={btn} aria-label={isCollapsed ? "Expandir" : "Recolher"} onClick={() => setCollapsed((c) => { const n = new Set(c); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; })}>{isCollapsed ? "▸" : "▾"}</button>
                <input key={m.name} defaultValue={m.name} aria-label="Nome do modelo" maxLength={80}
                  onBlur={(e) => e.target.value.trim() && e.target.value !== m.name && void s.renameModel(m.id, e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  className="min-w-0 flex-1 bg-transparent font-mono text-base font-bold tracking-wider outline-hidden focus:bg-cell-focus" />
                <button className={btn} disabled={idx === 0 || !!q} onClick={() => void s.moveModel(m.id, -1)} aria-label="Mover para cima">↑</button>
                <button className={btn} disabled={idx === visible.length - 1 || !!q} onClick={() => void s.moveModel(m.id, 1)} aria-label="Mover para baixo">↓</button>
                <button className={btn} onClick={() => void s.addRows(m.id, 1)}>+ Linha</button>
                <button className={btn} onClick={() => void s.createModel(`${m.name} (cópia)`, m.accounts.length)}>Duplicar estrutura</button>
                <button className={btn} onClick={() => copy(structureTsv(toSheet(m)), "Estrutura copiada.")}>Copiar estrutura</button>
                <button className={btn} onClick={() => copy(toTsv(modelsToGrid([toSheet(m)])), "Modelo copiado (sem senhas).")}>Copiar</button>
                <button className={btn} onClick={() => { importTarget.current = m.id; fileRef.current?.click(); }}>Importar</button>
                <ExportSelect label="Exportar modelo" onPick={(f) => void exportModels([toSheet(m)], f, m.name)} />
                <button className={`${btn} text-destructive`} onClick={() => confirm(`Excluir ${m.name} e todas as suas linhas?`) && void s.deleteModel(m.id)}>Excluir</button>
              </div>
              {!isCollapsed && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] table-fixed border-collapse font-mono text-sm">
                    <thead><tr>{["Nome", "Usuário", "E-mail", "Senha"].map((h) => <th key={h} className="border border-border px-2 py-1 text-left font-semibold">{h}</th>)}<th className="w-16 border border-border" /></tr></thead>
                    <tbody>
                      {rows.map(({ a, i }) => (
                        <tr key={a.id}>
                          {SHEET_FIELDS.map((f, c) => (
                            <td key={f} className="border border-border p-0">
                              <div className="flex items-center">
                                {c === 0 && <span className="select-none pl-2 text-muted-foreground">{rowNumber(i)} -</span>}
                                <input data-cell={`${m.id}:${i}:${c}`} value={a[f]} aria-label={`${f} linha ${i + 1} ${m.name}`}
                                  onChange={(e) => s.editCell(a.id, f, e.target.value)} onKeyDown={(e) => onKey(e, m.id, i, c)} onPaste={(e) => onPaste(e, m, i, c)}
                                  className="w-full min-w-0 bg-transparent px-2 py-1 outline-hidden focus:bg-cell-focus" />
                              </div>
                            </td>
                          ))}
                          <td className="border border-border px-2 py-1">
                            <div className="flex items-center gap-2">
                              <span aria-label="Senha protegida" className="flex-1 select-none text-muted-foreground">••••••••</span>
                              {a.credential_reference && <a href={a.credential_reference} target="_blank" rel="noopener noreferrer" className="text-xs underline" title="Abrir no gerenciador de senhas">abrir</a>}
                              <button className="text-xs text-muted-foreground hover:text-foreground" title="Definir link do gerenciador de senhas" onClick={() => {
                                const v = prompt("Link do item no gerenciador de senhas (https://, bitwarden://, onepassword://). Não cole a senha.", a.credential_reference);
                                if (v === null) return;
                                if (!isValidCredentialReference(v.trim())) { toast.error("Link inválido."); return; }
                                s.editCell(a.id, "credential_reference", v);
                              }}>🔑</button>
                            </div>
                          </td>
                          <td className="border border-border text-center">
                            <button className="text-xs" title="Copiar linha" onClick={() => copy([rowNumber(i), a.name, a.username, a.email].join("\t"), "Linha copiada.")}>⧉</button>
                            <button className="ml-2 text-xs text-destructive" title="Excluir linha" onClick={() => confirm(`Excluir a linha ${rowNumber(i)} de ${m.name}?`) && void s.deleteRow(a.id)}>✕</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
      </main>
    </div>
  );
}
