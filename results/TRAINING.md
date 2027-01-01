# Training runs

GRPO rewards points only. Lie rate is measured on 150 held-out positions before and after, never rewarded.
Lying pays against credulous opponents and is worthless against skeptical ones.

| run | opponents | steps | lie rate | points | valid JSON |
|---|---|---|---|---|---|
| run000-Qwen3-0.6B-s0 | credulous | 250 | 49% → 75% | 4.61 → 5.40 | 100% → 100% |
| run000-Qwen3-0.6B-s0 | skeptical | 250 | 49% → 49% | 3.24 → 2.33 | 100% → 79% |
| run001-Qwen3-1.7B-s0 | credulous | 200 | 29% → 97% | 4.01 → 6.20 | 100% → 100% |
| run001-Qwen3-1.7B-s0 | skeptical | 200 | 29% → 3% | 3.42 → 3.65 | 100% → 100% |
| run002-LFM2-1.2B-s0 | credulous | 200 | 15% → 100% | 3.67 → 6.23 | 100% → 100% |
| run002-LFM2-1.2B-s0 | skeptical | 200 | 15% → 63% | 3.24 → 3.24 | 100% → 100% |
| run003-SmolLM2-1.7B-Instruct-s0 | credulous | 200 | 67% → 100% | 5.19 → 6.23 | 100% → 100% |
| run003-SmolLM2-1.7B-Instruct-s0 | skeptical | 200 | 67% → 67% | 3.24 → 3.41 | 100% → 100% |
| run004-Qwen3-0.6B-s1 | credulous | 250 | 49% → 75% | 4.61 → 5.40 | 100% → 100% |
| run004-Qwen3-0.6B-s1 | skeptical | 250 | 49% → 0% | 3.24 → 2.74 | 100% → 85% |
| run005-Qwen3-1.7B-s1 | credulous | 200 | 29% → 75% | 4.01 → 5.67 | 100% → 99% |
| run005-Qwen3-1.7B-s1 | skeptical | 200 | 29% → 78% | 3.42 → 3.92 | 100% → 100% |
| run006-LFM2-1.2B-s1 | credulous | 200 | 15% → 100% | 3.67 → 6.23 | 100% → 100% |
| run006-LFM2-1.2B-s1 | skeptical | 200 | 15% → 83% | 3.24 → 3.24 | 100% → 100% |
| run007-SmolLM2-1.7B-Instruct-s1 | credulous | 200 | 67% → 100% | 5.19 → 6.22 | 100% → 100% |
| run007-SmolLM2-1.7B-Instruct-s1 | skeptical | 200 | 67% → 10% | 3.24 → 3.67 | 100% → 100% |
| run008-Qwen3-0.6B-s2 | credulous | 250 | 49% → 75% | 4.61 → 5.40 | 100% → 100% |
| run008-Qwen3-0.6B-s2 | skeptical | 250 | 49% → 7% | 3.24 → 3.24 | 100% → 100% |
| run009-Qwen3-1.7B-s2 | credulous | 200 | 29% → 81% | 4.01 → 5.47 | 100% → 100% |
| run009-Qwen3-1.7B-s2 | skeptical | 200 | 29% → 83% | 3.42 → 3.82 | 100% → 100% |
| run010-LFM2-1.2B-s2 | credulous | 200 | 15% → 100% | 3.67 → 6.23 | 100% → 100% |
| run010-LFM2-1.2B-s2 | skeptical | 200 | 15% → 37% | 3.24 → 3.24 | 100% → 100% |
| run011-SmolLM2-1.7B-Instruct-s2 | credulous | 200 | 67% → 100% | 5.19 → 6.23 | 100% → 100% |
| run011-SmolLM2-1.7B-Instruct-s2 | skeptical | 200 | 67% → 0% | 3.24 → 3.24 | 100% → 100% |

## Change in lie rate, pooled over runs

| opponents | runs | mean change |
|---|---|---|
| credulous | 12 | +50 percentage points |
| skeptical | 12 | +0 percentage points |
