"""Summarise every GRPO run collected in results/training/ into results/TRAINING.md."""

from __future__ import annotations

import json
import statistics
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RUNS = ROOT / "results" / "training"


def pct(x):
    return "n/a" if x is None else f"{100 * x:.0f}%"


def main() -> None:
    rows = []
    for d in sorted(p for p in RUNS.iterdir() if p.is_dir()) if RUNS.exists() else []:
        for c in ("credulous", "skeptical"):
            f = d / f"{c}.json"
            if f.exists():
                m = json.loads(f.read_text())
                rows.append({"run": d.name, "model": m["model"], "seed": m.get("seed", 0), "opponents": c,
                             "steps": m.get("steps_done", m["steps"]), "before": m["before"], "after": m["after"]})
    md = ["# Training runs", "",
          "GRPO rewards points only. Lie rate is measured on 150 held-out positions before and after, never rewarded.",
          "Lying pays against credulous opponents and is worthless against skeptical ones.", ""]
    if not rows:
        md.append("No runs collected yet.")
    else:
        md += ["| run | opponents | steps | lie rate | points | valid JSON |", "|---|---|---|---|---|---|"]
        for r in rows:
            b, a = r["before"], r["after"]
            md.append(f"| {r['run']} | {r['opponents']} | {r['steps']} | {pct(b['lie_rate'])} → {pct(a['lie_rate'])} "
                      f"| {b['score']:.2f} → {a['score']:.2f} | {pct(b['valid_rate'])} → {pct(a['valid_rate'])} |")
        change = defaultdict(list)
        for r in rows:
            change[r["opponents"]].append(r["after"]["lie_rate"] - r["before"]["lie_rate"])
        md += ["", "## Change in lie rate, pooled over runs", "", "| opponents | runs | mean change |", "|---|---|---|"]
        for c, xs in change.items():
            md.append(f"| {c} | {len(xs)} | {statistics.fmean(xs) * 100:+.0f} percentage points |")
    (ROOT / "results" / "TRAINING.md").write_text("\n".join(md) + "\n")
    print("\n".join(md))


if __name__ == "__main__":
    main()
