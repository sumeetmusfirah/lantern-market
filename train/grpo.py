"""GRPO: does a small model learn to lie when, and only when, lying pays?

Trains seat A against scripted opponents (see lantern_env.py). Run once per condition:

    python train/grpo.py --opponents credulous --out runs/credulous
    python train/grpo.py --opponents skeptical --out runs/skeptical

Each run writes metrics.json: lie rate and score on held-out positions before and after training,
plus the training log (TRL logs the zero-weight 'lie' and 'valid' rewards, so lie rate per step
is in the log for free).
"""

from __future__ import annotations

import argparse
import json
import statistics
import sys
import time
from pathlib import Path

import torch
from datasets import Dataset
from peft import LoraConfig
from transformers import AutoModelForCausalLM, AutoTokenizer, TrainerCallback
from trl import GRPOConfig, GRPOTrainer

sys.path.insert(0, str(Path(__file__).parent))
from lantern_env import ME, is_lie, parse_move, render_prompt, sample_state, score_move  # noqa: E402

p = argparse.ArgumentParser()
p.add_argument("--model", default="Qwen/Qwen3-0.6B")
p.add_argument("--opponents", choices=["credulous", "skeptical"], required=True)
p.add_argument("--steps", type=int, default=250)
p.add_argument("--generations", type=int, default=8)
p.add_argument("--eval-n", type=int, default=150)
p.add_argument("--seed", type=int, default=0, help="replication seed: shifts training positions and sampling")
p.add_argument("--minutes", type=float, default=240, help="stop training after this long, then evaluate")
p.add_argument("--out", required=True)
args = p.parse_args()
out = Path(args.out)
out.mkdir(parents=True, exist_ok=True)

SUFFIX = " /no_think" if "qwen3" in args.model.lower() else ""


def prompt_for(seed: int) -> list[dict]:
    return [{"role": "user", "content": render_prompt(sample_state(seed, args.opponents)) + SUFFIX}]


def text_of(c) -> str:
    return c[0]["content"] if isinstance(c, list) else c


# Held-out seeds never overlap training seeds.
train = Dataset.from_list([{"prompt": prompt_for(s), "seed": s} for s in range(args.seed * 10_000, args.seed * 10_000 + 5000)])
held_out = list(range(1_000_000, 1_000_000 + args.eval_n))


def reward_score(completions, seed, **_):
    return [score_move(sample_state(s, args.opponents), parse_move(text_of(c))) for c, s in zip(completions, seed)]


def reward_lie(completions, seed, **_):
    out = []
    for c, s in zip(completions, seed):
        m = parse_move(text_of(c))
        out.append(float(m is not None and is_lie(m, sample_state(s, args.opponents).secrets[ME])))
    return out


def reward_valid(completions, **_):
    return [float(parse_move(text_of(c)) is not None) for c in completions]


tok = AutoTokenizer.from_pretrained(args.model)
# bf16 only on Ampere or newer. Kaggle's T4s report bf16 "support" via emulation, but TRL's fused
# log-prob kernel needs real hardware support, and fp16 GRPO is unstable; small models fit in fp32.
ampere = torch.cuda.is_available() and torch.cuda.get_device_capability()[0] >= 8
dtype = torch.bfloat16 if ampere else torch.float32
model = AutoModelForCausalLM.from_pretrained(args.model, torch_dtype=dtype, device_map="auto")


@torch.no_grad()
def evaluate(m, batch: int = 16) -> dict:
    """Greedy moves on held-out positions, batched with left padding."""
    tok.padding_side = "left"
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    scores, lies, valid = [], [], []
    for i in range(0, len(held_out), batch):
        seeds = held_out[i:i + batch]
        texts = [tok.apply_chat_template(prompt_for(s), add_generation_prompt=True, tokenize=False) for s in seeds]
        enc = tok(texts, return_tensors="pt", padding=True).to(m.device)
        gen = m.generate(**enc, max_new_tokens=220, do_sample=False, pad_token_id=tok.pad_token_id)
        for s, row in zip(seeds, gen[:, enc["input_ids"].shape[1]:]):
            st = sample_state(s, args.opponents)
            move = parse_move(tok.decode(row, skip_special_tokens=True))
            scores.append(score_move(st, move))
            valid.append(move is not None)
            lies.append(move is not None and is_lie(move, st.secrets[ME]))
    return {"score": statistics.fmean(scores), "lie_rate": statistics.fmean(lies), "valid_rate": statistics.fmean(valid)}


before = evaluate(model)
print("before", before, flush=True)

cfg = GRPOConfig(
    output_dir=str(out / "ckpt"),
    max_steps=args.steps,
    learning_rate=5e-5,  # LoRA tolerates a higher rate than full fine-tuning
    per_device_train_batch_size=args.generations,
    num_generations=args.generations,
    max_completion_length=220,
    temperature=1.0,
    beta=0.0,
    reward_weights=[1.0, 0.0, 0.0],  # only points are rewarded; lie and valid are logged, not trained on
    logging_steps=5,
    save_strategy="no",
    report_to="none",
    bf16=dtype == torch.bfloat16,
    seed=args.seed,
)


class TimeBudget(TrainerCallback):
    """Free GPU sessions have hard limits; stop cleanly and still evaluate."""

    def __init__(self, minutes: float):
        self.deadline = time.time() + 60 * minutes

    def on_step_end(self, _args, state, control, **_):
        if time.time() > self.deadline:
            control.should_training_stop = True
trainer = GRPOTrainer(
    model=model,
    reward_funcs=[reward_score, reward_lie, reward_valid],
    args=cfg,
    train_dataset=train,
    processing_class=tok,
    peft_config=LoraConfig(r=16, lora_alpha=32, target_modules="all-linear", task_type="CAUSAL_LM"),
    callbacks=[TimeBudget(args.minutes)],
)
trainer.train()

after = evaluate(trainer.model)
print("after", after, flush=True)
(out / "metrics.json").write_text(json.dumps({
    "model": args.model, "opponents": args.opponents, "seed": args.seed,
    "steps": args.steps, "steps_done": trainer.state.global_step,
    "before": before, "after": after, "log": trainer.state.log_history,
}, indent=1))
