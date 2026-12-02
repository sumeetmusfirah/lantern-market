# Body of the Kaggle kernel. kaggle_cycle.py prepends a CONFIG = {...} line and pushes it.
# Runs both opponent conditions for one model and leaves small JSON files in /kaggle/working.
import json
import shutil
import subprocess
import time
from pathlib import Path

CONFIG = globals().get("CONFIG", {"model": "Qwen/Qwen3-0.6B", "steps": 20, "seed": 0, "minutes": 20, "repo": "https://github.com/sumeetmusfirah/lantern-market.git"})
work = Path("/kaggle/working")
repo = Path("/kaggle/tmp/lm")
(work / "config.json").write_text(json.dumps(CONFIG, indent=1))

subprocess.run("pip install -q -U trl peft datasets transformers accelerate", shell=True, check=True)
subprocess.run(["git", "clone", "-q", "--depth", "1", CONFIG["repo"], str(repo)], check=True)

for opponents in ["credulous", "skeptical"]:
    out = Path("/kaggle/tmp/out") / opponents
    t0 = time.time()
    r = subprocess.run(
        ["python", str(repo / "train/grpo.py"), "--model", CONFIG["model"], "--opponents", opponents,
         "--steps", str(CONFIG["steps"]), "--seed", str(CONFIG["seed"]), "--minutes", str(CONFIG["minutes"]),
         "--out", str(out)],
        capture_output=True, text=True,
    )
    if r.returncode == 0 and (out / "metrics.json").exists():
        m = json.loads((out / "metrics.json").read_text())
        m["wall_minutes"] = round((time.time() - t0) / 60, 1)
        (work / f"{opponents}.json").write_text(json.dumps(m))
    else:
        (work / f"{opponents}.error.txt").write_text((r.stdout[-4000:] + "\n---\n" + r.stderr[-8000:]))
    shutil.rmtree(out, ignore_errors=True)
