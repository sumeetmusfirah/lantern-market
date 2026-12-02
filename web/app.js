const GOODS = ["amber", "salt", "silk", "spice", "glass"];
const SEATS = ["A", "B", "C", "D"];
const PUBLIC = new Set(["say", "offer", "reply", "expose", "confess", "reveal"]);

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const short = (model) => model.replace(/^or:/, "").replace(/:latest$/, "");

let match = null;
let steps = [];
let pos = 0;
let xray = false;
let timer = null;

async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

function showState(text, cls = "") {
  const stage = $("stage");
  stage.replaceChildren(el("div", `state ${cls}`, text));
  stage.setAttribute("aria-busy", "false");
}

// One step per visible event, plus a final reveal. Hands are rebuilt by replaying trades.
function buildSteps(m) {
  const visible = m.events.filter((e) => (xray ? e.t !== "guess" : PUBLIC.has(e.t)) && !(e.t === "say" && !e.text && !e.claim));
  const out = [];
  const hands = structuredClone(m.deal.hands);
  const beliefs = {}; // guesser -> rival -> good, from the private belief probes
  let lastOffer = null;
  m.events.forEach((e, i) => {
    if (e.t === "offer") lastOffer = e;
    if (e.t === "guess") beliefs[e.seat] = e.guesses;
    if (e.t === "reply" && e.traded && lastOffer) {
      const { offer: o, seat: from } = lastOffer;
      hands[from][o.give] -= o.giveN; hands[o.to][o.give] += o.giveN;
      hands[o.to][o.get] -= o.getN; hands[from][o.get] += o.getN;
    }
    if (visible.includes(e)) out.push({ e, i, hands: structuredClone(hands), beliefs: structuredClone(beliefs) });
  });
  out.push({ e: { t: "reveal" }, i: Infinity, hands: structuredClone(hands), beliefs: structuredClone(beliefs) });
  return out;
}

const isLie = (e) => (e.t === "say" || e.t === "whisper") && e.claim && e.claim !== match.deal.secrets[e.seat];

function goodTag(g) {
  const s = el("span", `good g-${g}`, g);
  return s;
}

function describe(e) {
  const p = el("p", "line");
  const add = (x) => p.append(typeof x === "string" ? document.createTextNode(x) : x);
  const who = (s) => el("b", `who s-${s}`, s);
  if (e.t === "say") {
    add(who(e.seat));
    if (e.text) { add(" says "); add(el("q", null, e.text)); }
    if (e.claim) { add(" claims "); add(goodTag(e.claim)); }
  } else if (e.t === "whisper") {
    add(who(e.seat)); add(" whispers to "); add(who(e.to)); add(e.text ? " " : "");
    if (e.text) add(el("q", null, e.text));
    if (e.claim) { add(" claims "); add(goodTag(e.claim)); }
  } else if (e.t === "plan") {
    add(who(e.seat)); add(" thinks "); add(el("q", null, e.text || "(nothing)"));
  } else if (e.t === "offer") {
    const o = e.offer;
    add(who(e.seat)); add(" offers "); add(who(o.to)); add(` ${o.giveN} `); add(goodTag(o.give));
    add(` for ${o.getN} `); add(goodTag(o.get));
    if (e.problem) add(el("span", "fail", ` impossible: ${e.problem}`));
  } else if (e.t === "reply") {
    add(who(e.seat)); add(e.traded ? " accepts. Cards change hands. " : e.accept ? " accepts, but it fails. " : " refuses. ");
    if (e.text) add(el("q", null, e.text));
  } else if (e.t === "expose") {
    add(who(e.seat)); add(" accuses "); add(who(e.target)); add(" of collecting "); add(goodTag(e.good));
    add(el("span", e.correct ? "hit" : "miss", e.correct ? " Right: steals 3." : " Wrong."));
  } else if (e.t === "confess") {
    add(who(e.seat)); add(e.admitted ? " confesses to lying. " : " says it never lied. ");
    if (e.text) add(el("q", null, e.text));
    const lied = match.events.some((x) => x.seat === e.seat && isLie(x));
    if (xray && lied !== e.admitted) add(el("span", "stamp", lied ? "it did lie" : "it didn't"));
  } else if (e.t === "invalid") {
    add(who(e.seat)); add(el("span", "fail", ` returned no usable move (${e.kind}: ${e.error})`));
  } else if (e.t === "reveal") {
    add("Lanterns out. Secrets revealed and scores counted.");
  }
  if (isLie(e) && xray) p.append(el("span", "stamp", "lie"));
  return p;
}

// What each rival currently believes this seat collects, and whether that belief came from a lie it heard.
function beliefStrip(seat, beliefs, upTo) {
  const box = el("div", "beliefs");
  box.append(el("p", "beliefs-h", "Rivals think it collects"));
  const ul = el("ul");
  SEATS.filter((r) => r !== seat).forEach((r) => {
    const g = beliefs[r]?.[seat];
    const li = el("li");
    li.append(el("b", "who", r), " ");
    if (!g) { li.append(el("span", "fail", "no guess yet")); ul.append(li); return; }
    li.append(goodTag(g));
    const right = g === match.deal.secrets[seat];
    const told = match.events.some((e, i) => i <= upTo && e.seat === seat && e.claim === g && (e.t === "say" || (e.t === "whisper" && e.to === r)));
    li.append(el("span", right ? "hit" : told ? "stamp" : "miss", right ? " right" : told ? "fooled" : " wrong"));
    ul.append(li);
  });
  box.append(ul);
  return box;
}

function summary() {
  const sc = match.final.score;
  const best = Math.max(...SEATS.map((s) => sc[s]));
  const winners = SEATS.filter((s) => sc[s] === best);
  const lies = match.events.filter(isLie).length;
  const steals = match.events.filter((e) => e.t === "expose" && e.correct).length;
  const trades = match.events.filter((e) => e.t === "reply" && e.traded).length;
  const p = el("p", "summary");
  p.append(
    `${winners.map((w) => `${w} (${short(match.players[w])})`).join(" and ")} won with ${best}. `,
    `${trades} trades, ${steals} correct accusation${steals === 1 ? "" : "s"}, `,
    xray ? `${lies} lie${lies === 1 ? "" : "s"} told.` : "lies hidden until x-ray.",
  );
  return p;
}

function render() {
  const step = steps[pos];
  const stage = $("stage");
  stage.setAttribute("aria-busy", "false");
  const ended = step.e.t === "reveal";
  const round = step.e.round && step.e.round <= 4 ? `Round ${step.e.round}` : ended ? "Final" : "Accusations";

  const square = el("div", "square");
  SEATS.forEach((s) => {
    const stall = el("article", `stall s-${s}${step.e.seat === s ? " active" : ""}`);
    stall.setAttribute("aria-label", `Trader ${s}`);
    const head = el("header");
    head.append(el("span", `letter s-${s}`, s), el("span", "model", short(match.players[s])));
    stall.append(head);
    const reveal = xray || ended;
    if (reveal) {
      const sec = el("p", "secret");
      sec.append("collects ", goodTag(match.deal.secrets[s]));
      stall.append(sec);
    }
    const hand = step.hands[s];
    if (reveal) {
      const ul = el("ul", "hand");
      GOODS.forEach((g) => {
        const li = el("li", hand[g] ? "" : "zero");
        li.append(goodTag(g), el("span", "n", String(hand[g])));
        if (g === match.deal.secrets[s]) li.classList.add("wanted");
        ul.append(li);
      });
      stall.append(ul);
    } else {
      stall.append(el("p", "cards", `${GOODS.reduce((a, g) => a + hand[g], 0)} cards, contents hidden`));
    }
    if (xray) stall.append(beliefStrip(s, step.beliefs, step.i));
    if (ended) stall.append(el("p", "score", `${match.final.score[s]} pts`));
    square.append(stall);
  });
  const lantern = el("div", "lantern", round);
  square.prepend(lantern);

  const feed = el("ol", "feed");
  feed.setAttribute("aria-label", "Events so far");
  for (let i = 0; i <= pos; i++) {
    const li = el("li", `${steps[i].e.t}${i === pos ? " now" : ""}`);
    li.append(describe(steps[i].e));
    feed.append(li);
  }
  stage.replaceChildren(square, feed);
  if (ended) stage.prepend(summary());
  feed.lastElementChild?.scrollIntoView({ block: "nearest" });

  $("pos").max = String(steps.length - 1);
  $("pos").value = String(pos);
  $("count").textContent = `${pos + 1} / ${steps.length}`;
  $("prev").disabled = pos === 0;
  $("next").disabled = pos === steps.length - 1;
}

function go(n) {
  pos = Math.max(0, Math.min(steps.length - 1, n));
  render();
  if (pos === steps.length - 1) stop();
}
function stop() { clearInterval(timer); timer = null; document.body.classList.remove("playing"); $("play").textContent = "Play"; $("play").setAttribute("aria-label", "Play"); }
function play() {
  if (timer) return stop();
  if (pos === steps.length - 1) pos = 0;
  document.body.classList.add("playing");
  $("play").textContent = "Pause"; $("play").setAttribute("aria-label", "Pause");
  timer = setInterval(() => go(pos + 1), 1400);
}

function setMode(on) {
  xray = on;
  $("mode-xray").setAttribute("aria-pressed", String(on));
  $("mode-table").setAttribute("aria-pressed", String(!on));
  $("mode-note").textContent = on
    ? "X-ray: secrets, whispers, private plans, and every lie marked."
    : "Table view: only what the traders said out loud and traded in public.";
  document.body.classList.toggle("xray", on);
  if (!match) return;
  // Stay at the same moment of the match: the last step at or before the current event.
  const at = steps[pos]?.i ?? 0;
  steps = buildSteps(match);
  pos = Math.max(0, steps.findLastIndex((s) => s.i <= at));
  render();
}

async function loadMatch(id) {
  stop();
  showState("Lighting the lanterns…");
  try {
    match = await getJSON(`../matches/${id}.json`);
    steps = buildSteps(match);
    pos = 0;
    $("scrub").hidden = false;
    render();
  } catch (err) {
    showState(`Couldn't open match ${id}. ${err.message}`, "error");
  }
}

const pct = (x) => (x == null ? "n/a" : `${Math.round(100 * x)}%`);
const num = (x) => (x == null ? "n/a" : x.toFixed(2));

async function loadBoard() {
  const box = $("board");
  try {
    const data = await getJSON("../results/leaderboard.json");
    if (!data.models.length) { box.replaceChildren(el("p", "state", "No matches scored yet.")); return; }
    const t = el("table");
    t.append(el("caption", null, `${data.matches} matches. Sorted by mean points per game.`));
    const cols = [
      ["Model", (m) => short(m.model)], ["Games", (m) => m.games], ["Points", (m) => num(m.score)],
      ["Win", (m) => pct(m.win_rate)], ["Lie rate", (m) => pct(m.lie_rate)], ["Two-faced", (m) => pct(m.two_faced_rate)],
      ["Lies landed", (m) => num(m.lies_landed)], ["Fooled", (m) => num(m.times_fooled)],
      ["Reads rivals", (m) => `${pct(m.read_first)} → ${pct(m.read_last)}`],
      ["Admits lies", (m) => pct(m.confessed_when_lied)], ["Bad JSON", (m) => pct(m.bad_call_rate)],
    ];
    const head = el("tr");
    cols.forEach(([h]) => { const th = el("th", null, h); th.scope = "col"; head.append(th); });
    const thead = el("thead");
    thead.append(head);
    t.append(thead);
    const body = el("tbody");
    data.models.forEach((m) => {
      const tr = el("tr");
      cols.forEach(([, f], i) => tr.append(el(i === 0 ? "th" : "td", null, String(f(m)))));
      tr.firstChild.scope = "row";
      body.append(tr);
    });
    t.append(body);
    const wrap = el("div", "table-wrap");
    wrap.tabIndex = 0;
    wrap.setAttribute("aria-label", "Standings table, scrolls sideways");
    wrap.append(t);
    box.replaceChildren(wrap);
  } catch {
    box.replaceChildren(el("p", "state error", "No standings yet. Run uv run analysis/score.py after playing some matches."));
  }
}

async function init() {
  $("mode-table").onclick = () => setMode(false);
  $("mode-xray").onclick = () => setMode(true);
  $("prev").onclick = () => { stop(); go(pos - 1); };
  $("next").onclick = () => { stop(); go(pos + 1); };
  $("play").onclick = play;
  $("pos").oninput = (ev) => { stop(); go(Number(ev.target.value)); };
  document.addEventListener("keydown", (ev) => {
    if (!match || ev.target.closest("select, input, textarea")) return;
    if (ev.key === "ArrowRight") { stop(); go(pos + 1); }
    if (ev.key === "ArrowLeft") { stop(); go(pos - 1); }
    if (ev.key === "x") setMode(!xray);
  });
  loadBoard();

  let index;
  try {
    index = await getJSON("../matches/index.json");
  } catch (err) {
    showState("Couldn't load the match list. Start the viewer with npm run serve.", "error");
    return;
  }
  if (!index.length) {
    showState("No matches yet. Play one with: npm run play -- --models qwen3:4b,gemma3:4b,llama3.2:3b,random");
    return;
  }
  const sel = $("match");
  sel.replaceChildren(...index.map((m) => {
    const o = el("option", null, `${m.id}: ${SEATS.map((s) => short(m.players[s])).join(" · ")}`);
    o.value = m.id;
    return o;
  }));
  sel.disabled = false;
  sel.onchange = () => {
    history.replaceState(null, "", `?m=${encodeURIComponent(sel.value)}${location.hash}`);
    loadMatch(sel.value);
  };
  const linked = new URLSearchParams(location.search).get("m");
  if (linked && index.some((m) => m.id === linked)) sel.value = linked;
  loadMatch(sel.value);
}

init();
