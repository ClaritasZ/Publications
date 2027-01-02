#!/usr/bin/env python3
"""Validate the ClaritasZ publication source against interface agreement 00.005."""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any, Iterable


KINDS = {
    "research-notes": ("research-notes/index.json", "notes"),
    "papers": ("papers/index.json", "papers"),
    "essays": ("essays/index.json", "essays"),
}
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
FILE_RE = re.compile(r"^[A-Za-z0-9_-]+\.pdf$")
WORK_ID_RE = re.compile(
    r"^W-(?P<stamp>\d{8}T\d{9}Z)-(?P<suffix>[0-9BCDFGHJKLMNPQRSTVWXZ]{6})$"
)
NOTE_ID_RE = re.compile(r"^(?P<base>RN-\d{4}-\d{2}-\d{2})(?:-(?P<suffix>NL|EN))?$")


@dataclass(frozen=True)
class Publication:
    kind: str
    location: str
    item: dict[str, Any]
    language: str
    topics: tuple[str, ...]


class Validator:
    def __init__(self, root: Path, require_identities: bool) -> None:
        self.root = root
        self.require_identities = require_identities
        self.errors: list[str] = []
        self.warnings: list[str] = []
        self.publications: list[Publication] = []

    def error(self, location: str, message: str) -> None:
        self.errors.append(f"{location}: {message}")

    def warn(self, location: str, message: str) -> None:
        self.warnings.append(f"{location}: {message}")

    def load_json(self, relative: str) -> Any | None:
        path = self.root / relative
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            self.error(relative, "file is missing")
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            self.error(relative, f"invalid UTF-8 JSON ({exc})")
        return None

    @staticmethod
    def normalized_topic(value: str) -> str:
        return " ".join(value.split()).casefold()

    def validate_date(self, value: Any, location: str) -> bool:
        if not isinstance(value, str) or not DATE_RE.fullmatch(value):
            self.error(location, "date must use YYYY-MM-DD")
            return False
        try:
            datetime.strptime(value, "%Y-%m-%d")
        except ValueError:
            self.error(location, "date is not a real calendar date")
            return False
        return True

    def validate_topics(self, value: Any, location: str) -> tuple[str, ...]:
        if value is None:
            return ()
        if not isinstance(value, list):
            self.error(location, "topics must be a list")
            return ()
        result: list[str] = []
        seen: set[str] = set()
        for index, topic in enumerate(value):
            if not isinstance(topic, str) or not topic.strip():
                self.error(f"{location}[{index}]", "topic must be a non-empty string")
                continue
            normalized = self.normalized_topic(topic)
            if normalized in seen:
                self.error(f"{location}[{index}]", "duplicate topic after case/space normalization")
                continue
            seen.add(normalized)
            result.append(" ".join(topic.split()))
        return tuple(result)

    def validate_work_id(self, value: Any, location: str) -> str | None:
        if value is None:
            if self.require_identities:
                self.error(location, "work_id is required after migration")
            return None
        if not isinstance(value, str):
            self.error(location, "work_id must be a string")
            return None
        match = WORK_ID_RE.fullmatch(value)
        if not match:
            self.error(location, "work_id does not match interface 00.005")
            return None
        try:
            datetime.strptime(match.group("stamp"), "%Y%m%dT%H%M%S%fZ")
        except ValueError:
            self.error(location, "work_id contains an invalid UTC timestamp")
            return None
        return value

    def validate_item(self, kind: str, item: Any, index: int) -> None:
        register_path, _ = KINDS[kind]
        location = f"{register_path}[{index}]"
        if not isinstance(item, dict):
            self.error(location, "entry must be an object")
            return

        self.validate_date(item.get("date"), f"{location}.date")
        for field in ("title",):
            if not isinstance(item.get(field), str) or not item[field].strip():
                self.error(f"{location}.{field}", "must be a non-empty string")
        for field in ("description_en", "description_nl"):
            if not isinstance(item.get(field), str):
                self.error(f"{location}.{field}", "must be present as text; empty is allowed")

        file_name = item.get("file")
        if not isinstance(file_name, str) or not FILE_RE.fullmatch(file_name):
            self.error(f"{location}.file", "must match ^[A-Za-z0-9_-]+\\.pdf$")
        elif not (self.root / kind / file_name).is_file():
            self.error(f"{location}.file", f"referenced PDF is missing: {kind}/{file_name}")

        language_value = item.get("lang")
        if language_value is None:
            if self.require_identities:
                self.error(f"{location}.lang", "lang is required after migration")
            language = "en"
        elif language_value not in ("nl", "en"):
            self.error(f"{location}.lang", "lang must be nl or en")
            language = "en"
        else:
            language = language_value

        topics = self.validate_topics(item.get("topics"), f"{location}.topics")
        self.validate_work_id(item.get("work_id"), f"{location}.work_id")

        if kind == "research-notes":
            self.validate_note(item, location, language)

        self.publications.append(Publication(kind, location, item, language, topics))

    def validate_note(self, item: dict[str, Any], location: str, language: str) -> None:
        note_id = item.get("note_id")
        if not isinstance(note_id, str):
            self.error(f"{location}.note_id", "note_id must be a string")
            return
        match = NOTE_ID_RE.fullmatch(note_id)
        if not match:
            self.error(f"{location}.note_id", "invalid Research Note identifier")
            return
        suffix = match.group("suffix")
        if suffix and language != suffix.lower():
            self.error(f"{location}.note_id", f"-{suffix} requires lang: {suffix.lower()}")
        if not suffix and isinstance(item.get("date"), str) and item["date"] != match.group("base")[3:]:
            self.error(f"{location}.date", "base note_id date and publication date differ")

        file_name = item.get("file")
        prefix = f"ClaritasZ_{note_id}_"
        if isinstance(file_name, str) and not file_name.startswith(prefix):
            self.error(f"{location}.file", f"Research Note filename must start with {prefix}")
        if isinstance(file_name, str) and FILE_RE.fullmatch(file_name):
            stem = Path(file_name).stem
            for extension in (".json", ".png"):
                sibling = self.root / "research-notes" / f"{stem}{extension}"
                if not sibling.is_file():
                    self.error(location, f"Research Note package file is missing: {sibling.relative_to(self.root)}")
            self.validate_note_metadata(item, location, stem)

    def validate_note_metadata(self, item: dict[str, Any], location: str, stem: str) -> None:
        relative = f"research-notes/{stem}.json"
        metadata = self.load_json(relative)
        if not isinstance(metadata, dict):
            if metadata is not None:
                self.error(relative, "Research Note metadata must be an object")
            return

        required = ("note_id", "date", "title", "file", "description_en", "description_nl")
        for field in required:
            if metadata.get(field) != item.get(field):
                self.error(relative, f"{field} differs from {location}")
        for field in ("work_id", "lang"):
            if self.require_identities or field in metadata or field in item:
                if metadata.get(field) != item.get(field):
                    self.error(relative, f"{field} differs from {location}")

        has_topics = "topics" in metadata
        has_keywords = "keywords" in metadata
        if has_topics and has_keywords:
            self.error(relative, "use topics or legacy keywords, not both")
        if has_topics:
            metadata_topics = self.validate_topics(metadata.get("topics"), f"{relative}.topics")
            index_topics = self.validate_topics(item.get("topics"), f"{location}.topics")
            if tuple(map(self.normalized_topic, metadata_topics)) != tuple(
                map(self.normalized_topic, index_topics)
            ):
                self.error(relative, f"topics differ from {location}")
        elif has_keywords:
            self.validate_topics(metadata.get("keywords"), f"{relative}.keywords")

    def validate_registers(self) -> None:
        for kind, (relative, list_name) in KINDS.items():
            data = self.load_json(relative)
            if not isinstance(data, dict):
                if data is not None:
                    self.error(relative, "register must be an object")
                continue
            items = data.get(list_name)
            if not isinstance(items, list):
                self.error(relative, f"register must contain a {list_name} list")
                continue
            for index, item in enumerate(items):
                self.validate_item(kind, item, index)

    def validate_relations(self) -> None:
        note_ids: dict[str, str] = {}
        files: dict[tuple[str, str], str] = {}
        identity_languages: dict[tuple[str, str], str] = {}
        works: dict[str, list[Publication]] = defaultdict(list)

        for publication in self.publications:
            item = publication.item
            file_name = item.get("file")
            if isinstance(file_name, str):
                key = (publication.kind, file_name)
                if key in files:
                    self.error(publication.location, f"duplicate filename; first used at {files[key]}")
                else:
                    files[key] = publication.location
            if publication.kind == "research-notes" and isinstance(item.get("note_id"), str):
                note_id = item["note_id"]
                if note_id in note_ids:
                    self.error(publication.location, f"duplicate note_id; first used at {note_ids[note_id]}")
                else:
                    note_ids[note_id] = publication.location

            work_id = item.get("work_id")
            if isinstance(work_id, str) and WORK_ID_RE.fullmatch(work_id):
                pair = (work_id, publication.language)
                if pair in identity_languages:
                    self.error(
                        publication.location,
                        f"duplicate work_id/lang; first used at {identity_languages[pair]}",
                    )
                else:
                    identity_languages[pair] = publication.location
                works[work_id].append(publication)

        for work_id, variants in works.items():
            kinds = {variant.kind for variant in variants}
            if len(kinds) != 1:
                self.error(work_id, f"one work_id occurs in multiple publication types: {sorted(kinds)}")
            normalized_topics = {
                tuple(sorted(self.normalized_topic(topic) for topic in variant.topics))
                for variant in variants
            }
            if len(normalized_topics) != 1:
                self.error(work_id, "topics differ between language variants")
            if variants[0].kind == "research-notes" and len(variants) > 1:
                bases = set()
                for variant in variants:
                    match = NOTE_ID_RE.fullmatch(str(variant.item.get("note_id", "")))
                    if match:
                        bases.add(match.group("base"))
                if len(bases) != 1:
                    self.error(work_id, "translated Research Notes do not share one base note_id")

    def validate_translations(self) -> None:
        path = self.root / "topic-translations.json"
        if not path.exists():
            if self.require_identities:
                self.error("topic-translations.json", "translation table is required after migration")
            return
        data = self.load_json("topic-translations.json")
        if not isinstance(data, dict) or set(data) != {"nl"} or not isinstance(data.get("nl"), dict):
            self.error("topic-translations.json", 'must have the form {"nl": {"English": "Nederlands"}}')
            return
        translations: dict[str, str] = data["nl"]
        normalized: dict[str, str] = {}
        for key, value in translations.items():
            if not isinstance(key, str) or not key.strip() or not isinstance(value, str) or not value.strip():
                self.error("topic-translations.json", "translation keys and labels must be non-empty strings")
                continue
            key_normalized = self.normalized_topic(key)
            if key_normalized in normalized:
                self.error("topic-translations.json", f"duplicate normalized key: {key}")
            normalized[key_normalized] = key

        used = {
            self.normalized_topic(topic): topic
            for publication in self.publications
            for topic in publication.topics
        }
        for key, original in sorted(used.items()):
            if key not in normalized:
                self.warn("topic-translations.json", f"missing Dutch translation for {original}")

    def validate_display(self) -> None:
        name = "display.json"
        if not (self.root / name).exists():
            return
        before = len(self.errors)
        data = self.load_json(name)
        if len(self.errors) > before:
            return
        if not isinstance(data, dict):
            self.error(name, "must be an object")
            return
        for key in data:
            if key not in ("order", "pin", "archive", *KINDS):
                self.error(f"{name}.{key}", "unknown setting")

        sections = ("papers", "essays", "prompts", "research-notes")
        order = data.get("order", list(sections))
        if not isinstance(order, list):
            self.error(f"{name}.order", "must be a list")
        else:
            for index, section in enumerate(order):
                if section not in sections:
                    self.error(f"{name}.order[{index}]", f"must be one of {', '.join(sections)}")
                elif section in order[:index]:
                    self.error(f"{name}.order[{index}]", f"{section} occurs twice")
            for section in sections:
                if section not in order:
                    self.warn(f"{name}.order", f"{section} is missing and comes last")

        for kind in KINDS:
            limits = data.get(kind, {})
            if not isinstance(limits, dict):
                self.error(f"{name}.{kind}", "must be an object")
                continue
            for key, value in limits.items():
                location = f"{name}.{kind}.{key}"
                if key not in ("days", "max", "min"):
                    self.error(location, "unknown setting; use days, max or min")
                    continue
                if value is None and key != "min":
                    continue
                least = 1 if key == "days" else 0
                if type(value) is not int or not least <= value <= 36500:
                    allowed = "" if key == "min" else " or null"
                    self.error(location, f"must be a whole number from {least} to 36500{allowed}")

        works: dict[str, str] = {}
        for publication in self.publications:
            item = publication.item
            identity = item.get("note_id") if publication.kind == "research-notes" else str(item.get("file", ""))[:-4]
            address = f"{publication.kind}/{identity}"
            works[address] = str(item.get("work_id") or address)
        chosen: dict[str, set[str]] = {"pin": set(), "archive": set()}
        for key, found in chosen.items():
            addresses = data.get(key, [])
            if not isinstance(addresses, list):
                self.error(f"{name}.{key}", "must be a list")
                continue
            for index, address in enumerate(addresses):
                if not isinstance(address, str) or address not in works:
                    self.error(f"{name}.{key}[{index}]", f"no published publication has the address {address}")
                else:
                    found.add(works[address])
        if chosen["pin"] & chosen["archive"]:
            self.warn(name, "a publication is in both pin and archive; archive wins")

    def run(self) -> int:
        self.validate_registers()
        self.validate_relations()
        self.validate_translations()
        self.validate_display()
        for warning in self.warnings:
            print(f"WARNING: {warning}")
        for error in self.errors:
            print(f"ERROR: {error}", file=sys.stderr)
        if self.errors:
            print(f"Validation failed: {len(self.errors)} error(s), {len(self.warnings)} warning(s).", file=sys.stderr)
            return 1
        print(f"Validation passed: {len(self.publications)} publication(s), {len(self.warnings)} warning(s).")
        return 0


def parse_args(argv: Iterable[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--require-identities", action="store_true")
    group.add_argument("--allow-legacy", action="store_true")
    return parser.parse_args(argv)


def main(argv: Iterable[str] | None = None) -> int:
    args = parse_args(argv)
    marker = args.root / "topic-translations.json"
    require_identities = args.require_identities or (marker.exists() and not args.allow_legacy)
    return Validator(args.root.resolve(), require_identities).run()


if __name__ == "__main__":
    raise SystemExit(main())
