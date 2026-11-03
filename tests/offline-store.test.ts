import { describe, it, expect } from "vitest";
import { initialState } from "../src/lib/exercises";
import { reconcileProfile, type LocalProfile } from "../src/lib/offline-store";
const user = { id: "owner", name: "Athlete", email: "athlete@example.test" };
const local = (pending = true, version = 4): LocalProfile => ({
  user,
  state: initialState(),
  baseVersion: version,
  pending,
  savedAt: new Date().toISOString(),
});
describe("offline revision choices", () => {
  it("keeps unsynced device changes when the server has not advanced", () => {
    const device = local(),
      server = { state: initialState(), version: 4 };
    device.state.settings.weeklyGoal = 5;
    expect(reconcileProfile(server, device, "owner")).toMatchObject({
      state: device.state,
      version: 4,
      pending: true,
      conflict: false,
    });
  });
  it("requires explicit review when both copies changed", () => {
    const device = local(),
      server = { state: initialState(), version: 5 };
    device.state.settings.weeklyGoal = 5;
    server.state.settings.weeklyGoal = 2;
    expect(reconcileProfile(server, device, "owner")).toMatchObject({
      state: device.state,
      version: 4,
      pending: true,
      conflict: true,
    });
  });
  it("recognizes an acknowledged background save after its response was lost", () => {
    const device = local();
    device.state.settings.weeklyGoal = 5;
    const server = { state: structuredClone(device.state), version: 5 };
    expect(reconcileProfile(server, device, "owner")).toEqual({
      ...server,
      pending: false,
      conflict: false,
    });
  });
  it("uses the server when the device has no pending edits", () => {
    const server = { state: initialState(), version: 9 };
    expect(reconcileProfile(server, local(false), "owner")).toEqual({
      ...server,
      pending: false,
      conflict: false,
    });
  });
  it("merges independent pending changes against a stored server baseline", () => {
    const device = local(),
      server = { state: initialState(), version: 5 };
    device.baseState = structuredClone(device.state);
    device.state.settings.weeklyGoal = 6;
    server.state.settings.dailyStepGoal = 9000;
    const result = reconcileProfile(server, device, "owner");
    expect(result).toMatchObject({
      version: 5,
      pending: true,
      conflict: false,
      baseState: server.state,
    });
    expect(result.state.settings).toMatchObject({
      weeklyGoal: 6,
      dailyStepGoal: 9000,
    });
  });
  it("never applies another account's device cache", () => {
    const server = { state: initialState(), version: 9 };
    expect(reconcileProfile(server, local(), "different-owner")).toEqual({
      ...server,
      pending: false,
      conflict: false,
    });
  });
});
