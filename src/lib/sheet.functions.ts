import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { connectionStateSchema, runningStateSchema } from "@/lib/sheet-connection";

// All sheet reads/writes go through these validated server functions; the tables
// are closed to the public Data API (no anon/authenticated policies).
const ACC_COLS = "id,model_id,position,name,username,email,password,credential_reference,connected,running";
const uuid = z.string().uuid();
const refSchema = z.string().max(2048).refine((v) => v === "" || /^(https:\/\/|bitwarden:\/\/|onepassword:\/\/|otpauth:\/\/)/i.test(v));
const patchSchema = z.object({
  name: z.string().max(255).optional(),
  username: z.string().max(255).optional(),
  email: z.string().max(320).optional(),
  password: z.string().max(500).optional(),
  credential_reference: refSchema.optional(),
  connected: connectionStateSchema.optional(),
  running: runningStateSchema.optional(),
}).strict();

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
function defined<T extends object>(o: T): { [K in keyof T]: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as { [K in keyof T]: Exclude<T[K], undefined> };
}
function fail(e: unknown): never {
  console.error("sheet db error", e);
  throw new Error("Falha no banco de dados.");
}

export const loadSheetFn = createServerFn({ method: "GET" }).handler(async () => {
  const s = await db();
  const boot = await s.rpc("ensure_initial_models");
  if (boot.error) fail(boot.error);
  const [m, a] = await Promise.all([
    s.from("models").select("id,name,position").order("position").order("created_at"),
    s.from("accounts").select(ACC_COLS).order("position").order("created_at").range(0, 9999),
  ]);
  if (m.error || a.error) fail(m.error ?? a.error);
  return { models: m.data, accounts: a.data };
});

export const updateAccountFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: uuid, patch: patchSchema }).parse(d))
  .handler(async ({ data }) => {
    const { error } = await (await db()).from("accounts").update(defined(data.patch)).eq("id", data.id);
    if (error) fail(error);
    return { ok: true };
  });

// Saves many account edits in one request so quick bursts of clicks are not lost on reload.
export const updateAccountsFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ items: z.array(z.object({ id: uuid, patch: patchSchema })).min(1).max(1000) }).parse(d))
  .handler(async ({ data }) => {
    const s = await db();
    const results = await Promise.all(data.items.map((it) => s.from("accounts").update(defined(it.patch)).eq("id", it.id)));
    const failed = data.items.filter((_, i) => results[i]?.error).map((it) => it.id);
    if (failed.length) console.error("sheet db error", results.find((r) => r.error)?.error);
    return { failed };
  });

export const insertAccountsFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ modelId: uuid, positions: z.array(z.number().int().min(0).max(1_000_000)).min(1).max(1000) }).parse(d))
  .handler(async ({ data }) => {
    const rows = data.positions.map((position) => ({ model_id: data.modelId, position, connected: connectionStateSchema.parse(undefined), running: runningStateSchema.parse(undefined) }));
    const res = await (await db()).from("accounts").insert(rows).select(ACC_COLS);
    if (res.error) fail(res.error);
    return res.data;
  });

export const deleteAccountFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: uuid }).parse(d))
  .handler(async ({ data }) => {
    const { error } = await (await db()).from("accounts").delete().eq("id", data.id);
    if (error) fail(error);
    return { ok: true };
  });

export const createModelFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ name: z.string().trim().min(1).max(80), position: z.number().int().min(0).max(1_000_000) }).parse(d))
  .handler(async ({ data }) => {
    const res = await (await db()).from("models").insert(data).select("id,name,position").single();
    if (res.error) fail(res.error);
    return res.data;
  });

export const updateModelFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ id: uuid, name: z.string().trim().min(1).max(80).optional(), position: z.number().int().min(0).max(1_000_000).optional() }).parse(d),
  )
  .handler(async ({ data }) => {
    const { id, ...patch } = data;
    const { error } = await (await db()).from("models").update(defined(patch)).eq("id", id);
    if (error) fail(error);
    return { ok: true };
  });

export const deleteModelFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: uuid }).parse(d))
  .handler(async ({ data }) => {
    const { error } = await (await db()).from("models").delete().eq("id", data.id);
    if (error) fail(error);
    return { ok: true };
  });
