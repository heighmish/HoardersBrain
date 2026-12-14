import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  amountToBase,
  buildCurrencySystem,
  creditPurse,
  deductFromPurse,
  formatBaseInDenomination,
  formatCompactPurse,
  formatSignedLedgerCopper,
  purseToBase,
  type CoinPurse,
} from "@/utils/currency";
import { toNonNegative } from "@/utils/numbers";

const coin = (
  abbreviation: string,
  unit_value: number,
  sort_order: number,
  opts?: { is_primary?: boolean; is_exchangeable?: boolean },
) => ({
  name: abbreviation.toUpperCase(),
  abbreviation,
  unit_value,
  sort_order,
  is_primary: opts?.is_primary ?? false,
  is_exchangeable: opts?.is_exchangeable ?? true,
});

const STANDARD_DEFS = [
  coin("pp", 1000, 0),
  coin("gp", 100, 1, { is_primary: true }),
  coin("sp", 10, 2),
  coin("cp", 1, 3),
];

const MIXED_DEFS = [
  ...STANDARD_DEFS,
  coin("tk", 50, 4, { is_exchangeable: false }),
];

describe("buildCurrencySystem", () => {
  it("computes GCD baseUnit over exchangeable coins only and excludes non-exchangeable coins", () => {
    const system = buildCurrencySystem([
      coin("mn", 10, 1),
      coin("mj", 50, 0, { is_primary: true }),
      coin("ss", 3, 2, { is_exchangeable: false }),
    ]);
    assert.equal(system.baseUnit, 10);
    assert.deepEqual(
      system.byValueDesc.map((d) => [d.abbreviation, d.unitBase]),
      [
        ["mj", 5],
        ["mn", 1],
      ],
    );
    assert.equal(purseToBase(system, { mj: 2, mn: 1, ss: 99 }), 11);
  });
});

describe("deductFromPurse", () => {
  const system = buildCurrencySystem(MIXED_DEFS);

  it("breaks larger coins into change without minting higher coins than already held", () => {
    const noPt = deductFromPurse(
      system,
      { pp: 0, gp: 100, sp: 0, cp: 0 },
      toNonNegative(1),
      "cp",
    );
    if (noPt.status !== "change") assert.fail("expected change");
    assert.deepEqual(noPt.nextPurse, { pp: 0, gp: 99, sp: 9, cp: 9 });

    const withPt = deductFromPurse(
      system,
      { pp: 2, gp: 15, sp: 0, cp: 0 },
      toNonNegative(1),
      "sp",
    );
    if (withPt.status !== "change") assert.fail("expected change");
    assert.deepEqual(withPt.nextPurse, { pp: 2, gp: 14, sp: 9, cp: 0 });
  });

  it("isolates non-exchangeable coins to exact whole-coin deductions", () => {
    const purse: CoinPurse = { gp: 100, tk: 3 };
    const ok = deductFromPurse(system, purse, toNonNegative(2), "tk");
    if (ok.status !== "exact") assert.fail("expected exact");
    assert.deepEqual(ok.nextPurse, { gp: 100, tk: 1 });

    for (const badAmount of [1.5, 4]) {
      assert.deepEqual(
        deductFromPurse(system, purse, toNonNegative(badAmount), "tk"),
        {
          status: "insufficient",
          available: 3,
          denomination: "tk",
          exchangeable: false,
        },
      );
    }
  });

  it("returns insufficient when makeChange cannot represent the exact remainder", () => {
    const nonDivisible = buildCurrencySystem([
      coin("gp", 6, 0, { is_primary: true }),
      coin("sp", 4, 1),
    ]);
    assert.deepEqual(
      deductFromPurse(nonDivisible, { gp: 1, sp: 1 }, toNonNegative(2), "sp"),
      {
        status: "insufficient",
        available: 5 / 3,
        denomination: "gp",
        exchangeable: true,
      },
    );
  });

  it("rounds sub-smallest-coin amounts to nearest base unit", () => {
    assert.equal(amountToBase(system, toNonNegative(0.4), "cp"), 0);
    assert.equal(amountToBase(system, toNonNegative(0.5), "cp"), 1);
    assert.equal(amountToBase(system, toNonNegative(0.005), "gp"), 1);
    const purse: CoinPurse = { pp: 0, gp: 1, sp: 0, cp: 0 };
    assert.deepEqual(deductFromPurse(system, purse, toNonNegative(0.4), "cp"), {
      status: "exact",
      nextPurse: purse,
    });
  });

  it("conserves exact base units without upward minting across purse/cost/float-trap combinations", () => {
    const standard = buildCurrencySystem(STANDARD_DEFS);
    const purses: CoinPurse[] = [
      { pp: 0, gp: 0, sp: 0, cp: 0 },
      { pp: 0, gp: 1, sp: 0, cp: 0 },
      { pp: 1, gp: 0, sp: 2, cp: 3 },
      { pp: 2, gp: 15, sp: 8, cp: 9 },
    ];
    const amounts = [0.01, 0.05, 0.25, 0.29, 0.5, 1, 1.15, 3, 4.35, 12.5];
    const denoms = ["pp", "gp", "sp", "cp"] as const;

    for (const purse of purses) {
      const startBase = purseToBase(standard, purse);
      for (const denom of denoms) {
        for (const amount of amounts) {
          const costBase = amountToBase(standard, toNonNegative(amount), denom);
          const result = deductFromPurse(
            standard,
            purse,
            toNonNegative(amount),
            denom,
          );
          if (startBase < costBase) {
            assert.equal(result.status, "insufficient");
          } else {
            if (result.status === "insufficient") {
              assert.fail("expected sufficient funds");
            }
            assert.equal(
              purseToBase(standard, result.nextPurse),
              startBase - costBase,
            );
            assert.ok((result.nextPurse.pp ?? 0) <= (purse.pp ?? 0));
            for (const d of denoms) {
              assert.ok((result.nextPurse[d] ?? 0) >= 0);
              assert.ok(Number.isInteger(result.nextPurse[d] ?? 0));
            }
          }
        }
      }
    }
  });
});

describe("creditPurse", () => {
  const system = buildCurrencySystem(MIXED_DEFS);

  it("never mints higher coins on whole or fractional exchangeable credits, and floors non-exchangeable", () => {
    assert.deepEqual(
      creditPurse(system, { pp: 0, gp: 0, sp: 5, cp: 0 }, toNonNegative(25), "sp"),
      { pp: 0, gp: 0, sp: 30, cp: 0 },
    );
    assert.deepEqual(
      creditPurse(
        system,
        { pp: 0, gp: 1, sp: 0, cp: 0 },
        toNonNegative(12.34),
        "gp",
      ),
      { pp: 0, gp: 13, sp: 3, cp: 4 },
    );
    assert.deepEqual(
      creditPurse(system, { tk: 2 }, toNonNegative(2.9), "tk"),
      { tk: 4 },
    );
  });
});

describe("currency formatting edge cases", () => {
  const system = buildCurrencySystem(STANDARD_DEFS);

  it("keeps exact precision for sub-primary base units", () => {
    assert.equal(formatBaseInDenomination(system, 4, "pp"), "0.004 pp");
    assert.equal(formatBaseInDenomination(system, 250, "gp"), "2.5 gp");
  });

  it("disambiguates colliding short symbols in compact purse", () => {
    const colliding = buildCurrencySystem([
      coin("gp", 100, 0, { is_primary: true }),
      coin("g", 10, 1),
    ]);
    assert.equal(
      formatCompactPurse(system, { pp: 1, gp: 12, sp: 0, cp: 5 }),
      "1p · 12g · 5c",
    );
    assert.equal(formatCompactPurse(colliding, { gp: 2, g: 5 }), "2gp · 5g");
  });

  it("decomposes signed ledger deltas using only denominations <= primary", () => {
    assert.equal(formatSignedLedgerCopper(system, -15), "-1 sp 5 cp");
    assert.equal(formatSignedLedgerCopper(system, 2500), "+25 gp");
  });
});
