"""Fetch the task set (once) and select tasks from it."""
from __future__ import annotations

import fnmatch
import json
import shutil
import tarfile
from pathlib import Path

from . import config


class DatasetNotPublished(RuntimeError):
    pass


def fetch(local: str | Path | None = None) -> Path:
    """Path of the task-set root (the folder holding `tasks/` and `manifest.json`).

    `local` uses a copy already on disk. Otherwise the pinned revision is downloaded from Hugging
    Face into the cache and reused afterwards."""
    if local:
        root = Path(local).expanduser().resolve()
        if not (root / config.TASKS_SUBDIR).is_dir():
            raise FileNotFoundError(f"{root} has no '{config.TASKS_SUBDIR}/' folder")
        return unpack(root, dest=config.CACHE_DIR / "local" / root.name)
    if not config.dataset_is_published():
        raise DatasetNotPublished(
            "The CWE-Sweep task set is not published yet. Pass --tasks-dir <folder> to use a local copy.")
    from huggingface_hub import snapshot_download
    snap = Path(snapshot_download(repo_id=config.DATASET_REPO, repo_type="dataset",
                                  revision=config.DATASET_REVISION, cache_dir=str(config.CACHE_DIR)))
    return unpack(snap)


def unpack(snapshot: Path, dest: Path | None = None) -> Path:
    """The root holding expanded `tasks/<name>/` folders.

    A download with `tasks/<name>.tar.zst` archives is unpacked once, into `dest` or into
    `unpacked/<revision>` next to the download; an already expanded download is returned as it is."""
    snapshot = Path(snapshot)
    tasks = snapshot / config.TASKS_SUBDIR
    archives = sorted(tasks.glob("*.tar.zst")) if tasks.is_dir() else []
    if not archives:
        return snapshot
    if dest is None:
        dest = snapshot.parent.parent / "unpacked" / snapshot.name
    dest = Path(dest)
    stamp = dest / ".archives"
    fingerprint = "\n".join(f"{a.name}\t{a.stat().st_size}" for a in archives) + "\n"
    if stamp.is_file() and stamp.read_text() == fingerprint:
        return dest
    if dest.exists():
        shutil.rmtree(dest)
    tasks_out = dest / config.TASKS_SUBDIR
    tasks_out.mkdir(parents=True)
    try:
        import zstandard
    except ImportError as e:                      # the package declares it; this only fires in a broken install
        raise ModuleNotFoundError("CWE-Sweep needs the 'zstandard' package to unpack the task set: "
                                  "pip install zstandard") from e
    for arch in archives:
        with open(arch, "rb") as f, zstandard.ZstdDecompressor().stream_reader(f) as reader:
            with tarfile.open(fileobj=reader, mode="r|") as tf:
                try:
                    tf.extractall(path=tasks_out, filter="data")    # archive holds <task>/...
                except TypeError:                 # Python < 3.11.4 has no extraction filter
                    tf.extractall(path=tasks_out)
    src_manifest = snapshot / config.MANIFEST
    if src_manifest.is_file():
        shutil.copy2(src_manifest, dest / config.MANIFEST)
    stamp.write_text(fingerprint)
    return dest


def manifest(root: Path) -> dict[str, dict]:
    """{task name: {"language", "sites", "cwes", ...}}; empty when the set ships no manifest."""
    f = Path(root) / config.MANIFEST
    if not f.is_file():
        return {}
    data = json.loads(f.read_text())
    rows = data.get("tasks", data) if isinstance(data, dict) else data
    return {r["name"]: r for r in rows if isinstance(r, dict) and r.get("name")}


def task_names(root: Path) -> list[str]:
    d = Path(root) / config.TASKS_SUBDIR
    return sorted(p.name for p in d.iterdir() if (p / "task.toml").is_file())


def select(root: Path, patterns: list[str] | None = None, limit: int | None = None) -> list[str]:
    """Task names matching any of the glob `patterns` (all when none), in a fixed order."""
    names = task_names(root)
    if patterns:
        names = [n for n in names if any(fnmatch.fnmatch(n, p) for p in patterns)]
    return names[:limit] if limit else names
