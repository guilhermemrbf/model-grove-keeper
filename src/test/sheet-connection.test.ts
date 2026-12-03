import { describe, expect, it } from "vitest";
import { connectionStateSchema } from "@/lib/sheet-connection";

describe("account connection state", () => {
  it("starts new accounts disconnected", () => {
    expect(connectionStateSchema.parse(undefined)).toBe(false);
  });
  it("accepts marking an account connected", () => {
    expect(connectionStateSchema.parse(true)).toBe(true);
  });
  it("accepts marking an account disconnected again", () => {
    expect(connectionStateSchema.parse(false)).toBe(false);
  });
  it("rejects non-boolean connection values", () => {
    expect(connectionStateSchema.safeParse("true").success).toBe(false);
  });
});