import { z } from "zod";

// Shared validation for the manually marked connection state.
export const connectionStateSchema = z.boolean().default(false);