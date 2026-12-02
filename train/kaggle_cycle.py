"""Keeps GRPO runs going on Kaggle with no one watching. Called daily by .github/workflows/train.yml.

Each call: if a run is pending, check it. When it finishes, download its JSON into
results/training/ and record it. Then, if nothing is running and enough time has passed,
launch the next config from train/schedule.json. State lives in results/training/state.json.

Needs KAGGLE_USERNAME plus KAGGLE_API_TOKEN (or a legacy KAGGLE_KEY). Without them it does nothing.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "results" / "training"
STATE = OUT / "state.json"
SLUG = "lantern-market-grpo"
MAX_FAILS = 3


def now() -> datetime:
    return datetime.now(timezone.utc)


def kaggle(*args: str) -> str:
    r = subprocess.run(["kaggle", *args], capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"kaggle {' '.join(args)}: {r.stderr.strip() or r.stdout.strip()}")
    return r.stdout


def status(kernel: str) -> str:
    s = kaggle("kernels", "status", kernel).lower()
    for word in ("complete", "error", "cancel", "running", "queued"):
        if word in s:
            return word
    return s.strip()


def collect(kernel: str, run: dict) -> bool:
    """Download outputs into results/training/<name>/. True if at least one condition succeeded."""
    dest = OUT / run["name"]
    dest.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        kaggle("kernels", "output", kernel, "-p", tmp)
        for f in Path(tmp).iterdir():
            if f.suffix in (".json", ".txt") and f.stat().st_size < 5_000_000:
                shutil.copy(f, dest / f.name)
    return any((dest / f"{c}.json").exists() for c in ("credulous", "skeptical"))


def launch(user: str, cfg: dict, slug: str = SLUG) -> None:
    body = (ROOT / "train" / "kaggle_run.py").read_text()
    with tempfile.TemporaryDirectory() as tmp:
        Path(tmp, "run.py").write_text(f"CONFIG = {json.dumps(cfg)}\n\n{body}")
        Path(tmp, "kernel-metadata.json").write_text(json.dumps({
            "id": f"{user}/{slug}", "title": slug, "code_file": "run.py", "language": "python",
            "kernel_type": "script", "is_private": True, "enable_gpu": True, "enable_internet": True,
            "dataset_sources": [], "competition_sources": [], "kernel_sources": [],
        }))
        print(kaggle("kernels", "push", "-p", tmp))


def main() -> int:
    user = os.environ.get("KAGGLE_USERNAME")
    if not user or not (os.environ.get("KAGGLE_KEY") or os.environ.get("KAGGLE_API_TOKEN")):
        print("No Kaggle credentials; nothing to do.")
        return 0
    kernel = f"{user}/{SLUG}"
    schedule = json.loads((ROOT / "train" / "schedule.json").read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    state = json.loads(STATE.read_text()) if STATE.exists() else {"next": 0, "pending": None, "fails": 0, "history": []}

    if state.get("paused"):
        print(f"Paused: {state['paused']}. Delete 'paused' from {STATE.relative_to(ROOT)} to resume.")
        return 0

    p = state["pending"]
    if p:
        st = status(kernel)
        print(f"{p['name']}: {st}")
        if st in ("running", "queued"):
            return 0
        ok = st == "complete" and collect(kernel, p)
        if not ok and st == "complete":
            print("Finished but produced no metrics; see the .error.txt files.")
        state["history"].append({**p, "status": "ok" if ok else st, "finished_at": now().isoformat()})
        state["pending"] = None
        state["fails"] = 0 if ok else state.get("fails", 0) + 1
        if state["fails"] >= MAX_FAILS:
            state["paused"] = f"{MAX_FAILS} failed runs in a row"

    # Only successful runs start the quota gap; a crash from a code bug can be retried next day.
    last = max((h["pushed_at"] for h in state["history"] if h["status"] == "ok"), default=None)
    gap = timedelta(hours=schedule["min_gap_hours"])
    if not state["pending"] and not state.get("paused") and (last is None or now() - datetime.fromisoformat(last) >= gap):
        k = state["next"]
        runs = schedule["runs"]
        spec, seed = runs[k % len(runs)], k // len(runs)
        name = f"run{k:03d}-{spec['model'].split('/')[-1]}-s{seed}"
        cfg = {"model": spec["model"], "steps": spec["steps"], "seed": seed,
               "minutes": schedule["minutes_per_condition"], "repo": f"https://github.com/{os.environ.get('GITHUB_REPOSITORY', 'sumeetmusfirah/lantern-market')}.git"}
        launch(user, cfg)
        state["pending"] = {"name": name, "index": k, "config": cfg, "pushed_at": now().isoformat()}
        state["next"] = k + 1
        print(f"Launched {name}")

    STATE.write_text(json.dumps(state, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
