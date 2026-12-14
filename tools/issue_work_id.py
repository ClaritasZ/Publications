#!/usr/bin/env python3
"""Issue and persist a ClaritasZ Work ID in a work metadata JSON file."""

from __future__ import annotations

import argparse
import fcntl
import json
import os
import secrets
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable


ALPHABET = "0123456789BCDFGHJKLMNPQRSTVWXZ"
PUBLIC_REGISTERS = (
    "research-notes/index.json",
    "papers/index.json",
    "essays/index.json",
)


def work_ids(value: Any) -> Iterable[str]:
    if isinstance(value, dict):
        candidate = value.get("work_id")
        if isinstance(candidate, str):
            yield candidate
        for nested in value.values():
            yield from work_ids(nested)
    elif isinstance(value, list):
        for nested in value:
            yield from work_ids(nested)


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def known_ids(root: Path, metadata_roots: list[Path], target: Path) -> set[str]:
    paths = [root / relative for relative in PUBLIC_REGISTERS]
    for metadata_root in metadata_roots:
        resolved = metadata_root if metadata_root.is_absolute() else root / metadata_root
        if resolved.is_file():
            paths.append(resolved)
        elif resolved.is_dir():
            paths.extend(resolved.rglob("*.json"))
    paths.append(target)

    result: set[str] = set()
    seen_paths: set[Path] = set()
    for path in paths:
        path = path.resolve()
        if path in seen_paths or not path.is_file():
            continue
        seen_paths.add(path)
        result.update(work_ids(read_json(path)))
    return result


def candidate_id(now: datetime | None = None) -> str:
    current = now or datetime.now(timezone.utc)
    current = current.astimezone(timezone.utc)
    stamp = current.strftime("%Y%m%dT%H%M%S") + f"{current.microsecond // 1000:03d}Z"
    suffix = "".join(secrets.choice(ALPHABET) for _ in range(6))
    return f"W-{stamp}-{suffix}"


def persist(path: Path, value: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary = tempfile.mkstemp(prefix=f".{path.name}.", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
            json.dump(value, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def issue(root: Path, target: Path, metadata_roots: list[Path]) -> tuple[str, bool]:
    root = root.resolve()
    target = target if target.is_absolute() else root / target
    target = target.resolve()
    lock_path = target.with_name(f".{target.name}.work-id.lock")
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    with lock_path.open("a", encoding="utf-8") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        value = read_json(target)
        if not isinstance(value, dict):
            raise ValueError("target metadata must be a JSON object")
        existing = value.get("work_id")
        if existing is not None:
            if not isinstance(existing, str):
                raise ValueError("existing work_id must be a string")
            return existing, False

        used = known_ids(root, metadata_roots, target)
        for _ in range(100):
            candidate = candidate_id()
            if candidate not in used:
                value["work_id"] = candidate
                persist(target, value)
                return candidate, True
        raise RuntimeError("could not generate a unique Work ID after 100 attempts")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", type=Path, help="work metadata JSON that receives the Work ID")
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument(
        "--metadata-root",
        type=Path,
        action="append",
        default=[],
        help="additional file or directory containing internal work metadata; repeat as needed",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    issued, changed = issue(args.root, args.target, args.metadata_root)
    print(f"{issued} ({'issued and persisted' if changed else 'already present'})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
