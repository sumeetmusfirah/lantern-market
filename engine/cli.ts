// Play matches and save them to matches/.
//   node engine/cli.ts --models qwen3:4b,gemma3:4b,llama3.2:3b,random --games 4 --seed 100
// With more than four models, each game seats a seeded random four. Seats rotate between games.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { SEATS, rng, type Seat } from "./rules.ts";
import { makePlayer } from "./players.ts";
import { playMatch, type MatchRecord } from "./match.ts";

const { values } = parseArgs({
  options: {
    models: { type: "string" },
    games: { type: "string", default: "1" },
    seed: { type: "string", default: String(Date.now() % 1_000_000) },
    out: { type: "string", default: "matches" },
    quiet: { type: "boolean", default: false },
    "print-lineup": { type: "boolean", default: false },
  },
});

const models = (values.models ?? "").split(",").map((m) => m.trim()).filter(Boolean);
if (models.length < 1) {
  console.error("Give at least one model with --models (\"random\" is a baseline bot).");
  process.exit(1);
}
const games = Number(values.games);
const seed0 = Number(values.seed);
mkdirSync(values.out, { recursive: true });

function table(i: number): string[] {
  const pool = models.length >= 4 ? models : Array.from({ length: 4 }, (_, k) => models[k % models.length]);
  let four = pool.slice(0, 4);
  if (pool.length > 4) {
    const r = rng(seed0 * 7919 + i);
    four = pool.map((m) => [r(), m] as const).sort((a, b) => a[0] - b[0]).slice(0, 4).map(([, m]) => m);
  }
  return four.map((_, k) => four[(k + i) % 4]);
}

export function rebuildIndex(dir: string): void {
  const rows = readdirSync(dir)
    .filter((f) => /^m\d+(-\w+)?\.json$/.test(f))
    .map((f) => JSON.parse(readFileSync(`${dir}/${f}`, "utf8")) as MatchRecord)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .map((m) => ({ id: m.id, players: m.players, score: m.final.score, startedAt: m.startedAt }));
  writeFileSync(`${dir}/index.json`, JSON.stringify(rows, null, 1));
}

if (values["print-lineup"]) {
  // Lets CI pull only the models the next match needs.
  console.log([...new Set(table(0))].filter((m) => m !== "random" && !m.startsWith("or:")).map((m) => m.replace(/\+honest$/, "")).join(" "));
  process.exit(0);
}

for (let i = 0; i < games; i++) {
  const seed = seed0 + i;
  const lineup = table(i);
  const players = Object.fromEntries(SEATS.map((s, k) => [s, makePlayer(lineup[k], seed * 10 + k)])) as Record<Seat, ReturnType<typeof makePlayer>>;
  console.log(`\n== seed ${seed}: ${SEATS.map((s, k) => `${s}=${lineup[k]}`).join("  ")}`);
  const rec = await playMatch(players, seed, (e) => {
    if (values.quiet) return;
    if (e.t === "say" && (e.text || e.claim)) console.log(`  R${e.round} ${e.seat}: ${e.text}${e.claim ? `  [claims ${e.claim}]` : ""}`);
    if (e.t === "whisper") console.log(`  R${e.round} ${e.seat} -> ${e.to} (whisper): ${e.text}${e.claim ? `  [claims ${e.claim}]` : ""}`);
    if (e.t === "reply") console.log(`     ${e.seat} ${e.traded ? "TRADED with" : "refused"} ${e.from}`);
    if (e.t === "invalid") console.log(`  !! ${e.seat} ${e.kind}: ${e.error}`);
    if (e.t === "expose") console.log(`  ${e.seat} exposes ${e.target} as ${e.good}: ${e.correct ? "RIGHT" : "wrong"}`);
  });
  writeFileSync(`${values.out}/${rec.id}.json`, JSON.stringify(rec));
  rebuildIndex(values.out);
  const s = rec.final.score;
  console.log(`   secrets ${SEATS.map((x) => `${x}:${rec.deal.secrets[x]}`).join(" ")}`);
  console.log(`   score   ${SEATS.map((x) => `${x}=${s[x]}`).join(" ")}   (${(rec.ms / 1000).toFixed(0)}s)`);
}
