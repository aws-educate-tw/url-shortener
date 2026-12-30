# URL Shortener

Read the closest implementation before editing. Keep code, pull requests and documentation
in English. Make one small change at a time. Prefer an explicit service resource or a short
function to another abstraction. Add a dependency only when existing tools cannot do the job.

## Where to work

- `src/frontend/app` is the React Router dashboard. Follow the existing TypeScript feature
  folders and HTTP client. `src/frontend/public/campaigns` is static browser code.
  Keep link previews local, preserve unrelated query values and fragments, and put regression
  tests in `src/frontend/tests`.
- `src/url_service` and `src/redirect_service` contain separate Go Lambda modules.
  Wire dependencies in `cmd`, keep business rules in `internal/service`, and keep AWS calls
  in adapters. Test with a small repository fake instead of writing production data.
- Each service owns its `terraform` directory and state. `automation/terraform` owns only
  the review and delivery service. Group Terraform by AWS service and keep different
  behaviors explicit. Use iteration when it improves readability.
- `automation/flow.py` runs from trusted main after CI. Treat PR contents as data.
  Never run contributor code with deployment credentials. Read `REVIEW.md` for review criteria.

## Serverless and cost rules

Use request-driven Lambda, API Gateway, DynamoDB `PAY_PER_REQUEST`, private S3 and CloudFront.
Keep analytics usage-based. No always-on compute, NAT gateways, provisioned concurrency,
prepaid capacity or minimum fleets. Lambda reserved concurrency is allowed as a limit.
Retained storage, DNS, logs, scheduled checks and inference can still cost money.

`scripts/lint_terraform.py` checks the reviewed resource types and versioned module sources.
Before adding a service or source, document idle cost, billing unit and permissions in the PR
and review the allowlist change. Use the five existing default tags. Keep `ManagedBy=terraform`.
Use a separate state per stack. Inspect a saved plan with private inputs before any authorized
apply. Never run apply from a contributor workflow.

## Public repository

Keep credentials, live endpoints, identifiers, state, plans and internal links out of commits,
PR descriptions, logs and screenshots. Use placeholders in examples. Do not log destination
URLs, authorization headers or raw user input. Use short-lived workload identity and keep
tokens outside model context. Check the full branch before pushing. A later deletion does
not remove a secret from Git history. Revoke and rotate exposed credentials immediately.

## Local checks

Use Python 3.11+, Go 1.25, Node 24, pnpm 10.25.0 and Terraform 1.13.5 for the common checks.
Use each stack's pinned CLI for deployment. Run from the repository root after staging changes.

```sh
python3 -m venv .local/policy
.local/policy/bin/python -m pip install --require-hashes --only-binary=:all: -r scripts/requirements.txt
.local/policy/bin/python scripts/lint_terraform.py
.local/policy/bin/python -m unittest discover -s scripts
python3 -m unittest discover -s automation
python3 scripts/check_public.py
terraform fmt -check -recursive
git ls-files -z '*.go' | xargs -0 gofmt -l
for mod in src/*/*/go.mod; do
  (cd "$(dirname "$mod")" && go vet -mod=readonly ./... && go test -mod=readonly ./... && go build -mod=readonly ./...) || exit 1
done
(cd src/frontend && set -a && . ./.env.example && set +a && pnpm install --ignore-scripts --frozen-lockfile && pnpm lint && node --test tests/campaigns.test.mjs && pnpm typecheck && pnpm build)
```

Format any listed Go files. For changed stacks use a clean checkout and run
`terraform init -backend=false -input=false -lockfile=readonly` followed by `terraform validate`
in each stack. No AWS login is needed for these checks.

## Git and deployment

Team branches use `feature/SCRUM-123-short-description` or another prefix in `scripts/lint_git.py`.
Use a scoped Conventional Commit, for example `fix(links): preserve URL fragments (SCRUM-123)`.
Validate the subject before committing. Before pushing, fetch main and run

```sh
python3 scripts/lint_git.py "$(git branch --show-current)" origin/main..HEAD
python3 scripts/check_public.py origin/main..HEAD
```

External forks can contribute without an internal issue. The build, tests and public-file rules
still apply. Every merge to main needs the current GitHub Actions check. See
[delivery](automation/README.md) for the release policy. Only one validated campaign preset
addition from an enrolled contributor can auto-ship. Code, policy, dependencies and
infrastructure changes require a maintainer decision. Never bypass a failed check.
