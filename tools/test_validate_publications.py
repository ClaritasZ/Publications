#!/usr/bin/env python3

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


SCRIPT = Path(__file__).with_name("validate_publications.py")


class ValidatorTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary.name)
        for directory in ("research-notes", "papers", "essays"):
            (self.root / directory).mkdir()
        self.write_json("papers/index.json", {"papers": []})
        self.write_json("essays/index.json", {"essays": []})
        self.write_json("research-notes/index.json", {"notes": []})

    def tearDown(self) -> None:
        self.temporary.cleanup()

    def write_json(self, relative: str, value: object) -> None:
        path = self.root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    def run_validator(self, *arguments: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            [sys.executable, str(SCRIPT), "--root", str(self.root), *arguments],
            text=True,
            capture_output=True,
            check=False,
        )

    @staticmethod
    def paper(work_id: str | None = None, lang: str | None = None) -> dict[str, object]:
        item: dict[str, object] = {
            "date": "2026-12-14",
            "title": "Test paper",
            "file": "test-paper.pdf",
            "description_en": "Description.",
            "description_nl": "Beschrijving.",
            "topics": ["Service Architecture"],
        }
        if work_id is not None:
            item["work_id"] = work_id
        if lang is not None:
            item["lang"] = lang
        return item

    def test_legacy_registers_remain_valid_before_migration(self) -> None:
        (self.root / "papers/test-paper.pdf").touch()
        self.write_json("papers/index.json", {"papers": [self.paper()]})
        result = self.run_validator("--allow-legacy")
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_strict_mode_requires_work_id_and_language(self) -> None:
        (self.root / "papers/test-paper.pdf").touch()
        self.write_json("papers/index.json", {"papers": [self.paper()]})
        result = self.run_validator("--require-identities")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("work_id is required", result.stderr)
        self.assertIn("lang is required", result.stderr)

    def test_duplicate_work_language_is_rejected(self) -> None:
        work_id = "W-20261214T104500123Z-7K3Q9X"
        first = self.paper(work_id, "en")
        second = self.paper(work_id, "en")
        second["title"] = "Second"
        second["file"] = "second.pdf"
        for name in ("test-paper.pdf", "second.pdf"):
            (self.root / f"papers/{name}").touch()
        self.write_json("papers/index.json", {"papers": [first, second]})
        self.write_json("topic-translations.json", {"nl": {"Service Architecture": "Dienstenarchitectuur"}})
        result = self.run_validator()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("duplicate work_id/lang", result.stderr)

    def test_missing_translation_is_only_a_warning(self) -> None:
        work_id = "W-20261214T104500123Z-7K3Q9X"
        (self.root / "papers/test-paper.pdf").touch()
        self.write_json("papers/index.json", {"papers": [self.paper(work_id, "en")]})
        self.write_json("topic-translations.json", {"nl": {}})
        result = self.run_validator()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("WARNING", result.stdout)

    def test_research_note_metadata_must_match_register(self) -> None:
        work_id = "W-20261214T104500123Z-7K3Q9X"
        note = {
            "work_id": work_id,
            "lang": "en",
            "note_id": "RN-2026-12-14",
            "date": "2026-12-14",
            "title": "Title",
            "file": "ClaritasZ_RN-2026-12-14_Title.pdf",
            "description_en": "Description.",
            "description_nl": "Beschrijving.",
            "topics": ["AI"],
        }
        stem = "research-notes/ClaritasZ_RN-2026-12-14_Title"
        (self.root / f"{stem}.pdf").touch()
        (self.root / f"{stem}.png").touch()
        metadata = dict(note)
        metadata["title"] = "Different title"
        self.write_json(f"{stem}.json", metadata)
        self.write_json("research-notes/index.json", {"notes": [note]})
        self.write_json("topic-translations.json", {"nl": {"AI": "AI"}})
        result = self.run_validator()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("title differs", result.stderr)

    def test_display_settings(self) -> None:
        (self.root / "papers/test-paper.pdf").touch()
        self.write_json("papers/index.json", {"papers": [self.paper()]})
        self.write_json("display.json", {
            "order": ["essays", "papers", "prompts", "research-notes"],
            "papers": {"days": None, "max": 3, "min": 0},
            "pin": ["papers/test-paper"],
        })
        result = self.run_validator("--allow-legacy")
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_invalid_display_settings_are_rejected(self) -> None:
        cases = {
            "must be one of": {"order": ["paper"]},
            "occurs twice": {"order": ["papers", "papers"]},
            "whole number": {"papers": {"days": 0}},
            "use days, max or min": {"papers": {"dagen": 3}},
            "unknown setting": {"notes": {"days": 3}},
            "no published publication": {"archive": ["papers/unknown"]},
            "must be an object": [],
        }
        for message, display in cases.items():
            with self.subTest(message):
                self.write_json("display.json", display)
                result = self.run_validator("--allow-legacy")
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(message, result.stderr)


if __name__ == "__main__":
    unittest.main()
