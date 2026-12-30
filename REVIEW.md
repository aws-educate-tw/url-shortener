# Pull request review

Report a reproducible change in behavior on an added line. Explain the trigger,
the effect and the smallest fix. Skip cosmetic nits and issues enforced by CI.
Do not repeat private inputs in comments.

- Links must preserve existing query parameters and fragments. Allow only HTTP
  and HTTPS destinations. Never log destination URLs or request headers.
- Keep writes authenticated and honor the selected short domain, expiry and
  alias uniqueness. Never replace a link when creating another one.
- Flag changes to deployment scope, credentials, retention or rollback behavior.
- Treat missing evidence or a truncated patch as incomplete coverage.
