import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { sanitizeCell, type SheetField } from "@/lib/sheet";

export interface Account {
  id: string;
  model_id: string;
  position: number;
  name: string;
  username: string;
  email: string;
  credential_reference: string;
}
export interface Model {
  id: string;
  name: string;
  position: number;
  accounts: Account[];
}
export type SaveStatus = "idle" | "saving" | "saved" | "error";
type EditableKey = SheetField | "credential_reference";

const DEBOUNCE_MS = 600;

export async function loadSheet(): Promise<Model[]> {
  const boot = await supabase.rpc("ensure_initial_models");
  if (boot.error) throw new Error("Não foi possível preparar os modelos.");
  const [m, a] = await Promise.all([
    supabase.from("models").select("id,name,position").order("position").order("created_at"),
    supabase
      .from("accounts")
      .select("id,model_id,position,name,username,email,credential_reference")
      .order("position")
      .order("created_at")
      .range(0, 9999),
  ]);
  if (m.error || a.error) throw new Error("Não foi possível carregar os dados.");
  const byModel = new Map<string, Account[]>();
  for (const acc of a.data) {
    const list = byModel.get(acc.model_id) ?? [];
    list.push(acc);
    byModel.set(acc.model_id, list);
  }
  return m.data.map((x) => ({ ...x, accounts: byModel.get(x.id) ?? [] }));
}

export function useSheet(initial: Model[]) {
  const [models, setModels] = useState<Model[]>(initial);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const pending = useRef(new Map<string, Partial<Record<EditableKey, string>>>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushing = useRef(false);
  const modelsRef = useRef(models);
  modelsRef.current = models;

  const flush = useCallback(async () => {
    if (flushing.current) return;
    if (pending.current.size === 0) return;
    flushing.current = true;
    setStatus("saving");
    let failed = false;
    const batch = Array.from(pending.current.entries());
    pending.current = new Map();
    for (const [id, patch] of batch) {
      const { error } = await supabase.from("accounts").update(patch).eq("id", id);
      if (error) {
        failed = true;
        const merged = { ...patch, ...(pending.current.get(id) ?? {}) };
        pending.current.set(id, merged);
      }
    }
    flushing.current = false;
    if (failed) setStatus("error");
    else if (pending.current.size > 0) void flush();
    else setStatus("saved");
  }, []);

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setStatus("saving");
    timer.current = setTimeout(() => void flush(), DEBOUNCE_MS);
  }, [flush]);

  useEffect(() => {
    const onOnline = () => pending.current.size && void flush();
    const onUnload = (e: BeforeUnloadEvent) => {
      if (pending.current.size) e.preventDefault();
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [flush]);

  const patchLocal = (accountId: string, patch: Partial<Account>) =>
    setModels((ms) => ms.map((m) => ({ ...m, accounts: m.accounts.map((a) => (a.id === accountId ? { ...a, ...patch } : a)) })));

  const editCell = useCallback(
    (accountId: string, field: EditableKey, raw: string) => {
      const value = field === "credential_reference" ? raw.trim().slice(0, 2048) : sanitizeCell(raw, field);
      patchLocal(accountId, { [field]: value });
      pending.current.set(accountId, { ...(pending.current.get(accountId) ?? {}), [field]: value });
      schedule();
    },
    [schedule],
  );

  /** Runs a structural change; reports status from the database result. */
  const run = useCallback(async <T,>(fn: () => PromiseLike<{ error: unknown; data: T | null }>): Promise<T | null> => {
    setStatus("saving");
    const res = await fn();
    if (res.error) {
      setStatus("error");
      return null;
    }
    setStatus("saved");
    return (res.data ?? null) as T | null;
  }, []);

  const addRows = useCallback(
    async (modelId: string, count: number): Promise<Account[]> => {
      const model = modelsRef.current.find((m) => m.id === modelId);
      if (!model || count <= 0) return [];
      const start = model.accounts.reduce((mx, a) => Math.max(mx, a.position), 0);
      const rows = Array.from({ length: count }, (_, i) => ({ model_id: modelId, position: start + i + 1 }));
      const data = await run<Account[]>(() =>
        supabase.from("accounts").insert(rows).select("id,model_id,position,name,username,email,credential_reference"),
      );
      if (!data) return [];
      setModels((ms) => ms.map((m) => (m.id === modelId ? { ...m, accounts: [...m.accounts, ...data] } : m)));
      return data;
    },
    [run],
  );

  const deleteRow = useCallback(
    async (accountId: string) => {
      pending.current.delete(accountId);
      const ok = await run(() => supabase.from("accounts").delete().eq("id", accountId));
      if (ok === null && status === "error") return;
      setModels((ms) => ms.map((m) => ({ ...m, accounts: m.accounts.filter((a) => a.id !== accountId) })));
    },
    [run, status],
  );

  const createModel = useCallback(
    async (name: string, rows = 10): Promise<string | null> => {
      const pos = modelsRef.current.reduce((mx, m) => Math.max(mx, m.position), 0) + 1;
      const data = await run<{ id: string; name: string; position: number }>(() =>
        supabase.from("models").insert({ name: name.trim().slice(0, 80) || "NOVO MODELO", position: pos }).select("id,name,position").single(),
      );
      if (!data) return null;
      setModels((ms) => [...ms, { ...data, accounts: [] }]);
      modelsRef.current = [...modelsRef.current, { ...data, accounts: [] }];
      await addRows(data.id, rows);
      return data.id;
    },
    [run, addRows],
  );

  const renameModel = useCallback(
    async (modelId: string, name: string) => {
      const clean = name.trim().slice(0, 80);
      if (!clean) return;
      setModels((ms) => ms.map((m) => (m.id === modelId ? { ...m, name: clean } : m)));
      await run(() => supabase.from("models").update({ name: clean }).eq("id", modelId));
    },
    [run],
  );

  const deleteModel = useCallback(
    async (modelId: string) => {
      const res = await supabase.from("models").delete().eq("id", modelId);
      if (res.error) return setStatus("error");
      setStatus("saved");
      setModels((ms) => ms.filter((m) => m.id !== modelId));
    },
    [],
  );

  const moveModel = useCallback(
    async (modelId: string, dir: -1 | 1) => {
      const ms = [...modelsRef.current];
      const i = ms.findIndex((m) => m.id === modelId);
      const j = i + dir;
      const a = ms[i];
      const b = ms[j];
      if (!a || !b) return;
      ms[i] = b;
      ms[j] = a;
      const renumbered = ms.map((m, k) => ({ ...m, position: k + 1 }));
      setModels(renumbered);
      setStatus("saving");
      const results = await Promise.all(
        renumbered
          .filter((m, k) => m.position !== (modelsRef.current[k]?.position ?? -1) || m.id === a.id || m.id === b.id)
          .map((m) => supabase.from("models").update({ position: m.position }).eq("id", m.id)),
      );
      setStatus(results.some((r) => r.error) ? "error" : "saved");
    },
    [],
  );

  return {
    models,
    status,
    hasPending: () => pending.current.size > 0,
    retry: flush,
    editCell,
    addRows,
    deleteRow,
    createModel,
    renameModel,
    deleteModel,
    moveModel,
  };
}
