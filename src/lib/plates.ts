import {
  type PlateProfile,
  type WeightUnit,
  plateProfileSchema,
} from "./model";
import { toDisplay } from "./units";
export const defaultPlates = (unit: WeightUnit): PlateProfile => ({
  unit,
  bar: unit === "kg" ? 20 : 45,
  plates: (unit === "kg"
    ? [25, 20, 15, 10, 5, 2.5, 1.25]
    : [45, 35, 25, 10, 5, 2.5]
  ).map((weight) => ({ weight, pairs: 2 })),
});
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** Bounded change-making: one inventory pair supplies one plate per side. */
export function calculatePlates(targetKg: number, input: PlateProfile) {
  const profile = plateProfileSchema.parse(input);
  if (!Number.isFinite(targetKg) || targetKg < 0 || targetKg > 2000)
    throw new Error("Choose a load between 0 and 2,000 kg.");
  const target = toDisplay(targetKg, profile.unit);
  if (target < profile.bar - 0.001)
    return {
      target,
      achievable: profile.bar,
      exact: false,
      belowBar: true,
      sides: [] as { weight: number; count: number }[],
    };
  const inventory = profile.plates
    .filter((p) => p.pairs > 0)
    .sort((a, b) => b.weight - a.weight);
  const coins = inventory.map((p) => Math.round(p.weight * 100));
  const divisor = coins.reduce((n, c) => gcd(n, c), 0) || 1;
  const limit = Math.floor(
    (((target - profile.bar) / 2) * 100 + 0.0001) / divisor,
  );
  let dp = new Int16Array(limit + 1).fill(30000);
  dp[0] = 0;
  const choices: Int16Array[] = [];
  for (let i = 0; i < inventory.length; i++) {
    const next = dp.slice(),
      choice = new Int16Array(limit + 1),
      coin = coins[i] / divisor;
    for (let amount = 0; amount <= limit; amount++) {
      if (dp[amount] === 30000) continue;
      for (
        let count = 1;
        count <= inventory[i].pairs && amount + coin * count <= limit;
        count++
      ) {
        const at = amount + coin * count;
        if (dp[amount] + count < next[at]) {
          next[at] = dp[amount] + count;
          choice[at] = count;
        }
      }
    }
    dp = next;
    choices.push(choice);
  }
  let reachable = limit;
  while (reachable > 0 && dp[reachable] === 30000) reachable--;
  const achievable = profile.bar + ((reachable * divisor) / 100) * 2;
  let remaining = reachable;
  const sides: { weight: number; count: number }[] = [];
  for (let i = inventory.length - 1; i >= 0; i--) {
    const count = choices[i][remaining];
    if (count) {
      sides.push({ weight: inventory[i].weight, count });
      remaining -= (coins[i] / divisor) * count;
    }
  }
  return {
    target,
    achievable,
    exact: Math.abs(achievable - target) < 0.011,
    belowBar: false,
    sides: sides.reverse(),
  };
}
