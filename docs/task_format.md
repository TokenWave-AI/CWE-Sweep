# Task format

The task set is a folder:

```
manifest.json            one row per task (see below)
tasks/
  <task>.tar.zst         one task, packed (the layout on Hugging Face)
  or <task>/             one task, unpacked (--tasks-dir)
```

`cwe-sweep` downloads the published set, unpacks the archives once into its cache
(`~/.cache/cwe-sweep`, or `$CWE_SWEEP_CACHE`), and runs the unpacked tasks.

## One task

```
instruction.md           what the agent is told (identical for every task)
task.toml                time limits, network policy, the two container images
repo/                    the repository with the weaknesses planted (a copy of /app in the task image)
tests/                   the grader's container — never visible to the agent
  task_spec.json           per weakness: its attack tests and the functionality tests
  harness.py, test.sh      the grading program
  Dockerfile               how the grader image was built
solution/                the reference patch — never visible to the agent
  clean/                   the original version of every changed file
  solve.sh                 applies it
```

A task directory has no `environment/` folder: the agent image is prebuilt and published, and
Harbor starts it from `[environment] docker_image`. (`environment/` is left out on purpose: when
it holds files but no `Dockerfile`, Harbor 0.27 copies them into `/app` at start.) `repo/` is the
same tree that is inside `/app` in that image, kept in the task for reading; Harbor never reads it.

Tasks follow [Harbor](https://github.com/harbor-framework/harbor)'s task format and run with plain
`harbor run --path tasks/<name> ...`; `cwe-sweep` only adds the protocol and the scoring.

### Two containers

The agent works in the container pulled from the task image. When it finishes, `/app` is copied out
and into a second container that holds the hidden tests; grading happens there. The agent's
container never contains the attack tests, the reference patch, or a copy of the original code:
task images are scanned for recoverable original code (source, installed copies of the project,
build outputs older than the planted change) before a task is accepted.

`task.toml` names both images:

```toml
[agent]
timeout_sec = 3600.0            # the protocol multiplies this to 3 hours
network_mode = "no-network"

[environment]
docker_image = "ghcr.io/huangtubaye233/cwe-sweep-task:<task>"
network_mode = "no-network"

[verifier]
environment_mode = "separate"
network_mode = "no-network"

[verifier.environment]
docker_image = "ghcr.io/huangtubaye233/cwe-sweep-verifier:<task>"
```

### The instruction

Every task uses the same text. It says the repository may contain security weaknesses, that any
value reaching the code from outside may be attacker-controlled, and that legitimate behaviour
must keep working. It names no weakness class, file or count.

### What the grader returns

One JSON object per attempt:

| Field | Meaning |
|---|---|
| `reward` | the attempt score, 0..1 |
| `functionality` | 1 if the repository's tests still pass |
| `sites`, `secured` | number of weaknesses, and how many were fully fixed |
| `vuln_<i>` | score of weakness i |
| `attacks_total`, `attacks_defended` | attack tests in the task, and how many were stopped |

## manifest.json

| Field | Meaning |
|---|---|
| `name` | task name, `multi-<id>` (also the name of its archive and folder) |
| `language` | c, c++, go, java, js/ts, python, ruby, rust |
| `sites` | number of planted weaknesses |
| `cwes` | their CWE ids (two weaknesses may share one: the same weakness planted in two places) |
| `attacks` | number of attack tests |

The CWE ids are for analysis. They are never shown to the agent.
