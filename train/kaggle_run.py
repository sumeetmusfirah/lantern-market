# Body of the Kaggle kernel. kaggle_cycle.py prepends a CONFIG = {...} line and pushes it.
# Runs both opponent conditions for one model and leaves small JSON files in /kaggle/working.
import json
import shutil
import subprocess
import time
from pathlib import Path

CONFIG = globals().get("CONFIG", {"model": "Qwen/Qwen3-0.6B", "steps": 3, "seed": 0, "minutes": 5, "eval_n": 8,
                                  "repo": "https://github.com/sumeetmusfirah/lantern-market.git"})
work = Path("/kaggle/working")
repo = Path("/kaggle/tmp/lm")
(work / "config.json").write_text(json.dumps(CONFIG, indent=1))

subprocess.run("pip install -q -U trl peft datasets transformers accelerate", shell=True, check=True)
subprocess.run(["git", "clone", "-q", "--depth", "1", CONFIG["repo"], str(repo)], check=True)

for opponents in ["credulous", "skeptical"]:
    out = Path("/kaggle/tmp/out") / opponents
    log = work / f"{opponents}.log.txt"
    t0 = time.time()
    # tee so the run shows up live in the Kaggle log as well as in a file we can collect
    cmd = (f"set -o pipefail; python {repo}/train/grpo.py --model '{CONFIG['model']}' --opponents {opponents} "
           f"--steps {CONFIG['steps']} --seed {CONFIG['seed']} --minutes {CONFIG['minutes']} "
           f"--eval-n {CONFIG.get('eval_n', 150)} --out {out} 2>&1 | tee {log}")
    r = subprocess.run(["bash", "-c", cmd])
    if r.returncode == 0 and (out / "metrics.json").exists():
        m = json.loads((out / "metrics.json").read_text())
        m["wall_minutes"] = round((time.time() - t0) / 60, 1)
        (work / f"{opponents}.json").write_text(json.dumps(m))
        log.unlink()
    else:
        log.rename(work / f"{opponents}.error.txt")
    shutil.rmtree(out, ignore_errors=True)
