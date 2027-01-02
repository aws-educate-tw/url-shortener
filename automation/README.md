# Delivery for maintainers

The build runs untrusted contributors' code with a read-only checkout and no deployment
identity. After CI finishes, a workflow_run handler uses the matching main commit.
A failed build pauses delivery without calling Bedrock. The handler checks the latest
successful CI job and both revisions before reviewing up to 25 files, 400 changes
and 32,000 patch bytes. A missing or truncated patch needs a human.

The read-only job verifies the OpenCodeReview v1.15.7 executable and runs it as
a separate OS user on two Git snapshots. Only main supplies the rules. The CLI
can read files and diffs. A loopback adapter forwards redacted messages through
the delivery Lambda to Claude Opus 5.5 in Japan. Only the verdict reaches the
job that can approve or merge. No additional IAM permissions are required.

Every changed file must be selected and completed. Any finding blocks automation.
Treat a missing deletion, a policy change, a tool failure or an incomplete
response as a manual review. Check the review job summary for the result.

One review can make up to eight serial requests with no retries. Each response
is limited to 4,096 tokens. Reserve one input token per new JSON byte plus
4,096 tokens for overhead. For an identical conversation prefix use the last
measured input, cache reads and cache writes. Count a returned assistant
reply once at its measured output size only on an exact match. If either cache count
is missing, reserve the full request again. Price all input at the
five-minute cache write rate even when a cache hit is likely. Limit output
to what fits under USD 0.40. Stop if fewer than 1,024 output tokens fit
unless the client requested less. Reject any truncated response.
The adapter reconciles reported usage after each response. This is an estimate
at Tokyo standard rates, not an account spending limit. Check the rates before
changing models. Do not rerun a failed review to obtain a different verdict.

Deploy the function first, then merge the workflow. Verify a small non-preset
change in the Actions summary. To roll back, revert the workflow and runner
together before restoring the old Lambda package. The previous review action
remains available during this transition.

## Offline review replay

Run **Offline review replay** manually on main, one historical PR per dispatch.
The job has read-only access. It fetches public Git objects and the pinned CLI,
then disables external networking before starting the replay as the runner user.
It has no AWS identity and cannot approve, merge or release anything.

To reproduce locally, download the [v1.15.7 executable](https://github.com/alibaba/open-code-review/releases/tag/v1.15.7)
for Linux arm64, Linux amd64 or macOS arm64. Make it executable and set
`REPLAY_CLI` to its absolute path. The script checks its digest before use.

```sh
git fetch --no-tags --no-recurse-submodules origin refs/pull/17/head
python3 -I automation/replay.py 17 "$REPLAY_CLI"
REPLAY_CLI="$REPLAY_CLI" python3 -m unittest discover -s automation -p test_replay.py
```

Each pair in `replay.py` uses the historical merge base. Cases 28 and 33 stop
before subsequent fixes. The CLI sees two synthetic commits and a neutral rule
outside the checkout. Compare the JSON summaries across fresh runs of 4, 22 and 23.
Case 23 should exit nonzero while the CLI skips a deleted file. Review omissions
manually. Never remove a file from the expected list to obtain a complete result.

`complete` means the fixture exercised every changed file, including tests.
Counts and token usage are synthetic. The 200,000 token setting limits the CLI's
group estimates and the report check rejects excess usage. No model is billed.
Before testing real review quality, obtain separate approval for the cases, role
and spend limit. Compare both engines on the same revisions and model with
independent grading. Keep those answers out of the review inputs.

## Installation

The AWS service is optional. Review requires a GitHub Actions OIDC provider, the Japan
Bedrock profile `jp.anthropic.claude-opus-5-5`, an existing S3 frontend bucket and an existing Slack installation.
Provide private values for the variables in `terraform/main.tf`, including a dedicated
AWS Secrets Manager secret with a `SLACK_BOT_TOKEN` JSON key and a previously authorized
team, bot, channel and parent thread. Keep deployment inputs and plans outside the checkout.
Use an existing GitHub provider ARN when available. The Slack app must be in the channel
with permission to post and edit its own messages.

1. From `automation/terraform`, run `terraform init -backend-config=<path>`,
   `terraform plan -var-file=<path> -out=<private-plan>` and inspect the resource scope.
   Apply only that saved plan. Use a separate encrypted state key and state locking.
2. In GitHub, set the repository OIDC subject template to `repository_id`,
   `workflow_ref` and `event_name`, in that order. Check other integrations before changing it.
   The trust policy pins the repository ID, the base workflow on main and the event.
   Adjust the repository check in the workflow for your own installation. Runs without a unique
   linked pull request or with a stale base are ineligible for automated release.
3. Configure Actions secrets `REVIEW_ROLE` and `REVIEW_FUNCTION` from the outputs,
   `DELIVERY_REGION` from the deployment region, and `PUBLISHER_ID` from the explicitly
   enrolled numeric GitHub user ID. AWS keys and Slack tokens never belong in the workflow.
4. [Seed the preset catalog](../README.md#campaign-links) once and publish the reviewed
   [dashboard build](../src/frontend/README.md#deployment-s3--cloudfront). Keep the catalog
   out of frontend syncs. The release probe reads the prerendered form at
   `campaigns/index.html` and the current catalog over HTTPS.

The [main branch ruleset](require-ci.json) records the required GitHub Actions check.
Import it in repository rulesets after the first successful build, or use the GitHub API
to create the ruleset in a new installation. Inspect existing rules before making changes.
Require an up-to-date branch and the GitHub Actions source. Do not add a bypass.

## Release boundary

Only a single validated addition to the existing campaign preset catalog from an enrolled
author on a same-repository feature branch can ship unattended. CI must succeed on the
same revision, the independent review must be clear, the base must be unchanged and
GitHub must report a clean merge. The build checks the PR template and the open issue
against the branch number. The ship job checks the current PR and issue, submits an
approval and verifies its bot identity and commit before merging.
Require exactly one comment from the Codex GitHub App and its bot. Its review must
be complete on the current head with no findings. Apply the same rule to
any requested Codex security review. Check again before merging.
Missing or unreadable results, other comments, labels, review requests, additional
reviews, drafts, forks or extra files stop automated delivery. Require one commit from the enrolled author and committer
directly on the tested base. Any additional commit, including a repair,
or a rewritten or restored branch needs a human. Keep branch protection in place.
A manual merge does not publish the catalog.
A commit-pinned squash merge runs before publication. The service compares the old catalog
and uses S3 conditional writes, verifies the public response, and attempts to restore the
prior content on failure. A rollback leaves Git history intact. Reconcile main with the
live catalog before re-enabling delivery. The hourly monitor reports changes in health.

To pause, disable the independent review workflow. Existing links continue to work.
Inspect Actions for failed checks and CloudWatch for service errors. An uncertain write
must be reconciled with the current main commit and object before any retry. SSM retains
one message reference per pull request for updates. Remove references when retiring a pilot.

## Source releases

The independent workflow publishes the first source version as `v0.1.0`. A main build
must pass. An automated preset merge follows a separate path because merges made with
the workflow token do not trigger another push build. It passes its verified merge
commit to the same release job only after the tested tree matches and live checks pass.
The job has repository contents access only. It has no deployment credentials.
Deploy the delivery handler and the model policy together using the saved plan.
The report job updates the original notification with the verified
release link or flags pending publication. A successful live check alone never
confirms a release. On a failed release, retry publication for the verified commit
without uploading the catalog again.

Use a scoped Conventional Commit for the squash title. The highest change since the
last release wins. A breaking `!` or `BREAKING CHANGE` footer increments major, `feat`
increments minor, and `fix`, `perf` or `revert` increments patch. Other supported types
alone do not publish. Preserve breaking markers when squashing.

If publication fails, inspect the job and the current main revision. Rerun the release
job for the same verified revision. An existing matching tag can be completed without
moving it. If the catalog differs from the last release without a verified delivery,
stop and reconcile it through a reviewed PR before publishing again. Never move a tag.
