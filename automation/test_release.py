import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import release


class VersionTests(unittest.TestCase):
    def test_highest_change_wins(self):
        base = "v0.9.9"
        for kind in ("fix", "perf", "revert"):
            self.assertEqual(release.next_tag(base, [f"{kind}(links): preserve fragments (#2)"]), "v0.9.10")
        changes = ["docs(api): explain aliases (#3)", "feat(api): add expiry (#2)", "fix(api): check URL (#1)"]
        self.assertEqual(release.next_tag(base, changes), "v0.10.0")
        for breaking in ("feat(api)!: remove aliases (#4)", "fix(api): remove aliases (#4)\n\nBREAKING CHANGE: remove aliases"):
            self.assertEqual(release.next_tag(base, changes + [breaking]), "v1.0.0")
        self.assertIsNone(release.next_tag(base, ["ci(test): lint code (#2)", "test(api): cover expiry (#1)"]))
        with self.assertRaises(ValueError):
            release.next_tag(base, ["unclassified change"])


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(work.name)
        release.git("init", "-q")
        self.commit("feat(links): add redirects (#1)")
        self.env = self.enterContext(patch.dict(os.environ, GITHUB_REPOSITORY="example/links", VERIFIED_PRESET=""))
        self.api = self.enterContext(patch.object(release, "github"))

    def commit(self, message):
        subprocess.run(["git", "-c", "user.name=Test", "-c", "user.email=test@example.org",
                        "-c", "commit.gpgsign=false", "commit", "-qm", message, "--allow-empty"], check=True)
        self.head = release.git("rev-parse", "HEAD")

    def test_initial_release_and_rerun(self):
        ref = {"object": {"sha": self.head}}
        result = {"tag_name": "v0.1.0", "draft": False, "prerelease": False, "html_url": "example"}
        self.api.side_effect = [{"sha": self.head}, [], {}, ref, result, ref]
        self.assertEqual(release.publish(), "v0.1.0")
        self.assertEqual(self.api.call_args_list[2].args[1], {"ref": "refs/tags/v0.1.0", "sha": self.head})
        self.assertEqual(self.api.call_args_list[4].args[1]["target_commitish"], self.head)
        release.git("tag", "v0.1.0")
        self.api.side_effect = [{"sha": self.head}, [], ref, result, ref]
        release.publish()
        self.api.side_effect = [{"sha": self.head}, [result]]
        self.assertEqual(release.publish(), "v0.1.0")

    def test_superseded_run_and_tag_conflict(self):
        self.api.side_effect = [{"sha": "newer"}]
        release.publish()
        release.git("tag", "v0.1.0")
        self.api.side_effect = [{"sha": self.head}, [], {"object": {"sha": "other"}}]
        with self.assertRaisesRegex(ValueError, "another commit"):
            release.publish()
        self.assertTrue(all(len(c.args) == 1 for c in self.api.call_args_list))

    def test_unexpected_first_tag_requires_review(self):
        release.git("tag", "v0.2.0")
        self.api.side_effect = [{"sha": self.head}, []]
        with self.assertRaisesRegex(ValueError, "Unpublished version"):
            release.publish()
        self.assertTrue(all(len(c.args) == 1 for c in self.api.call_args_list))

    def test_unverified_catalog_cannot_ship_in_a_later_release(self):
        release.git("tag", "v0.1.0")
        path = Path(release.CATALOG)
        path.parent.mkdir(parents=True)
        path.write_text("[]")
        release.git("add", str(path))
        self.commit("feat(campaigns): add tracking preset (#2)")
        published = [{"tag_name": "v0.1.0", "draft": False, "prerelease": False}]
        self.env["VERIFIED_PRESET"] = self.head
        ref = {"object": {"sha": self.head}}
        response = dict(published[0], tag_name="v0.2.0", html_url="example")
        self.api.side_effect = [{"sha": self.head}, published, {}, ref, response, ref]
        release.publish()
        self.assertEqual(self.api.call_args_list[2].args[1]["ref"], "refs/tags/v0.2.0")
        self.commit("docs(api): explain tracking (#3)")
        self.api.side_effect = [{"sha": self.head}, published]
        with self.assertRaisesRegex(ValueError, "Reconcile"):
            release.publish()
