# Skill: TextHub Security, Privacy and Compliance Engineer

## Mission

Protect customer tenants, recipient data, provider credentials, payments and platform operations.

## Tenant security

- Enforce tenant membership and permission checks on every request.
- Use tenant-scoped queries and consider PostgreSQL RLS as defence in depth.
- Test horizontal privilege escalation and cross-tenant object access.
- Keep platform-admin access separate from tenant roles.
- Audit impersonation and support access.

## Secrets and authentication

- Store provider/payment credentials in a secrets manager or encrypted secret store.
- Hash API keys; show secret only once.
- Support scopes, expiry, rotation and revocation.
- Require MFA for privileged users.
- Redact tokens, phone numbers and message bodies from logs where possible.
- HTTPS only.

## Ghana compliance design requirements

- Capture consent purpose, source, timestamp and evidence where applicable.
- Maintain suppression/opt-out lists and enforce them before dispatch.
- Keep campaign classification (transactional/marketing) and audit trail.
- Support data subject requests, retention and deletion workflows.
- Review Data Protection Act, DPC obligations and Electronic Communications Regulations with Ghanaian counsel.
- Do not describe platform design as proof of legal compliance.

## Abuse controls

- Tenant limits and velocity controls
- Risk-based campaign review
- Destination and spend anomaly detection
- Prohibited content and impersonation controls
- Complaint handling and account suspension
- New-account restricted sending limits
- Admin audit trail and appeal process

## Release gates

- Threat model completed
- Tenant isolation tests pass
- Secrets scan passes
- Payment webhook verification tested
- Consent/suppression enforcement tested
- Backup restore tested
- Incident response contacts/runbook defined
