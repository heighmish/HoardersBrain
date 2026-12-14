import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  describeCoinRate,
  describePrimaryRate,
  MAX_CURRENCIES,
  planCurrencyDeletion,
  planCurrencyWrite,
  type CurrencyFormInput,
} from "@/utils/currencyDefinitions";

const BASE_DEFS = [
  { currency_id: 1, name: "Platinum", abbreviation: "pp", unit_value: 1000, is_primary: false },
  { currency_id: 2, name: "Gold", abbreviation: "gp", unit_value: 100, is_primary: true },
  { currency_id: 3, name: "Silver", abbreviation: "sp", unit_value: 10, is_primary: false },
  { currency_id: 4, name: "Copper", abbreviation: "cp", unit_value: 1, is_primary: false },
] as const;

const form = (overrides: Partial<CurrencyFormInput> = {}): CurrencyFormInput => ({
  name: "Electrum",
  abbreviation: "ep",
  rate: { direction: "each", count: 5, referenceCurrencyId: 3 },
  isPrimary: false,
  ...overrides,
});

describe("planCurrencyWrite", () => {
  it("rescales existing coins via GCD when 'per' does not divide evenly, and rejects non-whole multiples", () => {
    // 3 bt = 1 cp -> factor 3, target 1, existing * 3
    const bits = planCurrencyWrite(
      BASE_DEFS,
      null,
      form({
        name: "Bit",
        abbreviation: "bt",
        rate: { direction: "per", count: 3, referenceCurrencyId: 4 },
      }),
    );
    if (!bits.ok) assert.fail("expected ok plan");
    assert.equal(bits.plan.factor, 3);
    assert.equal(bits.plan.targetUnitValue, 1);
    assert.equal(bits.plan.unitValues.get(2), 300);
    assert.equal(bits.plan.unitValues.get(4), 3);

    // Without cp: 4 qs = 1 sp (10) -> gcd(10, 4) = 2 -> factor 2, target 5 divides sp(20) & gp(200)
    const noCopper = planCurrencyWrite(
      BASE_DEFS.slice(0, 3),
      null,
      form({
        name: "Quarter Silver",
        abbreviation: "qs",
        rate: { direction: "per", count: 4, referenceCurrencyId: 3 },
      }),
    );
    if (!noCopper.ok) assert.fail("expected ok plan");
    assert.equal(noCopper.plan.factor, 2);
    assert.equal(noCopper.plan.targetUnitValue, 5);
    assert.equal(noCopper.plan.unitValues.get(3), 20);

    // With cp present: target=5 is not a multiple of rescaled cp=2 -> rejected
    assert.deepEqual(
      planCurrencyWrite(
        BASE_DEFS,
        null,
        form({
          name: "Quarter Silver",
          abbreviation: "qs",
          rate: { direction: "per", count: 4, referenceCurrencyId: 3 },
        }),
      ),
      { ok: false, error: { code: "not_whole_multiple", smallestAbbreviation: "cp" } },
    );
  });

  it("enforces validation invariants (uniqueness, cap, duplicate value, ratio overflow, primary lock)", () => {
    const cases: [number | null, CurrencyFormInput, string][] = [
      [999, form(), "not_found"],
      [null, form({ name: "   " }), "name_required"],
      [null, form({ abbreviation: "elec" }), "abbreviation_invalid"],
      [null, form({ abbreviation: "GP" }), "abbreviation_taken"],
      [null, form({ rate: { direction: "each", count: 1.5, referenceCurrencyId: 3 } }), "count_invalid"],
      [null, form({ rate: { direction: "each", count: 5, referenceCurrencyId: null } }), "reference_missing"],
      [null, form({ rate: { direction: "each", count: 10, referenceCurrencyId: 3 } }), "duplicate_value"],
      [null, form({ rate: { direction: "each", count: 2000, referenceCurrencyId: 1 } }), "ratio_too_large"],
      [2, form({ name: "Gold", abbreviation: "gp", rate: { direction: "each", count: 10, referenceCurrencyId: 3 }, isPrimary: false }), "primary_required"],
    ];

    for (const [targetId, input, expectedCode] of cases) {
      const result = planCurrencyWrite(BASE_DEFS, targetId, input);
      assert.equal(result.ok, false, `expected failure for ${expectedCode}`);
      if (!result.ok) assert.equal(result.error.code, expectedCode);
    }

    const fullDefs = Array.from({ length: MAX_CURRENCIES }, (_, i) => ({
      currency_id: i + 1,
      name: `Coin ${i}`,
      abbreviation: `c${i}`,
      unit_value: 10 ** i,
      is_primary: i === 0,
    }));
    const capped = planCurrencyWrite(
      fullDefs,
      null,
      form({ rate: { direction: "each", count: 2, referenceCurrencyId: 1 } }),
    );
    assert.deepEqual(capped, { ok: false, error: { code: "too_many" } });
  });

  it("preserves a lone coin's unit_value when edited so ledger history stays valid", () => {
    const lone = [
      { currency_id: 1, name: "Credit", abbreviation: "cr", unit_value: 100, is_primary: true },
    ];
    const result = planCurrencyWrite(
      lone,
      1,
      form({
        name: "Credits",
        abbreviation: "cr",
        rate: { direction: "each", count: 1, referenceCurrencyId: null },
        isPrimary: true,
      }),
    );
    if (!result.ok) assert.fail("expected ok plan");
    assert.equal(result.plan.targetUnitValue, 100);
    assert.equal(result.plan.factor, 1);
  });
});

describe("describePrimaryRate and describeCoinRate", () => {
  it("shows exact 2-decimal primary rates, hides repeating decimals, and picks per vs each", () => {
    const ep = planCurrencyWrite(BASE_DEFS, null, form());
    if (!ep.ok) assert.fail("expected ok");
    assert.equal(describePrimaryRate(ep.plan, BASE_DEFS[1]), "1 ep = 0.5 gp");

    const bit = planCurrencyWrite(
      BASE_DEFS,
      null,
      form({
        name: "Bit",
        abbreviation: "bt",
        rate: { direction: "per", count: 3, referenceCurrencyId: 4 },
      }),
    );
    if (!bit.ok) assert.fail("expected ok");
    assert.equal(describePrimaryRate(bit.plan, BASE_DEFS[1]), null);

    assert.equal(describeCoinRate(BASE_DEFS, 4)?.direction, "per");
    assert.equal(describeCoinRate(BASE_DEFS, 2)?.direction, "each");
  });
});

describe("planCurrencyDeletion", () => {
  it("locks primary coin and blocks deleting smallest coin if remaining coins lose whole-multiple divisibility", () => {
    assert.deepEqual(planCurrencyDeletion(BASE_DEFS, {}, 2), {
      ok: false,
      error: { code: "primary_locked" },
    });

    const nonDivisible = [
      { currency_id: 1, name: "Gold", abbreviation: "gp", unit_value: 100, is_primary: true },
      { currency_id: 2, name: "Electrum", abbreviation: "ep", unit_value: 30, is_primary: false },
      { currency_id: 3, name: "Copper", abbreviation: "cp", unit_value: 1, is_primary: false },
    ];
    assert.deepEqual(planCurrencyDeletion(nonDivisible, { cp: 50 }, 3), {
      ok: false,
      error: { code: "not_whole_multiple", smallestAbbreviation: "ep" },
    });
  });

  it("greedily converts deleted balance into remaining coins and accounts for rounding loss", () => {
    // 125 cp -> +1 gp, +2 sp, 5 cp lost
    const result = planCurrencyDeletion(
      BASE_DEFS,
      { pp: 0, gp: 3, sp: 1, cp: 125 },
      4,
    );
    if (!result.ok) assert.fail("expected ok deletion plan");
    assert.equal(result.plan.convertedPurse.get(2), 1);
    assert.equal(result.plan.convertedPurse.get(3), 2);
    assert.equal(result.plan.nextBalances.get(2), 4);
    assert.equal(result.plan.nextBalances.get(3), 3);
    assert.equal(result.plan.lostUnits, 5);
    assert.equal(result.plan.lostCoins, 5);
  });
});
