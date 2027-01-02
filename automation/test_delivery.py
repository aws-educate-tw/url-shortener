import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

import flow
from replay import Incomplete
from reviewer import Bridge, review
from rules import CATALOG, catalog, addition

ROW = dict(name="Web", source="blog", medium="owned")
NEW = dict(name="Newsletter", source="news", medium="email")
OLD_BODY = json.dumps([ROW])
NEW_BODY = json.dumps([ROW, NEW])
PR_BODY = "Closes #1\n\n## Change\nAdd a preset.\n## Verification\nTests passed.\n## Risk and rollback\nRestore the catalog."
ISSUE = {"number": 1, "state": "open"}


class Tests(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.output = Path(work.name, "outputs")
        self.enterContext(patch.dict(flow.os.environ, GITHUB_OUTPUT=str(self.output),
                                    GITHUB_REPOSITORY="example/repo", GITHUB_RUN_ID="1", VERDICT="clear"))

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

    def test_ocr_requires_complete_clean_coverage_and_hides_private_text(self):
        files = [{"filename": "a.js"}]
        finding = dict(path="a.js", start_line=2, content="Notify @everyone")
        summary = self.output.with_name("review")
        with patch.dict(flow.os.environ, GITHUB_STEP_SUMMARY=str(summary), RUNNER_TEMP=str(summary.parent)), \
                patch("replay.replay", side_effect=[[finding], Incomplete("missing"), []]):
            for expected in ("findings", "partial", "clear"):
                self.assertEqual(review(files, "old", "new", Mock()), expected)
        self.assertNotIn("@everyone", summary.read_text())

    def test_model_bridge_limits_usage_and_keeps_tool_history(self):
        reply = dict(usage=dict(input_tokens=6000, output_tokens=1024), stop_reason="tool_use")
        invoke = Mock(return_value=reply)
        bridge = Bridge([], invoke)
        history = {"role": "assistant", "content": [{"type": "thinking", "signature": "example"}]}
        request = dict(model=bridge.model, tools=[{"name": "file_read"}], max_tokens=16384,
                       messages=[history, {"role": "user", "content": "https://private.invalid/"}])
        self.assertEqual(bridge.send(request), reply)
        sent = invoke.call_args.kwargs["request"]
        self.assertEqual(sent["messages"], [history, {"role": "user", "content": "[redacted]"}])
        self.assertEqual(sent["max_tokens"], 4096)
        self.assertEqual(bridge.spent, 48_928_000)
        for invalid in (dict(model="global"), dict(tools=[{"name": "shell"}])):
            with self.assertRaises(Incomplete):
                bridge.send(request | invalid)
        bridge.calls = 8
        with self.assertRaises(Incomplete):
            bridge.send(request)
        bridge.calls, bridge.spent = 1, 399_000_000
        with self.assertRaises(Incomplete):
            bridge.send(request)
        invoke.assert_called_once()

    def test_messages_only_use_the_configured_profile(self):
        with patch.dict(sys.modules, {"boto3": Mock(), "botocore": Mock(), "botocore.config": Mock()}):
            import service
        request = dict(model=Bridge.model, max_tokens=4096, messages=[], tools=[])
        with patch.dict(service.ENV, MODEL=Bridge.model), patch.object(service.boto3, "client") as client:
            for invalid in (dict(model="global"), dict(max_tokens=4097), dict(tool_choice="any")):
                with self.assertRaises(ValueError):
                    service.ocr(request | invalid)
            client.assert_not_called()
            invoke = client.return_value.invoke_model
            invoke.return_value = {"body": SimpleNamespace(read=lambda: b'{"stop_reason":"tool_use"}')}
            self.assertEqual(service.ocr(request)["stop_reason"], "tool_use")
            self.assertEqual(invoke.call_args.kwargs["modelId"], Bridge.model)
            self.assertNotIn("model", json.loads(invoke.call_args.kwargs["body"]))

    def test_broker_rejects_another_profile_before_inference(self):
        with patch.dict(sys.modules, {"boto3": Mock(), "botocore": Mock(), "botocore.config": Mock()}):
            import service
        with patch.dict(service.ENV, MODEL="jp.example"), patch.object(service.boto3, "client") as client:
            with self.assertRaises(ValueError):
                service.ask({"modelId": "global.example"})
            client.assert_not_called()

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
                  base={"repo": {"id": 1}}, changed_files=1, commits=1)
        with patch.dict(flow.os.environ, {"PUBLISHER_ID": "1"}), patch.object(flow, "original_commit", return_value=True):
            self.assertTrue(flow.eligible(pr, files))
            self.assertFalse(flow.eligible(dict(pr, commits=2), files))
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

    def test_repaired_or_rewritten_commit_is_never_eligible(self):
        commit = dict(parents=[dict(sha="base")], author=dict(id=1), committer=dict(id=1))
        result = dict(commit_sha="head", status="completed", has_any_findings=False, has_unresolved_findings=False)

        def summary(security=None, **changes):
            state = json.dumps({"code_review": result | changes, "security_review": security})
            return dict(event="commented", user=dict(id=199175422, type="Bot"),
                        performed_via_github_app=dict(slug="chatgpt-codex-connector"),
                        body=f"<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 {state} -->\n")

        clean = summary()
        with patch.multiple(flow, BASE="base", HEAD="head"), patch.object(flow, "github") as github:
            github.side_effect = [commit, [clean, dict(event="reviewed")]]
            self.assertTrue(flow.original_commit(1))
            for extra in (dict.fromkeys(result), result):
                self.assertTrue(flow.clean_codex(summary(security=extra)))
            for extra in ({"status": "running"}, dict(result, has_any_findings=True), dict(result, commit_sha="old")):
                self.assertFalse(flow.clean_codex(summary(security=extra)))
            for field, value in [("committer", dict(id=2)), ("author", None), ("parents", [dict(sha="old")])]:
                github.side_effect = [dict(commit, **{field: value}), [clean]]
                self.assertFalse(flow.original_commit(1))
            for events in [[], [clean, clean], [clean, dict(event="commented")], [dict(clean, user=dict(id=2))],
                           [dict(clean, performed_via_github_app=None)], [dict(clean, body="Completed")],
                           [dict(clean, body=clean["body"] + summary(status="running")["body"])],
                           [dict(clean, body=clean["body"].replace('"head"', "invalid"))],
                           [summary(commit_sha="old")], [summary(status="running")],
                           [summary(has_any_findings=True)], [summary(has_unresolved_findings=None)],
                           [clean, dict(event="head_ref_force_pushed")], [clean, dict(event="head_ref_restored")],
                           [clean, dict(event="review_requested")], [clean] + [{}] * 99]:
                github.side_effect = [commit, events]
                self.assertFalse(flow.original_commit(1))

    def test_only_the_current_head_gets_a_stale_base_notification(self):
        with patch.dict(flow.os.environ, {"GITHUB_SHA": "main"}), patch.object(flow, "github") as github, \
                patch.object(flow, "invoke") as invoke:
            with patch.object(flow, "NUMBER", None):
                flow.inspect()
            github.assert_not_called()
            with patch.multiple(flow, NUMBER=2, BASE="old", HEAD="new", RUN={"head_sha": "new"}):
                github.return_value = dict(state="open", draft=False, head={"sha": "later"})
                flow.inspect()
                invoke.assert_not_called()
                github.return_value["head"]["sha"] = "new"
                flow.inspect()
                invoke.assert_called_once_with("status", state="stopped")

    def test_failed_build_never_pays_for_review(self):
        with patch.multiple(flow, NUMBER=2, HEAD="head", BASE="main",
                            RUN={"head_sha": "head", "conclusion": "failure"}), \
                patch.dict(flow.os.environ, {"GITHUB_SHA": "main"}), \
                patch.object(flow, "current", return_value={"changed_files": 1}), \
                patch.object(flow, "github", return_value=[{"filename": CATALOG, "patch": "+row"}]), \
                patch.object(flow, "existing_review", return_value=None), \
                patch.object(flow, "invoke", return_value={"comments": []}) as invoke:
            flow.inspect()
            invoke.assert_called_once_with("status", state="stopped")

    def test_repaired_pr_is_reviewed_again_without_a_release(self):
        pr = dict(user={"id": 1}, commits=2, changed_files=1)
        files = [dict(filename=CATALOG, changes=2, patch="@@ -1 +1 @@\n-old\n+new")]
        with patch.multiple(flow, NUMBER=2, HEAD="fixed", BASE="main", PULL="/pulls/2",
                            RUN={"head_sha": "fixed", "conclusion": "success"}), \
                patch.dict(flow.os.environ, {"GITHUB_SHA": "main", "PUBLISHER_ID": "1"}), \
                patch.object(flow, "current", return_value=pr), patch.object(flow, "check_build"), \
                patch.object(flow, "github") as github, patch.object(flow, "invoke") as invoke:
            previous = dict(user=dict(login="github-actions[bot]"), commit_id="old",
                            state="COMMENTED", body="<!-- verified-review:old:main:clear -->")
            github.side_effect = [files, [previous]]
            with patch.object(flow, "review", return_value="clear") as inspect:
                flow.inspect()
                inspect.assert_called_once()
            self.assertEqual(self.output.read_text().strip(), "verdict=clear")
            github.side_effect = [[previous], files, {}]
            self.assertEqual(flow.ship(), "")
            self.assertEqual(github.call_args.args[1]["event"], "COMMENT")
            self.assertEqual(github.call_args.args[1]["commit_id"], "fixed")
            invoke.assert_called_once_with("status", state="clear")

    def test_truncated_diff_never_calls_the_model(self):
        files = [dict(filename=CATALOG, changes=3, patch="@@ -1 +1 @@\n-old\n+new")]
        with patch.multiple(flow, NUMBER=2, HEAD="head", BASE="main",
                            RUN={"head_sha": "head", "conclusion": "success"}), \
                patch.dict(flow.os.environ, {"GITHUB_SHA": "main"}), \
                patch.object(flow, "current", return_value={"changed_files": 1}), \
                patch.object(flow, "check_build"), patch.object(flow, "github", side_effect=[files, [], {}]), \
                patch.object(flow, "invoke") as invoke:
            flow.inspect()
            invoke.assert_not_called()
            self.assertEqual(self.output.read_text().strip(), "verdict=partial")

    def test_release_updates_the_same_thread_once_after_live_check(self):
        with patch.dict(sys.modules, {"boto3": Mock(), "botocore": Mock(), "botocore.config": Mock()}):
            import service
        store = Mock()
        last = dict(state="live", ts="1.1", sha="d" * 40)
        store.get_parameter.return_value = {"Parameter": {"Value": json.dumps(last)}}
        store.get_secret_value.return_value = {"SecretString": json.dumps({"SLACK_BOT_TOKEN": "unused"})}
        settings = dict(PREFIX="status", SLACK_SECRET="test", TEAM="team", BOT="bot",
                        REPOSITORY="example/repo", CHANNEL="test", THREAD="1.0")
        with patch.dict(service.ENV, settings), patch.object(service.boto3, "client", return_value=store), \
                patch.object(service, "slack", side_effect=[dict(team_id="team", user_id="bot"), dict(ts="1.1")]) as slack:
            event = dict(action="status", state="released", version="v0.2.0", number=2, sha=last["sha"])
            with self.assertRaises(ValueError):
                service.handler(dict(event, version="invalid"), None)
            service.handler(event, None)
            self.assertEqual(slack.call_args.args[0], "chat.update")
            self.assertEqual(slack.call_args.kwargs["ts"], "1.1")
            self.assertIn("/releases/tag/v0.2.0", slack.call_args.kwargs["text"])
            store.get_parameter.return_value["Parameter"]["Value"] = store.put_parameter.call_args.kwargs["Value"]
            service.handler(event, None)
            service.notify("stopped", 2, last["sha"])
            self.assertEqual(slack.call_count, 2)

    def test_only_a_clean_verdict_may_approve(self):
        with patch.dict(flow.os.environ, GITHUB_SHA="base"), patch.object(flow, "BASE", "base"), \
                patch.object(flow, "current"), patch.object(flow, "check_build"), \
                patch.object(flow, "existing_review", return_value=False), patch.object(flow, "invoke") as invoke, \
                patch.object(flow, "github") as github:
            for verdict in ("partial", "findings"):
                with patch.dict(flow.os.environ, VERDICT=verdict):
                    self.assertEqual(flow.ship(), "")
                    self.assertEqual(github.call_args.args[1]["event"], "COMMENT")
                    invoke.assert_called_with("status", state=verdict)
            for verdict in ("", "unknown"):
                with patch.dict(flow.os.environ, VERDICT=verdict), self.assertRaises(KeyError):
                    flow.ship()
            with patch.object(flow, "existing_review", return_value=True), self.assertRaises(ValueError):
                flow.ship()

    def test_publish_requires_verified_merge_and_clean_review(self):
        files = [dict(filename=CATALOG, status="modified", changes=3)]
        pr = dict(user={"id": 1}, head={"ref": "feature/1-campaign-popup", "repo": {"id": 1}},
                  base={"repo": {"id": 1}}, changed_files=1, body=PR_BODY, mergeable_state="clean", labels=[],
                  requested_reviewers=[], requested_teams=[], commits=1)
        with patch.dict(flow.os.environ, {"PUBLISHER_ID": "1", "GITHUB_SHA": "old"}), \
                patch.object(flow, "original_commit", return_value=True), \
                patch.multiple(flow, BASE="old", HEAD="new", PULL="/pulls/2"), \
                patch.object(flow, "current", return_value=pr), patch.object(flow, "check_build"), \
                patch.object(flow, "existing_review", return_value=False), \
                patch.object(flow, "contents", side_effect=lambda ref: OLD_BODY if ref == "old" else NEW_BODY), \
                patch.object(flow, "github") as github, patch.object(flow, "invoke") as invoke:
            for review_item in [dict(state="CHANGES_REQUESTED"), dict(state="COMMENTED", user=dict(login="maintainer"))]:
                github.side_effect = [files, [review_item]]
                with self.assertRaises(ValueError):
                    flow.ship()
                invoke.assert_not_called()
            main = {"sha": "merged", "commit": {"tree": {"sha": "tested"}}}
            approval = dict(id=10, state="APPROVED", commit_id="new", user=dict(login="github-actions[bot]"))
            for rejected in [dict(approval, state="COMMENTED"), dict(approval, commit_id="other"),
                             dict(approval, user=dict(login="author"))]:
                github.side_effect = [files, [], {"sha": "old"}, ISSUE, rejected]
                with self.assertRaisesRegex(ValueError, "Missing independent approval"):
                    flow.ship()
                self.assertEqual(github.call_args.args[1]["event"], "APPROVE")
                invoke.assert_not_called()
            before_merge = [files, [], {"sha": "old"}, ISSUE, approval]
            for reviews in [[], [approval, dict(id=11)], [dict(approval, state="DISMISSED")]]:
                github.side_effect = before_merge + [reviews]
                with self.assertRaisesRegex(ValueError, "Release eligibility changed"):
                    flow.ship()
            calls = before_merge + [[approval], {"merged": True, "sha": "merged"}, main]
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
