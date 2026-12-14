#!/usr/bin/env python3

import json
import tempfile
import unittest
from pathlib import Path

from tools.issue_work_id import issue


class IssueWorkIdTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary.name)
        for directory, key in (("research-notes", "notes"), ("papers", "papers"), ("essays", "essays")):
            (self.root / directory).mkdir()
            (self.root / directory / "index.json").write_text(json.dumps({key: []}), encoding="utf-8")

    def tearDown(self) -> None:
        self.temporary.cleanup()

    def test_issue_is_persisted_and_idempotent(self) -> None:
        target = self.root / "drafts/work.json"
        target.parent.mkdir()
        target.write_text('{"title": "Draft"}\n', encoding="utf-8")
        first, changed = issue(self.root, target, [Path("drafts")])
        second, changed_again = issue(self.root, target, [Path("drafts")])
        self.assertRegex(first, r"^W-\d{8}T\d{9}Z-[0-9BCDFGHJKLMNPQRSTVWXZ]{6}$")
        self.assertEqual(second, first)
        self.assertTrue(changed)
        self.assertFalse(changed_again)
        self.assertEqual(json.loads(target.read_text())["work_id"], first)


if __name__ == "__main__":
    unittest.main()
