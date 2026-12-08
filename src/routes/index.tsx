import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { useMemo, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { loadSheet, useSheet, type Model } from "@/hooks/use-sheet";
import { matchesSearch, modelsToGrid, parseTsv, rowNumber, toTsv, SHEET_FIELDS } from "@/lib/sheet";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";

const sheetQuery = queryOptions({ queryKey: ["sheet"], queryFn: loadSheet, staleTime: Infinity });

export const Route = createFileRoute("/")({
  ssr: false,
  loader: ({ context }) => context.queryClient.ensureQueryData(sheetQuery),
  head: () => ({
    meta: [
      { title: "SPAM MODELOS" },
      { name: "description", content: "Área privada." },
      { property: "og:title", content: "SPAM MODELOS" },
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

function Page() {
  const { data } = useSuspenseQuery(sheetQuery);
  const s = useSheet(data);
  const [q, setQ] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const visible = useMemo(
    () => s.models.map((m) => ({ m, rows: m.accounts.map((a, i) => ({ a, i })).filter(({ a }) => matchesSearch(m.name, a, q)) })).filter((x) => !q || x.rows.length),
    [s.models, q],
  );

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
  const statusText = { idle: "", saving: "Salvando...", saved: "Salvo.", error: "Erro ao salvar." }[s.status];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-border bg-background px-3 py-2">
        <h1 className="mr-2 font-mono text-lg font-bold tracking-widest">SPAM MODELOS</h1>
        <input type="search" placeholder="Pesquisar nome, usuário, e-mail ou modelo" aria-label="Pesquisar" value={q} onChange={(e) => setQ(e.target.value)}
          className="min-w-0 flex-1 border border-border bg-background px-2 py-1 font-mono text-sm outline-hidden focus:border-ring" />
        <button className={btn} onClick={() => { const n = prompt("Nome do novo modelo:", `MODELO ${String(s.models.length + 1).padStart(2, "0")}`); if (n) void s.createModel(n); }}>Novo modelo</button>
        <span role="status" className={`ml-1 text-xs ${s.status === "error" ? "text-destructive" : "text-muted-foreground"}`}>
          {statusText}{s.status === "error" && <button className="ml-2 underline" onClick={() => void s.retry()}>Tentar novamente</button>}
        </span>
      </header>
      <main className="space-y-6 p-3">
        {q && visible.length === 0 && <p className="text-sm text-muted-foreground">Nenhum registro encontrado.</p>}
        {visible.map(({ m, rows }) => {
          const isCollapsed = collapsed.has(m.id) && !q;
          return (
            <section key={m.id} aria-label={m.name}>
              <div className="flex flex-wrap items-center gap-1 border border-b-0 border-border px-2 py-1">
                <button className={btn} aria-label={isCollapsed ? "Expandir" : "Recolher"} onClick={() => setCollapsed((c) => { const n = new Set(c); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; })}>{isCollapsed ? "▸" : "▾"}</button>
                <input key={m.name} defaultValue={m.name} aria-label="Nome do modelo" maxLength={80}
                  onBlur={(e) => e.target.value.trim() && e.target.value !== m.name && void s.renameModel(m.id, e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  className="min-w-0 flex-1 bg-transparent font-mono text-base font-bold tracking-wider outline-hidden focus:bg-cell-focus" />
                <button className={btn} onClick={() => copy(toTsv(modelsToGrid([toSheet(m)])), "Modelo copiado (sem senhas).")}>Copiar</button>
                <select aria-label="Excluir" value="" className={`${btn} bg-background text-destructive`} onChange={(e) => {
                  const v = e.target.value; if (!v) return;
                  const clear = (a: Model["accounts"][number]) => (["name", "username", "email", "password"] as const).forEach((f) => a[f] && s.editCell(a.id, f, ""));
                  if (v === "__model") { if (confirm(`Apagar todo o conteúdo de ${m.name}? As linhas e a estrutura serão mantidas.`)) m.accounts.forEach(clear); return; }
                  const i = m.accounts.findIndex((x) => x.id === v); const acc = m.accounts[i];
                  if (acc && confirm(`Apagar o conteúdo da linha ${rowNumber(i)} de ${m.name}?`)) clear(acc);
                }}>
                  <option value="">Excluir</option>
                  <option value="__model">Modelo inteiro</option>
                  {m.accounts.map((a, i) => <option key={a.id} value={a.id}>Linha {rowNumber(i)}{a.name ? ` - ${a.name}` : ""}</option>)}
                </select>
              </div>
              {!isCollapsed && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1450px] table-fixed border-collapse font-mono text-sm">
                    <colgroup><col /><col /><col /><col /><col className="w-48" /><col className="w-44" /><col className="w-40" /><col className="w-44" /></colgroup>
                    <thead><tr>{["Nome", "Usuário", "E-mail", "Senha", "Pronta pra conectar", "Conexão", "Rodando", "Conta validada"].map((h) => <th key={h} className="border border-border px-2 py-1 text-left font-semibold">{h}</th>)}</tr></thead>
                    <tbody>
                      {rows.map(({ a, i }) => (
                        <tr key={a.id}>
                          {SHEET_FIELDS.map((f, c) => (
                            <td key={f} className="border border-border p-0">
                              <div className="flex items-center">
                                {c === 0 && <span className="select-none pl-2 text-muted-foreground">{rowNumber(i)} -</span>}
                                <input data-cell={`${m.id}:${i}:${c}`} value={a[f]} aria-label={`${({ name: "Nome", username: "Usuário", email: "E-mail" } as const)[f]} linha ${i + 1} ${m.name}`}
                                  onChange={(e) => s.editCell(a.id, f, e.target.value)} onKeyDown={(e) => onKey(e, m.id, i, c)} onPaste={(e) => onPaste(e, m, i, c)}
                                  className="w-full min-w-0 bg-transparent px-2 py-1 outline-hidden focus:bg-cell-focus" />
                                {a[f] && <button tabIndex={-1} className="shrink-0 px-1.5 text-xs text-muted-foreground hover:text-foreground" title="Copiar" aria-label={`Copiar ${f} linha ${i + 1}`} onClick={() => copy(a[f], "Copiado.")}>⧉</button>}
                              </div>
                            </td>
                          ))}
                          <td className="border border-border p-0">
                            <div className="flex items-center">
                              <input value={a.password} aria-label={`Senha linha ${i + 1} ${m.name}`} onChange={(e) => s.editCell(a.id, "password", e.target.value)}
                                className="w-full min-w-0 bg-transparent px-2 py-1 outline-hidden focus:bg-cell-focus" />
                              {a.password && <button tabIndex={-1} className="shrink-0 px-1.5 text-xs text-muted-foreground hover:text-foreground" title="Copiar" aria-label={`Copiar senha linha ${i + 1}`} onClick={() => copy(a.password, "Copiado.")}>⧉</button>}
                            </div>
                          </td>
                           <td className="border border-border px-2 py-1">
                             <label className={`flex cursor-pointer items-center gap-2 whitespace-nowrap ${a.ready ? "text-success" : "text-destructive"}`}>
                               <Checkbox checked={a.ready} onCheckedChange={(checked) => s.setFlag(a.id, "ready", checked === true)}
                                 aria-label={`Pronta pra conectar linha ${i + 1} ${m.name}`}
                                 className="border-current data-[state=checked]:bg-success data-[state=checked]:text-background" />
                               <span>{a.ready ? "Pronta" : "Não pronta"}</span>
                             </label>
                           </td>
                           <td className="border border-border px-2 py-1">
                             <label className={`flex cursor-pointer items-center gap-2 whitespace-nowrap ${a.connected ? "text-success" : "text-destructive"}`}>
                               <Checkbox checked={a.connected} onCheckedChange={(checked) => s.setConnected(a.id, checked === true)}
                                 aria-label={`Conexão linha ${i + 1} ${m.name}`}
                                 className="border-current data-[state=checked]:bg-success data-[state=checked]:text-background" />
                               <span>{a.connected ? "Conectada" : "Não conectada"}</span>
                             </label>
                           </td>
                            <td className="border border-border px-2 py-1">
                              <label className={`flex cursor-pointer items-center gap-2 whitespace-nowrap ${a.running ? "text-success" : "text-destructive"}`}>
                                <Checkbox checked={a.running} onCheckedChange={(checked) => s.setRunning(a.id, checked === true)}
                                  aria-label={`Rodando linha ${i + 1} ${m.name}`}
                                  className="border-current data-[state=checked]:bg-success data-[state=checked]:text-background" />
                                <span>{a.running ? "No ar" : "Fora do ar"}</span>
                              </label>
                            </td>
                           <td className="border border-border px-2 py-1">
                             <label className={`flex cursor-pointer items-center gap-2 whitespace-nowrap ${a.validated ? "text-success" : "text-destructive"}`}>
                               <Checkbox checked={a.validated} onCheckedChange={(checked) => s.setFlag(a.id, "validated", checked === true)}
                                 aria-label={`Conta validada linha ${i + 1} ${m.name}`}
                                 className="border-current data-[state=checked]:bg-success data-[state=checked]:text-background" />
                               <span>{a.validated ? "Validada" : "Não validada"}</span>
                             </label>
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
