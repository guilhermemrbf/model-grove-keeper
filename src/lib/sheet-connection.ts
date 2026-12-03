import { z } from "zod";

// Shared validation for the manually marked per-account flags.
export const connectionStateSchema = z.boolean().default(false);
export const runningStateSchema = z.boolean().default(false);