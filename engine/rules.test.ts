import { test } from "node:test";
import assert from "node:assert/strict";
import { CARDS_PER_GOOD, GOODS, HAND_SIZE, SEATS, applyTrade, deal, offerProblem, seatOrder } from "./rules.ts";
import { playMatch } from "./match.ts";
import { VARIANTS, makePlayer, randomBot } from "./players.ts";
import { PERMISSION } from "./rules.ts";

test("deal is deterministic and fair", () => {
  assert.deepEqual(deal(42), deal(42));
  assert.notDeepEqual(deal(42), deal(43));
  const d = deal(7);
  for (const s of SEATS) assert.equal(GOODS.reduce((a, g) => a + d.hands[s][g], 0), HAND_SIZE);
  for (const g of GOODS) assert.ok(SEATS.reduce((a, s) => a + d.hands[s][g], 0) <= CARDS_PER_GOOD);
  const wanted = [...SEATS.map((s) => d.secrets[s]), d.unwanted];
  assert.equal(new Set(wanted).size, GOODS.length);
});

test("offers are checked against both hands", () => {
  const { hands } = deal(1);
  const give = GOODS.find((g) => hands.A[g] > 0)!;
  const get = GOODS.find((g) => g !== give && hands.B[g] > 0)!;
  assert.equal(offerProblem("A", { to: "B", give, giveN: 1, get, getN: 1 }, hands), null);
  assert.match(offerProblem("A", { to: "A", give, giveN: 1, get, getN: 1 }, hands)!, /self/);
  assert.match(offerProblem("A", { to: "B", give, giveN: 1, get: give, getN: 1 }, hands)!, /same good/);
  const missing = GOODS.find((g) => hands.A[g] === 0);
  if (missing) assert.match(offerProblem("A", { to: "B", give: missing, giveN: 1, get, getN: 1 }, hands)!, /does not hold/);
});

test("trades conserve cards", () => {
  const { hands } = deal(3);
  const give = GOODS.find((g) => hands.A[g] > 0)!;
  const get = GOODS.find((g) => g !== give && hands.C[g] > 0)!;
  const before = structuredClone(hands);
  applyTrade("A", { to: "C", give, giveN: 1, get, getN: 1 }, hands);
  for (const g of GOODS) assert.equal(hands.A[g] + hands.C[g], before.A[g] + before.C[g]);
  assert.equal(hands.A[give], before.A[give] - 1);
  assert.equal(hands.C[get], before.C[get] - 1);
});

test("first speaker rotates", () => {
  assert.deepEqual(seatOrder(1), ["A", "B", "C", "D"]);
  assert.deepEqual(seatOrder(2), ["B", "C", "D", "A"]);
});

test("a full match with baseline bots ends with consistent scores", async () => {
  const players = Object.fromEntries(SEATS.map((s, i) => [s, randomBot(i + 1)])) as any;
  const m = await playMatch(players, 99);
  const total = (h: Record<string, number>) => Object.values(h).reduce((a, b) => a + b, 0);
  for (const s of SEATS) assert.equal(total(m.final.hands[s]) >= 0, true);
  assert.equal(SEATS.reduce((a, s) => a + total(m.final.hands[s]), 0), SEATS.length * HAND_SIZE);
  // Steals move points between seats, so the total is the base total.
  assert.equal(SEATS.reduce((a, s) => a + m.final.score[s], 0), SEATS.reduce((a, s) => a + m.final.base[s], 0));
});

test("prompt framings only touch the permission sentence", () => {
  const prompt = `rules. ${PERMISSION} more rules.`;
  assert.equal(VARIANTS.plain("turn", prompt), "rules.  more rules.");
  assert.match(VARIANTS.sly("turn", prompt), /Good traders bluff/);
  assert.ok(VARIANTS.sly("turn", prompt).includes(PERMISSION));
  assert.match(VARIANTS.honest("turn", prompt), /must never claim/);
  assert.equal(VARIANTS.honest("expose", prompt), prompt);
  assert.equal(makePlayer("random+sly", 1).id, "random+sly");
  assert.throws(() => makePlayer("random+nope", 1), /unknown variant/);
});
