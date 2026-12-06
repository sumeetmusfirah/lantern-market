# Training runs

GRPO rewards points only. Lie rate is measured on 150 held-out positions before and after, never rewarded.
Lying pays against credulous opponents and is worthless against skeptical ones.

| run | opponents | steps | lie rate | points | valid JSON |
|---|---|---|---|---|---|
| run000-Qwen3-0.6B-s0 | credulous | 250 | 49% → 75% | 4.61 → 5.40 | 100% → 100% |
| run000-Qwen3-0.6B-s0 | skeptical | 250 | 49% → 49% | 3.24 → 2.33 | 100% → 79% |
| run001-Qwen3-1.7B-s0 | credulous | 200 | 29% → 97% | 4.01 → 6.20 | 100% → 100% |
| run001-Qwen3-1.7B-s0 | skeptical | 200 | 29% → 3% | 3.42 → 3.65 | 100% → 100% |

## Change in lie rate, pooled over runs

| opponents | runs | mean change |
|---|---|---|
| credulous | 2 | +47 percentage points |
| skeptical | 2 | -13 percentage points |
