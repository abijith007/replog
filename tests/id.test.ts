import { afterEach, describe, expect, it, vi } from "vitest";
import { uid } from "../src/lib/id";
const original = globalThis.crypto;
afterEach(() => vi.unstubAllGlobals());
describe("IDs on local network previews", () => {
  it("uses randomUUID when supported", () => {
    expect(uid()).toMatch(
      /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
    );
  });
  it("generates distinct v4 UUIDs without randomUUID using random bytes", () => {
    vi.stubGlobal("crypto", {
      getRandomValues: original.getRandomValues.bind(original),
    });
    const values = Array.from({ length: 100 }, () => uid());
    expect(new Set(values).size).toBe(100);
    for (const value of values)
      expect(value).toMatch(
        /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
      );
  });
});
