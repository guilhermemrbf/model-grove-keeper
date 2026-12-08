import { describe, expect, it } from "vitest";
import { connectionStateSchema, runningStateSchema } from "@/lib/sheet-connection";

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

describe("account running state", () => {
  it("starts new accounts off the air", () => {
    expect(runningStateSchema.parse(undefined)).toBe(false);
  });
  it("accepts marking an account running", () => {
    expect(runningStateSchema.parse(true)).toBe(true);
  });
  it("accepts marking an account stopped again", () => {
    expect(runningStateSchema.parse(false)).toBe(false);
  });
  it("rejects non-boolean running values", () => {
    expect(runningStateSchema.safeParse("true").success).toBe(false);
  });
});

import { patchSchema } from "@/lib/sheet-connection";
describe("account edit patch", () => {
  it("marking running does not reset connection", () => {
    expect(patchSchema.parse({ running: true })).toEqual({ running: true });
  });
  it("marking connected does not reset running", () => {
    expect(patchSchema.parse({ connected: true })).toEqual({ connected: true });
  });
  it("no longer accepts the removed ready flag", () => {
    expect(patchSchema.safeParse({ ready: true }).success).toBe(false);
  });
});
