# URL Shortener

An MIT-licensed, self-hosted link manager with custom aliases, expiry, redirects and click analytics.
The React dashboard is served from private S3 through CloudFront. API Gateway routes requests
to Go Lambda functions backed by DynamoDB on demand. The redirect service delivers events to
S3 through Firehose for analytics. Storage, requests, data processing and transfer can incur
charges even when there are no servers to provision. DNS, retained data and custom domains
may have ongoing costs.

## Releases

[GitHub Releases](https://github.com/aws-educate-tw/url-shortener/releases) version the
source code with [Semantic Versioning](https://semver.org/). The public contract covers
link creation, redirects, expiry, campaign URL behavior and documented API responses.
A source release does not imply that a hosted dashboard or API has been deployed.

## Home page

Visitors can preview a sample campaign and try the builder at the dashboard root.
Members can sign in to manage links and view click reports.

Publish the dashboard first. Set `frontend_hostname` in the redirect stack's private
inputs to its exact DNS name, for example `app.example.org`. Review the plan before
publishing the viewer function. Only GET and HEAD at the short domain root redirect
to that HTTPS site. Query parameters are dropped and no click is recorded.
Verify both the root redirect and an existing short code. To roll back, restore
the previous function through Terraform before restoring the previous HTML.

## Campaign links

Open **Campaigns** in the dashboard or visit `/campaigns/index.html` without signing in.
Pick a preset or enter a source
and medium, then give the campaign a name. Existing query parameters and fragments
are preserved. An entered tag replaces any previous values for that tag. The preview
runs in the browser without sending the destination to a server. Use **Copy & open Links**
and paste into **Create Link** to shorten it. Avoid signed URLs, where any change to the
query string can invalidate the signature.

Choose **Multiple channels** to preview and copy a tagged URL for each selected preset.
Sign in and choose **Create links** to save short links with the campaign and channel
in each note. Each result has its own **Copy link** and **Analytics** actions.
Use **Retry remaining** before leaving or refreshing the page. The draft lives only
in this tab. Anyone with a link can see the tags, so keep sensitive data out of them.

In **Analytics**, choose **Compare channels** and select a campaign. The report combines
saved links with the same campaign name and destination after removing UTM parameters.
Expand a source and medium pair to inspect individual links. Shares use campaign clicks
as the denominator. Deleted links are excluded and earlier clicks follow the current
tags of each short code. Use **Refresh** after allowing a few minutes for new clicks.

Run `node --test src/frontend/tests/campaigns.test.mjs` for the link builder.
The [dashboard build](src/frontend/README.md#deployment-s3--cloudfront) generates both
HTML entry points. For a new bucket, set `FRONTEND_BUCKET` and `FRONTEND_ORIGIN` (an HTTPS
origin) privately and run `python3 scripts/publish_campaigns.py` from a reviewed commit
to seed the preset catalog. It verifies the served JSON and never replaces an existing
object. Subsequent catalog releases are independent of the dashboard.

## Contributing

Search [GitHub Issues](https://github.com/aws-educate-tw/url-shortener/issues) before proposing
a change. Use the feature or bug form and write in English. The URL Shortener board in
[Projects](https://github.com/aws-educate-tw/url-shortener/projects) tracks each issue through
review and closure. See [AGENTS.md](AGENTS.md) for local checks and release boundaries.

Use Node 24 and pnpm 10.25.0 in `src/frontend`. Copy `.env.example` to `.env`, supply the public
API origins and short domain, then run `pnpm install --frozen-lockfile`, `pnpm lint`,
`pnpm typecheck` and `pnpm build`. The dashboard expects an authentication API implementing
`/auth/login` and `/auth/users/me` and a compatible API Gateway authorizer. Keep API credentials
out of all client-side variables. Run `go vet ./...` and `go test ./...` in each function directory.
Run `python3 -m unittest discover -s automation` and `python3 scripts/check_public.py` at the root.

On eligible pull requests, follow **Review details** in the GitHub Actions bot's review
to see the OpenCodeReview summary. If coverage is incomplete, ask a maintainer to check
the remaining changes. A clean review alone does not authorize a release. See the
[delivery guide](automation/README.md) for eligibility and limits.

Each service has a separate Terraform state. Copy the example backend and variable files
under each `terraform/env/local-dev/` to their private names without `.example`.
Use a unique bucket prefix, configure your DNS zone, certificates, authorizer and analytics
destination, and inspect every plan before applying. The existing stacks assume an AWS account
with those shared resources and Docker for Lambda images. Never commit the filled-in files.

## URL service

```bash
cd src/url_service/terraform
terraform init -backend-config="env/local-dev/env.tfbackend" -reconfigure
terraform plan -var-file="env/local-dev/env.tfvars"
terraform apply -var-file="env/local-dev/env.tfvars"
```

# How to create a new Lambda function

```bash
# Create a new folder under src/url_service/, e.g., create_short_url
mkdir ./src/url_service/create_short_url

# cd src/url_service/<function_name>
cd ./src/url_service/create_short_url

# initialize go module github.com/aws-educate-tw/url-shortener/src/<service>/<function_name>
go mod init github.com/aws-educate-tw/url-shortener/src/url_service/create_short_url

# add aws-lambda-go dependency
go get github.com/aws/aws-lambda-go/lambda

# tidy up dependencies
go mod tidy

# Create directory structure for Hexagonal Architecture
mkdir -p cmd internal/config internal/domain internal/service internal/adapters/handler internal/adapters/repository

# create main.go in the correct location
touch cmd/main.go

# create Dockerfile
touch Dockerfile
```

# Project Structure (Hexagonal Architecture)

We follow the **Hexagonal Architecture (Ports and Adapters)** for our Lambda functions to ensure testability and separation of concerns.

```
src/url_service/<function_name>/
├── cmd/
│   └── main.go              # Entry point (Wiring everything together)
├── internal/
│   ├── config/              # Configuration loading (Env vars)
│   │   └── config.go
│   ├── domain/              # Pure business logic & Interfaces
│   │   ├── model.go         # Entities (e.g., ShortURL)
│   │   └── repository.go    # Interfaces (Output Ports)
│   ├── service/             # Application Logic (Use Cases)
│   │   └── service.go       # Business flow implementation
│   └── adapters/            # Infrastructure implementations
│       ├── handler/         # Lambda Handler (Primary Adapter)
│       │   └── lambda.go
│       └── repository/      # Database Implementation (Secondary Adapter)
│           └── dynamodb.go
├── go.mod
├── go.sum
└── Dockerfile
```

## Layer Responsibilities

1.  **cmd/main.go**: The Composition Root. It loads config, initializes adapters, injects dependencies into the service, and starts the Lambda handler.
2.  **internal/domain**: Contains pure business entities and interfaces (Ports). It has NO external dependencies (no AWS SDK, no HTTP).
3.  **internal/service**: Implements the business use cases. It depends only on the Domain layer.
4.  **internal/adapters**: Contains the implementation of interfaces (e.g., DynamoDB repository) and the entry point handler (Lambda).
5.  **internal/config**: Handles loading configuration from environment variables.
