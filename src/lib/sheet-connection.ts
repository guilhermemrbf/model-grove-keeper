import { z } from "zod";

// Shared validation for the manually marked per-account flags.
export const connectionStateSchema = z.boolean().default(false);
export const runningStateSchema = z.boolean().default(false);
// Edit patch: flags must stay plain optional (no default), or saving one flag resets the other.
const refSchema = z.string().max(2048).refine((v) => v === "" || /^(https:\/\/|bitwarden:\/\/|onepassword:\/\/|otpauth:\/\/)/i.test(v));
export const patchSchema = z.object({
  name: z.string().max(255).optional(),
  username: z.string().max(255).optional(),
  email: z.string().max(320).optional(),
  password: z.string().max(500).optional(),
  credential_reference: refSchema.optional(),
  connected: z.boolean().optional(),
  running: z.boolean().optional(),
  ready: z.boolean().optional(),
  validated: z.boolean().optional(),
}).strict();
