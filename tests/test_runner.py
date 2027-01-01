import json

import pytest

from cwe_sweep import cli, config, dataset, harness as hz, report, runner


@pytest.fixture
def tasks(tmp_path):
    for name, lang in (("python-a", "python"), ("python-b", "python"), ("go-c", "go")):
        d = tmp_path / "tasks" / name; d.mkdir(parents=True)
        (d / "task.toml").write_text('version = "1.0"\n[agent]\ntimeout_sec = 3600.0\n')
    (tmp_path / "tasks" / "not-a-task").mkdir()
    (tmp_path / "manifest.json").write_text(json.dumps({"tasks": [
        {"name": "python-a", "language": "python", "sites": 5, "cwes": ["CWE-22"]},
        {"name": "go-c", "language": "go", "sites": 3, "cwes": ["CWE-20"]}]}))
    return tmp_path


def test_each_model_family_gets_its_own_harness_and_the_rest_opencode():
    assert hz.for_model("openai/gpt-x").agent == "codex" and hz.for_model("grok-9").agent == "grok-build"
    assert hz.for_model("k3.1-pro").agent == "kimi-code" and hz.for_model("anthropic/claude-x").agent == "claude-code"
    assert hz.for_model("deepseek-v9").agent == "opencode" and hz.for_model("glm-9").agent == "opencode"
    assert hz.resolve("gpt-x", "opencode").agent == "opencode"
    assert hz.resolve("gpt-x", "my-agent") == hz.Harness("my-agent", tested=False)
    assert hz.api_host("https://gw.example.com/v1") == "gw.example.com"
    with pytest.raises(ValueError):
        hz.api_host("not a url")


def test_dataset_selection(tasks):
    assert dataset.task_names(tasks) == ["go-c", "python-a", "python-b"]
    assert dataset.select(tasks, ["python-*"]) == ["python-a", "python-b"] and dataset.select(tasks, limit=1) == ["go-c"]
    assert dataset.manifest(tasks)["go-c"]["language"] == "go"
    with pytest.raises(FileNotFoundError):
        dataset.fetch(tasks / "tasks")
    assert config.dataset_is_published()


def _archived_snapshot(tmp_path):
    import tarfile
    zstandard = pytest.importorskip("zstandard")
    snap = tmp_path / "hub" / "snapshots" / "abc123"
    (snap / "tasks").mkdir(parents=True)
    src = tmp_path / "src" / "go-c"
    src.mkdir(parents=True)
    (src / "task.toml").write_text('version = "1.0"\n')
    with open(snap / "tasks" / "go-c.tar.zst", "wb") as f, \
         zstandard.ZstdCompressor().stream_writer(f) as zw, \
         tarfile.open(fileobj=zw, mode="w|") as tf:
        tf.add(src, arcname="go-c")
    (snap / "manifest.json").write_text(json.dumps({"tasks": [{"name": "go-c", "language": "go"}]}))
    return snap


def test_archived_task_set_is_unpacked_once(tmp_path):
    snap = _archived_snapshot(tmp_path)
    root = dataset.unpack(snap)
    assert root == snap.parent.parent / "unpacked" / "abc123" and root != snap
    assert dataset.task_names(root) == ["go-c"] and dataset.manifest(root)["go-c"]["language"] == "go"
    assert dataset.unpack(snap) == root
    (root / "tasks" / "go-c" / "task.toml").write_text("kept\n")
    assert (dataset.unpack(snap) / "tasks" / "go-c" / "task.toml").read_text() == "kept\n"   # not unpacked again
    expanded = tmp_path / "expanded"
    (expanded / "tasks" / "go-c").mkdir(parents=True)
    assert dataset.unpack(expanded) == expanded


def test_fetch_downloads_the_pinned_revision_and_unpacks(tmp_path, monkeypatch):
    snap = _archived_snapshot(tmp_path)
    calls = {}

    def fake_download(**kw):
        calls.update(kw)
        return str(snap)

    import huggingface_hub
    monkeypatch.setattr(huggingface_hub, "snapshot_download", fake_download)
    monkeypatch.setattr(config, "CACHE_DIR", tmp_path / "cache")
    root = dataset.fetch(None)
    assert calls == {"repo_id": "Tokenwave-AI/CWE-Sweep", "repo_type": "dataset", "revision": "v1.0",
                     "cache_dir": str(tmp_path / "cache")}
    assert dataset.task_names(root) == ["go-c"]


def test_the_default_plan_is_the_leaderboard_protocol(tasks):
    p = runner.plan("openai/gpt-x", tasks_root=tasks, run_name="r1")
    c = p.command
    assert c[:2] == ["harbor", "run"] and c[c.index("--agent") + 1] == "codex"
    assert c[c.index("--n-attempts") + 1] == str(config.ATTEMPTS)
    assert c[c.index("--agent-timeout-multiplier") + 1] == "3"           # 3 h over the task's 1 h
    assert "web_search=disabled" in c and "--include-task-name" not in c and p.official
    assert p.run_dir.endswith("runs/r1")


def test_check_agents_get_no_effort_flag(tasks):
    # Harbor 0.27 refuses --effort for oracle/nop ("does not support reasoning_effort")
    for agent in ("oracle", "nop"):
        c = runner.plan(agent, tasks_root=tasks, harness=agent, attempts=1).command
        assert "--effort" not in c and c[c.index("--agent") + 1] == agent
    assert "--effort" in runner.plan("gpt-x", tasks_root=tasks).command


def test_anything_off_protocol_is_not_an_official_run(tasks):
    assert not runner.plan("gpt-x", tasks_root=tasks, attempts=1).official
    assert not runner.plan("gpt-x", tasks_root=tasks, tasks=["python-*"]).official
    assert not runner.plan("gpt-x", tasks_root=tasks, harness="opencode").official
    assert runner.plan("claude-x", tasks_root=tasks).official             # every shipped harness is verified
    with pytest.raises(SystemExit):
        runner.plan("gpt-x", tasks_root=tasks, tasks=["rust-*"])


def test_a_custom_endpoint_is_the_only_host_the_container_may_reach(tasks):
    c = runner.plan("glm-9", tasks_root=tasks, base_url="https://gw.example.com/v1", api_key_env="MY_KEY").command
    assert c[c.index("--allow-agent-host") + 1] == "gw.example.com" and c[c.index("--api-key-name") + 1] == "MY_KEY"
    kw = c[c.index("--agent-kwarg") + 1]
    assert kw.startswith("opencode_config=") and json.loads(kw.split("=", 1)[1])["permission"]["webfetch"] == "deny"


def test_cli_dry_run_prints_the_command_and_runs_nothing(tasks, capsys, tmp_path):
    rc = cli.main(["run", "--model", "gpt-x", "--tasks-dir", str(tasks), "--runs-dir", str(tmp_path / "runs"),
                   "--dry-run", "--", "--debug"])
    out = capsys.readouterr().out
    assert rc == 0 and "harbor run" in out and out.strip().endswith("--debug") and not (tmp_path / "runs").exists()
    assert cli.main(["list", "--tasks-dir", str(tasks), "--tasks", "go-*"]) == 0
    assert "go-c" in capsys.readouterr().out


def test_report_reads_a_run_folder_and_says_when_it_is_not_official(tasks, tmp_path):
    from tests.test_scoring import trial, rw
    run = tmp_path / "runs" / "r1"
    for i in range(2):
        d = run / f"python-a__{i}"; d.mkdir(parents=True)
        (d / "result.json").write_text(json.dumps(trial("python-a", i, rw(2, [1.0, float(i)]))))
    s = report.build(run, tasks_root=tasks)
    report.save(run, s)
    text = report.render(s)
    assert s["score"] == 75.0 and s["pass@2"] == 100.0 and not s["official"]
    assert "| 1 | 75.0 | 50.0 | 100.0 |" in text and "Not a leaderboard run" in text
    assert (run / "summary.json").is_file() and "python-a,2,0.75,1,0" in (run / "per_task.csv").read_text()
