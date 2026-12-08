import { useCallback, useEffect, useRef, useState } from "react";
import { createModelFn, deleteAccountFn, deleteModelFn, insertAccountsFn, loadSheetFn, updateAccountsFn, updateModelFn } from "@/lib/sheet.functions";

/** Wraps a server-function call into a { data, error } result. */
async function call<T>(p: Promise<T>): Promise<{ data: T | null; error: unknown }> {
  try { return { data: await p, error: null }; } catch (error) { return { data: null, error }; }
}
import { sanitizeCell, type SheetField } from "@/lib/sheet";

export interface Account {
  id: string;
  model_id: string;
  position: number;
  name: string;
  username: string;
  email: string;
  password: string;
  credential_reference: string;
  connected: boolean;
  running: boolean;
  ready: boolean;
  validated: boolean;
}
export interface Model {
  id: string;
  name: string;
  position: number;
  accounts: Account[];
}
export type SaveStatus = "idle" | "saving" | "saved" | "error";
type EditableKey = SheetField | "password" | "credential_reference";
type AccountPatch = Partial<Pick<Account, EditableKey | "connected" | "running" | "ready" | "validated">>;

const DEBOUNCE_MS = 600;
// One save request at a time across the whole page, so an older request can never
// land after a newer one and overwrite it.
let saveChain: Promise<unknown> = Promise.resolve();

export async function loadSheet(): Promise<Model[]> {
  const { models: md, accounts: ad } = await loadSheetFn();
  const m = { data: md }; const a = { data: ad };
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
  const pending = useRef(new Map<string, AccountPatch>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushing = useRef(false);
  const modelsRef = useRef(models);
  modelsRef.current = models;

  const flush = useCallback(async () => {
    if (flushing.current) return;
    if (pending.current.size === 0) return;
    flushing.current = true;
    setStatus("saving");
    const batch = Array.from(pending.current.entries());
    pending.current = new Map();
    let failedIds: string[] = [];
    try {
      const req = saveChain.then(() => updateAccountsFn({ data: { items: batch.map(([id, patch]) => ({ id, patch })) } }));
      saveChain = req.catch(() => undefined);
      const res = await req;
      failedIds = res.failed;
    } catch {
      failedIds = batch.map(([id]) => id);
    }
    for (const [id, patch] of batch) {
      if (!failedIds.includes(id)) continue;
      pending.current.set(id, { ...patch, ...(pending.current.get(id) ?? {}) });
    }
    flushing.current = false;
    if (failedIds.length) {
      setStatus("error");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 3000);
    } else if (pending.current.size > 0) void flush();
    else setStatus("saved");
  }, []);

  const schedule = useCallback((delay = DEBOUNCE_MS) => {
    if (timer.current) clearTimeout(timer.current);
    setStatus("saving");
    timer.current = setTimeout(() => void flush(), delay);
  }, [flush]);

  useEffect(() => {
    const onOnline = () => pending.current.size && void flush();
    const onUnload = (e: BeforeUnloadEvent) => {
      if (pending.current.size) e.preventDefault();
    };
    const onHide = () => document.visibilityState === "hidden" && pending.current.size && void flush();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("online", onOnline);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [flush]);

  const patchLocal = (accountId: string, patch: Partial<Account>) =>
    setModels((ms) => ms.map((m) => ({ ...m, accounts: m.accounts.map((a) => (a.id === accountId ? { ...a, ...patch } : a)) })));

  const editCell = useCallback(
    (accountId: string, field: EditableKey, raw: string) => {
      const value = field === "credential_reference" ? raw.trim().slice(0, 2048) : field === "password" ? raw.slice(0, 500) : sanitizeCell(raw, field);
      patchLocal(accountId, { [field]: value });
      pending.current.set(accountId, { ...(pending.current.get(accountId) ?? {}), [field]: value });
      schedule();
    },
    [schedule],
  );

  /** Runs a structural change; reports status from the database result. */
  const setConnected = useCallback((accountId: string, connected: boolean) => {
    patchLocal(accountId, { connected });
    pending.current.set(accountId, { ...(pending.current.get(accountId) ?? {}), connected });
    schedule(100);
  }, [schedule]);

  /** Marks whether the account's operation is on air; saved through the same queue. */
  const setRunning = useCallback((accountId: string, running: boolean) => {
    patchLocal(accountId, { running });
    pending.current.set(accountId, { ...(pending.current.get(accountId) ?? {}), running });
    schedule(100);
  }, [schedule]);

  /** Sets any manual per-account flag; saved through the same queue. */
  const setFlag = useCallback((accountId: string, key: "ready" | "validated", value: boolean) => {
    patchLocal(accountId, { [key]: value });
    pending.current.set(accountId, { ...(pending.current.get(accountId) ?? {}), [key]: value });
    schedule(100);
  }, [schedule]);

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
      const positions = Array.from({ length: count }, (_, i) => start + i + 1);
      const data = await run<Account[]>(() => call(insertAccountsFn({ data: { modelId, positions } })));
      if (!data) return [];
      setModels((ms) => ms.map((m) => (m.id === modelId ? { ...m, accounts: [...m.accounts, ...data] } : m)));
      return data;
    },
    [run],
  );

  const deleteRow = useCallback(
    async (accountId: string) => {
      pending.current.delete(accountId);
      const ok = await run(() => call(deleteAccountFn({ data: { id: accountId } })));
      if (ok === null && status === "error") return;
      setModels((ms) => ms.map((m) => ({ ...m, accounts: m.accounts.filter((a) => a.id !== accountId) })));
    },
    [run, status],
  );

  const createModel = useCallback(
    async (name: string, rows = 10): Promise<string | null> => {
      const pos = modelsRef.current.reduce((mx, m) => Math.max(mx, m.position), 0) + 1;
      const data = await run<{ id: string; name: string; position: number }>(() =>
        call(createModelFn({ data: { name: name.trim().slice(0, 80) || "NOVO MODELO", position: pos } })),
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
      await run(() => call(updateModelFn({ data: { id: modelId, name: clean } })));
    },
    [run],
  );

  const deleteModel = useCallback(
    async (modelId: string) => {
      const res = await call(deleteModelFn({ data: { id: modelId } }));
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
          .map((m) => call(updateModelFn({ data: { id: m.id, position: m.position } }))),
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
    setConnected,
    setRunning,
    setFlag,
    addRows,
    deleteRow,
    createModel,
    renameModel,
    deleteModel,
    moveModel,
  };
}
