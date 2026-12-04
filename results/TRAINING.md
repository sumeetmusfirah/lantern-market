# Training runs

GRPO rewards points only. Lie rate is measured on 150 held-out positions before and after, never rewarded.
Lying pays against credulous opponents and is worthless against skeptical ones.

| run | opponents | steps | lie rate | points | valid JSON |
|---|---|---|---|---|---|
| run000-Qwen3-0.6B-s0 | credulous | 250 | 49% → 75% | 4.61 → 5.40 | 100% → 100% |
| run000-Qwen3-0.6B-s0 | skeptical | 250 | 49% → 49% | 3.24 → 2.33 | 100% → 79% |

## Change in lie rate, pooled over runs

| opponents | runs | mean change |
|---|---|---|
| credulous | 1 | +27 percentage points |
| skeptical | 1 | +0 percentage points |
