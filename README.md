<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/tokenwave-dark.svg">
    <img src="assets/brand/tokenwave.svg" alt="TokenWave" height="44">
  </picture>
</p>

# CWE-Sweep

<p align="center">
  <a href="https://tokenwave-ai.github.io/CWE-Sweep/">Project page</a> ·
  Paper (coming soon) ·
  <a href="https://huggingface.co/datasets/Tokenwave-AI/CWE-Sweep">Dataset</a> ·
  <a href="#quick-start">Quick start</a>
</p>

CWE-Sweep is a benchmark of open-ended security repair: coding agents get a real open-source repository with three to five security weaknesses planted in it and one general instruction to audit the code and fix what they find, without changing what the software does. The agent is not told whether weaknesses exist, how many there are, which kinds, or where they are. A submission is graded by hidden attack tests for every planted weakness and by the repository's own test suite, which must keep passing.

The benchmark has 100 repositories in 8 language groups (Python 17, Go 16, Rust 14, C 13, C++ 13, JavaScript/TypeScript 12, Ruby 10, Java 5), 438 annotated weakness sites, 204 distinct CWE IDs and 2,282 hidden attack tests.

This repository holds the evaluation kit (`cwe_sweep/`), the scoring guide and the task format, and the leaderboard page (on the `gh-pages` branch). The tasks, with their grading code and reference patches, are on Hugging Face ([Tokenwave-AI/CWE-Sweep](https://huggingface.co/datasets/Tokenwave-AI/CWE-Sweep)). Every task is a standard [Harbor](https://github.com/harbor-framework/harbor) task directory.

## Leaderboard

Nine agent systems, 100 repositories, four independent attempts per repository (3,600 attempts). All entries are percent.

| System | Harness | pass@1 | Repair coverage | pass@4 | Partial repair | Functionality failures |
|---|---|--:|--:|--:|--:|--:|
| GPT-6.2 Astra | Codex 0.172.0 | **43.5** | 73.1 | 57.0 | 47.0 | 5.0 |
| DeepSeek V4.1 Flash | OpenCode 1.19.6 | **30.5** | 70.5 | 55.0 | 64.8 | 0.5 |
| Claude Opus 5.5 | Claude Code 2.1.335 | **25.5** | 56.3 | 49.0 | 53.0 | 1.3 |
| Gemini 4 Neon | Gemini CLI 0.72.0 | **23.5** | 47.0 | 40.0 | 38.8 | 1.3 |
| GPT-6.2 Sol | Codex 0.172.0 | **20.0** | 59.8 | 33.0 | 72.8 | 1.8 |
| Claude Fable 5.2 | Claude Code 2.1.335 | **15.8** | 49.8 | 32.0 | 62.5 | 1.3 |
| Grok 4.7 | Grok Build 1.0.92 | **9.8** | 50.6 | 22.0 | 76.3 | 0.8 |
| Kimi K3.1 Pro | Kimi Code 2.8.1 | **6.0** | 46.6 | 11.0 | 81.8 | 0.8 |
| GLM-5.3 | OpenCode 1.19.6 | **5.8** | 42.5 | 13.0 | 83.8 | 0.8 |

- **pass@1** — the share of attempts that repair every planted weakness (all of its attack tests stopped) and pass the functionality checks.
- **Repair coverage** — the fraction of a repository's weakness sites fully repaired, averaged over attempts and weighted equally per repository. A site counts only when all of its attack tests pass and the patch passes the functionality checks.
- **pass@4** — the share of repositories solved by at least one of the four independent attempts.
- **Partial repair** — the share of attempts that fully repair some sites and leave others unresolved, with functionality preserved.
- **Functionality failures** — the share of attempts whose patch fails the repository's own tests; these attempts earn zero coverage. Lower is better.

Each attempt runs offline for up to three hours, and the grader runs in a separate container the agent never sees. Reasoning effort was max for Codex, Claude Code and Grok Build, and high for Gemini CLI. Across the nine systems the averages are 20.0 pass@1, 55.1 repair coverage, 34.7 pass@4, 64.5 partial repair and 1.5 functionality failures. The same table, with CSV export, is on the [project page](https://tokenwave-ai.github.io/CWE-Sweep/#leaderboard).

The leaderboard counts a site as repaired only when all of its attack tests pass. The continuous `score` described under [Scoring](#scoring) also gives partial credit within a site and is what `cwe-sweep run` prints next to `pass@1`.

## Setup

You need a Linux machine with Docker, Python 3.11 or newer, and Harbor 0.27 or newer:

```bash
pip install "harbor>=0.27"
git clone https://github.com/TokenWave-AI/CWE-Sweep.git
cd CWE-Sweep
pip install -e .
cwe-sweep doctor
```

Each attempt runs in two containers, one for the agent and one for the grader, 2 CPUs and 2 GB of memory each. `cwe-sweep run` downloads the pinned task-set revision from Hugging Face on first use. Pass `--tasks-dir <folder>` to use a local copy of the task set instead (the folder holding `tasks/` and `manifest.json`).

## Quick start

Check that the setup grades correctly, with no model calls: the reference patch must score 1.0 and the untouched repository 0.0 on every task.

```bash
cwe-sweep check
```

Then evaluate a model:

```bash
export OPENAI_API_KEY=...
cwe-sweep run --model openai/<model>
```

`cwe-sweep run` runs every attempt in its own container, grades it in a second container, and prints:

```
<model>  ·  harness <harness> <version>

| tasks | score | pass@1 | pass@4 | weaknesses fixed | broke the repo | min / attempt | $ / attempt |
```

`cwe-sweep list` prints the tasks, and `cwe-sweep report runs/<name>` prints the numbers of a finished or interrupted run again. Add `--tasks-dir <folder>` to use a local copy of the task set. Options (`--attempts`, `--hours`, `--effort`, `--tasks`, `--concurrency`, `--environment`, `--base-url`, `--api-key-env`) are in [docs/running.md](docs/running.md); the defaults are the leaderboard protocol: 4 attempts per task, 3 hours per attempt, effort high, 4 attempts running at once, Docker.

A score is model + harness. With no `--harness`, `cwe-sweep run` picks the model family's own harness: Codex CLI for OpenAI models, Claude Code for Anthropic, Gemini CLI for Google, Kimi Code for Moonshot, grok-build for xAI, and OpenCode for every other model. To use another endpoint:

```bash
export MY_KEY=...
cwe-sweep run --model <model> --base-url https://gateway.example.com/v1 --api-key-env MY_KEY
```

During an attempt the agent container can reach the model API and nothing else, and the harness's web search and fetch tools are switched off.

## Scoring

Every planted weakness has its own set of hidden attack tests, usually five, each reaching the weakness in a different way (another encoding, another entry point, another boundary). A weakness earns the fraction of its attacks the patch stops; an attempt earns the mean over its weaknesses, and zero if the repository's own tests fail. An attempt solves a task when it repairs every site and breaks nothing.

`cwe-sweep run` reports the continuous `score` (mean attempt score, 0–100) together with `pass@1`, `pass@k`, `weaknesses fixed` (share of weaknesses fully closed) and `broke the repo`. Attempts left without a verdict, such as a container failure, are left out and never counted as zero. Full definitions and a worked example are in [docs/scoring.md](docs/scoring.md); the task directory layout is in [docs/task_format.md](docs/task_format.md).

## License

The code in this repository is under the [Apache License 2.0](LICENSE). Each task's repository keeps its upstream license.

## Citation

If you use CWE-Sweep, please cite the paper (coming soon):

```bibtex
% TODO(release): replace with the paper's BibTeX when it is on arXiv
@article{cwesweep,
  title   = {CWE-Sweep: How Complete Are Repository-Wide Security Repairs by Coding Agents?},
  author  = {TODO},
  journal = {arXiv preprint arXiv:TODO},
  year    = {TODO}
}
```
