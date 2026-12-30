# Delivery for maintainers

The build runs untrusted contributors' code with a read-only checkout and no deployment
identity. After CI finishes, a workflow_run handler checks out only the matching main commit.
A failed build pauses delivery without calling Bedrock. The handler checks the latest
successful CI job and both revisions before reviewing up to 10 files, 400 changes
and 32,000 serialized patch characters. A missing or truncated patch needs a human.
It submits bounded public changes to Bedrock as text, verifies candidate comments in
a second call, and posts a comment review against that exact head. The model has no
tools. It cannot approve, push, publish, select a Slack channel or invoke AWS operations.
An incomplete review needs a human. Review instructions live in the base branch's REVIEW.md.

## Installation

The AWS service is optional. Review requires a GitHub Actions OIDC provider, a regional
Bedrock inference profile, an existing S3 frontend bucket and an existing Slack installation.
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
4. Publish the manually reviewed campaign assets to the frontend bucket under `campaigns/`.
   Keep the catalog out of general frontend syncs. Its cache lifetime must be short enough
   for the release probe. Serve `campaigns/index.html` over HTTPS.

The [main branch ruleset](require-ci.json) records the required GitHub Actions check.
Import it in repository rulesets after the first successful build, or use the GitHub API
to create the ruleset in a new installation. Inspect existing rules before making changes.
Require an up-to-date branch and the GitHub Actions source. Do not add a bypass.

## Optional review and repair

The [shared workflows](https://github.com/aws-educate-tw/.github/tree/a45e9fb6b6c12daefcea148b9e44979aa05fbe05/review)
are pinned separately from delivery. Both are disabled by default. Keep the same
reviewed SHA in each caller and in the advisory role trust. Review pin changes as code.

- `review-pilot.yml` is an additional maintainer-dispatched review. Give it a dedicated
  inference-only `PILOT_REVIEW_ROLE`, an approved `REVIEW_PILOT_LIMIT` of 1 to 10 requests
  over the lifetime of the pilot, and `REVIEW_PILOT_ENABLED=true`. It has no release vote.
  The existing independent review remains the release check.
- `steward.yml` needs `STEWARD_APP_CLIENT_ID` for a dedicated private App. Verify the
  federation policy, main protection and the absence of bypass rights before setting
  `PR_STEWARD_ENABLED=true`. Treat the client ID and the publisher ID as private settings.
  A failed final formatting check allows one conditional whitespace fix on the
  original branch. The App push starts fresh CI and review. Any other failure,
  conflicting feedback or a changed base needs a maintainer. Check the PR checks
  and current head linked in the delivery thread. The Steward never merges.

To pause either trial, unset its enable variable and cancel active runs. Keep both
off during initial installation. Neither requires an always-on worker or schedule.

## Release boundary

Only a single validated addition to the existing campaign preset catalog from an enrolled
author on a same-repository feature branch can ship unattended. CI must succeed on the
same revision, the independent review must be clear, the base must be unchanged and
GitHub must report a clean merge. The build checks the PR template and the open issue
against the branch number. The ship job checks the current PR and issue again before merging.
A label, review request, PR comment, human review, draft, fork or any extra file
prevents automated release. Require one commit from the enrolled author and committer
directly on the tested base. Any additional commit, including a Steward repair,
or a rewritten or restored branch needs a human. Keep branch protection in place.
For an approved repair, close the held PR without merging and obtain a fresh proposal
from current main under a new issue. A manual merge does not publish the catalog.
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
Deploy the delivery handler through the reviewed Terraform plan before enabling
the new report job. That job updates the original notification with the verified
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
