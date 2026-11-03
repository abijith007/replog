import { describe, it, expect } from "vitest";
import { calculatePlates, defaultPlates } from "../src/lib/plates";
import { toKg } from "../src/lib/units";
describe("bounded plate calculator", () => {
  it("loads equal sides and includes the bar", () => {
    expect(calculatePlates(60, defaultPlates("kg"))).toMatchObject({
      target: 60,
      achievable: 60,
      exact: true,
      sides: [{ weight: 20, count: 1 }],
    });
  });
  it("handles pounds without treating a 45lb bar as 20kg", () => {
    expect(calculatePlates(toKg(135, "lb"), defaultPlates("lb"))).toMatchObject(
      { achievable: 135, exact: true, sides: [{ weight: 45, count: 1 }] },
    );
  });
  it("respects finite inventory and finds a solution a greedy search would miss", () => {
    expect(
      calculatePlates(32, {
        unit: "kg",
        bar: 20,
        plates: [
          { weight: 5, pairs: 1 },
          { weight: 3, pairs: 2 },
        ],
      }),
    ).toMatchObject({
      achievable: 32,
      exact: true,
      sides: [{ weight: 3, count: 2 }],
    });
  });
  it("uses the nearest lower load for an unavailable target and warns below the bar", () => {
    expect(calculatePlates(61, defaultPlates("kg"))).toMatchObject({
      achievable: 60,
      exact: false,
    });
    expect(calculatePlates(10, defaultPlates("kg"))).toMatchObject({
      belowBar: true,
      exact: false,
      achievable: 20,
      sides: [],
    });
  });
  it("supports a bar-only target, no available pairs and small fractional plates", () => {
    expect(calculatePlates(20, defaultPlates("kg")).sides).toEqual([]);
    expect(
      calculatePlates(50, {
        unit: "kg",
        bar: 20,
        plates: [{ weight: 20, pairs: 0 }],
      }).achievable,
    ).toBe(20);
    expect(
      calculatePlates(20.5, {
        unit: "kg",
        bar: 20,
        plates: [{ weight: 0.25, pairs: 1 }],
      }).exact,
    ).toBe(true);
  });
  it("rejects invalid loads and inventories", () => {
    expect(() => calculatePlates(NaN, defaultPlates("kg"))).toThrow();
    expect(() =>
      calculatePlates(60, {
        unit: "kg",
        bar: 20,
        plates: [{ weight: 0, pairs: 2 }],
      }),
    ).toThrow();
  });
});
