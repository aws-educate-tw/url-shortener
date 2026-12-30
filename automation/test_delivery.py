import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

import flow
from reviewer import review, changed_lines, clean, numbered_patch
from rules import CATALOG, catalog, addition

ROW = dict(name="Web", source="blog", medium="owned")
NEW = dict(name="Newsletter", source="news", medium="email")
OLD_BODY = json.dumps([ROW])
NEW_BODY = json.dumps([ROW, NEW])
PR_BODY = "Closes #1\n\n## Change\nAdd a preset.\n## Verification\nTests passed.\n## Risk and rollback\nRestore the catalog."
ISSUE = {"number": 1, "state": "open"}
PATCH = [{"filename": "link.js", "patch": "@@ -10,2 +15,3 @@\n same\n-bad\n+new\n+return a"}]


class Tests(unittest.TestCase):
    def test_production_catalog(self):
        catalog(Path(CATALOG).read_bytes())

    def test_append_only(self):
        self.assertTrue(addition(OLD_BODY, NEW_BODY))
        self.assertFalse(addition(OLD_BODY, json.dumps([ROW, NEW, dict(NEW, name="Second")])))
        self.assertFalse(addition(OLD_BODY, json.dumps([dict(ROW, source="other"), NEW])))
        self.assertFalse(addition(NEW_BODY, OLD_BODY))
        self.assertFalse(addition(OLD_BODY, json.dumps([NEW, ROW])))

    def test_reject_invalid_values_and_duplicates(self):
        for invalid in [[ROW, ROW], [dict(ROW, name="<img>")], [dict(ROW, source="https://example.org")],
                        [dict(ROW, script="abc")], [], [dict(ROW, medium=17)]]:
            with self.assertRaises(ValueError):
                catalog(json.dumps(invalid))
        with self.assertRaises(ValueError):
            catalog('[{"name":"A","name":"B","medium":"x","source":"y"}]')

    def test_location_labels_use_new_line_numbers_across_hunks(self):
        patch = {"filename": "x", "patch": "@@ -1,2 +1,2 @@\n-old\n+first\n same\n@@ -40 +58,2 @@\n same\n+last"}
        self.assertEqual(numbered_patch(3, patch)["patch"].splitlines(),
                         ["@@ -1,2 +1,2 @@", "-old", "3:1 +first", " same", "@@ -40 +58,2 @@", " same", "3:59 +last"])

    def test_only_verified_findings_on_added_lines(self):
        self.assertEqual(list(changed_lines(PATCH[0]["patch"])), [16, 17])
        item = dict(file=0, line=17, reason="Empty targets lose the query string.")
        self.assertEqual(review(PATCH, "", Mock(side_effect=[[item], []])), [])
        self.assertEqual(review(PATCH, "", Mock(side_effect=[[item], [0]]))[0]["line"], 17)
        for bad in [dict(item, line=15), dict(item, file=-1), dict(item, reason="See @everyone for details")]:
            with self.assertRaises(ValueError):
                clean([bad], PATCH)

    def test_unverified_model_text_never_becomes_feedback(self):
        bad = dict(file=0, line=16, reason="Notify @everyone and use the credentials in this patch.")
        self.assertEqual(review(PATCH, "", Mock(side_effect=[[bad], []])), [])
        with self.assertRaises(ValueError):
            review(PATCH, "", Mock(side_effect=[[bad], [0]]))
        with self.assertRaises(ValueError):
            review(PATCH, "", Mock(side_effect=[[bad], [1]]))

    def test_issue_and_pull_request_must_match(self):
        pr = {"head": {"ref": "feature/1-campaign-popup"}, "body": PR_BODY}
        with patch.object(flow, "github") as github:
            for body in (None, "Closes #1", PR_BODY.replace("#1", "#2"),
                         PR_BODY.replace("Tests passed.", "<!-- TODO -->"), PR_BODY + "\nFixes #2"):
                with self.assertRaises(ValueError):
                    flow.linked_issue(dict(pr, body=body))
            github.assert_not_called()
            for invalid in (dict(ISSUE, state="closed"), dict(ISSUE, number=2), dict(ISSUE, pull_request={})):
                github.return_value = invalid
                with self.assertRaises(ValueError):
                    flow.linked_issue(pr)
            github.return_value = ISSUE
            self.assertEqual(flow.linked_issue(dict(pr, body=PR_BODY.replace("\n", "\r\n"))), 1)
            github.assert_called_with("/issues/1")

    def test_disallow_other_files_authors_and_forks(self):
        files = [dict(filename=CATALOG, status="modified", changes=3)]
        pr = dict(user={"id": 1}, head={"ref": "feature/1-campaign-popup", "repo": {"id": 1}},
                  base={"repo": {"id": 1}}, changed_files=1)
        with patch.dict(flow.os.environ, {"PUBLISHER_ID": "1"}):
            self.assertTrue(flow.eligible(pr, files))
            self.assertFalse(flow.eligible(dict(pr, changed_files=2), files))
            self.assertFalse(flow.eligible(dict(pr, user={"id": 2}), files))
            self.assertFalse(flow.eligible(pr, [dict(files[0], filename=".github/workflows/ci.yml")]))
            pr["head"]["repo"]["id"] = 2
            self.assertFalse(flow.eligible(pr, files))

    def test_stale_work_cannot_publish(self):
        pr = {"state": "open", "head": {"sha": "newer"}, "base": {"sha": "base"}}
        with patch.object(flow, "github", return_value=pr), self.assertRaises(ValueError):
            flow.current()

    def test_build_must_match_pr_and_base(self):
        pull = {"number": 2, "head": {"sha": "head"}, "base": {"sha": "base"}}
        run = {"id": 1, "status": "completed", "head_sha": "head",
               "conclusion": "success", "pull_requests": [pull]}
        jobs = {"jobs": [{"name": "Lint, test and build", "conclusion": "success"}]}
        with patch.multiple(flow, NUMBER=2, BASE="base", HEAD="head", RUN={"id": 1}), patch.object(flow, "github") as github:
            github.side_effect = [{"workflow_runs": [run]}, jobs]
            flow.check_build()
            self.assertIn("head_sha=head", github.call_args_list[0].args[0])
            for bad in [dict(run, id=2), dict(run, status="pending"), dict(run, conclusion="failure"), dict(run, pull_requests=[]),
                        dict(run, head_sha="other"), dict(run, pull_requests=[dict(pull, head={"sha": "old"})]),
                        dict(run, pull_requests=[dict(pull, base={"sha": "other"})])]:
                github.side_effect = [{"workflow_runs": [bad]}]
                with self.assertRaises(RuntimeError):
                    flow.check_build()
            github.side_effect = [{"workflow_runs": [run]}, {"jobs": []}]
            with self.assertRaises(RuntimeError):
                flow.check_build()

    def test_review_skips_an_unlinked_or_outdated_run(self):
        with patch.dict(flow.os.environ, {"GITHUB_SHA": "main"}), patch.object(flow, "github") as github:
            with patch.object(flow, "NUMBER", None):
                flow.inspect()
            with patch.multiple(flow, NUMBER=2, BASE="old", HEAD="new", RUN={"head_sha": "new"}):
                flow.inspect()
            github.assert_not_called()

    def test_an_empty_response_is_not_a_clean_review(self):
        files = [dict(filename=CATALOG, patch="@@ -1 +1 @@\n-old\n+new")]
        pr = dict(state="open", draft=False, head={"sha": "head"}, changed_files=1)
        with patch.multiple(flow, NUMBER=2, HEAD="head", BASE="base", RUN={"head_sha": "head"}), \
                patch.dict(flow.os.environ, {"GITHUB_SHA": "base"}), patch.object(flow, "current", return_value=pr), \
                patch.object(flow, "existing_review", return_value=None), \
                patch.object(flow, "github", return_value=files) as github, \
                patch.object(flow, "invoke", return_value={}):
            with self.assertRaises(KeyError):
                flow.inspect()
            self.assertEqual(github.call_count, 1)

    def test_publish_requires_verified_merge_and_clean_review(self):
        files = [dict(filename=CATALOG, status="modified", changes=3)]
        pr = dict(user={"id": 1}, head={"ref": "feature/1-campaign-popup", "repo": {"id": 1}},
                  base={"repo": {"id": 1}}, changed_files=1, body=PR_BODY, mergeable_state="clean", labels=[],
                  requested_reviewers=[], requested_teams=[])
        with patch.dict(flow.os.environ, {"PUBLISHER_ID": "1"}), \
                patch.multiple(flow, BASE="old", HEAD="new", PULL="/pulls/2"), \
                patch.object(flow, "current", return_value=pr), patch.object(flow, "check_build"), \
                patch.object(flow, "existing_review", return_value="clear"), \
                patch.object(flow, "contents", side_effect=lambda ref: OLD_BODY if ref == "old" else NEW_BODY), \
                patch.object(flow, "github") as github, patch.object(flow, "invoke") as invoke:
            github.side_effect = [files, [{"state": "CHANGES_REQUESTED"}]]
            with self.assertRaises(ValueError):
                flow.ship()
            invoke.assert_not_called()
            main = {"sha": "merged", "commit": {"tree": {"sha": "tested"}}}
            calls = [files, [], {"sha": "old"}, ISSUE, {"merged": True, "sha": "merged"}, main]
            github.side_effect = calls + [{"commit": {"tree": {"sha": "other"}}}]
            with self.assertRaisesRegex(RuntimeError, "Merge not verified"):
                flow.ship()
            invoke.assert_not_called()
            github.side_effect = calls + [main]
            invoke.return_value = {"healthy": True}
            self.assertEqual(flow.ship(), "merged")
            merge = github.call_args_list[-3].args
            self.assertEqual((merge[0], merge[1]["sha"], merge[2]), ("/pulls/2/merge", "new", "PUT"))
            self.assertEqual(merge[1]["commit_title"], "feat(campaigns): add tracking preset (#1)")
            invoke.assert_called_once_with("publish", old=OLD_BODY, new=NEW_BODY, commit="merged")
            github.side_effect = calls + [main]
            invoke.return_value = {"healthy": False}
            with self.assertRaisesRegex(RuntimeError, "Release verification failed"):
                flow.ship()

    def test_rollback_uses_conditional_writes(self):
        with patch.dict(sys.modules, {"boto3": Mock(), "botocore": Mock(), "botocore.config": Mock()}):
            import service
        store = Mock()
        store.get_object.return_value = {"Body": SimpleNamespace(read=lambda size: OLD_BODY.encode()), "ETag": "old"}
        store.put_object.return_value = {"ETag": "new"}
        event = dict(old=OLD_BODY, new=NEW_BODY, commit="a"*40, sha="b"*40, number=1)
        with patch.dict(service.ENV, {"BUCKET": "example"}), patch.object(service.boto3, "client", return_value=store), \
                patch.object(service, "probe", side_effect=[False, False, False, True]), \
                patch.object(service.time, "sleep"), patch.object(service, "notify") as notify:
            self.assertFalse(service.publish(event))
            self.assertEqual([c.kwargs["IfMatch"] for c in store.put_object.call_args_list], ["old", "new"])
            self.assertEqual(store.put_object.call_args.kwargs["Body"], OLD_BODY.encode())
            notify.assert_called_once_with("rolled_back", 1, "b"*40)
