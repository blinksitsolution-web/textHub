# 0001 — Phase 1 foundation

## Context

TextHub is a multi-tenant SMS aggregation and reseller platform owned by Blinks IT Solution. The longer product blueprint was not available when this phase was built. This record, the corrected skill files in `.cursor/skills/`, and the Phase 1 brief are the source of truth until that blueprint is added.

The company name is **Blinks IT Solution**. The product is **TextHub** (Bulk SMS & Messaging API). Tagline: One Platform. Multiple Networks. Unlimited Possibilities. Skill drafts that said "Blains" were corrected.

## Goal

A local, testable foundation: monorepo, identity, tenant hierarchy, permission checks, audit trail, ledger-ready financial tables, and the SMS provider contract. No wholesale SMS traffic and no payment capture.

## Actors and permissions

- Platform owner (Blinks IT Solution) administers tenants.
- Direct business tenants send on their own behalf (messaging itself is a later phase).
- Reseller tenants will own child customers and set retail prices (pricing engine is a later phase).
- Child customers sit under one reseller.
- Upstream providers (Hubtel first, Advest later) are not tenants.

Roles are defined in `packages/shared`. Platform permissions exist only on the platform tenant. Child-account permissions exist only on reseller tenants. Every query that reads tenant data takes the tenant id from the authenticated membership, not from a request body.

## Decisions

1. Self-registration creates a `direct` or `reseller` tenant with status `pending`. A platform admin approves or suspends it. Login is allowed while pending so the organisation can see that state. Writes that change the tenant, its members, or its children require status `active`.
2. A child customer is created by an active reseller and starts as `active`, because the reseller is accountable for that account. Platform admins can still suspend it.
3. Money is stored as integer pesewas (`bigint`) plus a currency code. The currency for this phase is GHS. There is no floating-point money column.
4. Three financial records are separate tables/accounts from day one: customer `wallets` (and their available/reserved ledger accounts), `provider_accounts` (what Blinks has prepaid or owes upstream), and platform revenue ledger accounts. Phase 1 only creates the rows. It does not post ledger entries or move balances. The ledger is append-only by design; corrections later will be reversing entries.
5. Registering a tenant writes the wallet, the two wallet ledger accounts, and an outbox event in one database transaction. A BullMQ worker publishes outbox rows. It does not send SMS.
6. Refresh tokens are random secrets stored as SHA-256 hashes and rotated on use. Reuse of a revoked token revokes the whole token family. Access tokens are short-lived JWTs. The browser session is an httpOnly cookie set by the Next.js app. API clients can use `Authorization: Bearer`.
7. Passwords are hashed with Argon2id. Failed login responses do not reveal whether the email exists.
8. Idempotency keys are stored for reseller child creation. Ambiguous provider timeouts are represented on the SMS contract as `outcome: "unknown"` and `ambiguous: true`. Nothing in this phase retries a send on a second provider.
9. Hubtel and Advest adapters are not implemented. No endpoints, payloads, signatures, or rates were invented. Advest has a `not_configured` provider account and nothing else.
10. PostgreSQL row-level security is not enabled yet. Isolation is enforced in services and covered by tests. RLS remains a later defence-in-depth task.
11. MFA and email verification columns exist. They are not enforced in this phase. Privileged MFA is a release gap, not a claim of compliance.
12. Member provisioning sets a password directly. There is no email provider, so invite links are deferred.
13. Application-layer tenant isolation is the control. Platform admin queries are the only unscoped reads, and they require platform permissions.

## Failure behaviour

- Unknown or wrong password: 401, identical message, audit `auth.login_failed`.
- Cross-tenant `X-Tenant-Id`: 403.
- Missing permission: 403.
- Pending or suspended tenant attempting a write: 403.
- Child id that is not yours: 404.
- Reused idempotency key with a different body: 409.
- Refresh token reuse: 401 and the token family is revoked.

## Acceptance for this phase

A seeded platform admin can log in. A direct customer and a reseller can register. After approval, the reseller can create a child customer. Tests show that one tenant cannot read or act on another tenant. Lint and tests pass. The stack starts with Docker Compose for PostgreSQL and Redis.

## Phase 2

Wallet reservations and settlement, balanced ledger posting, payment webhooks (Hubtel Payments or Paystack) that never credit a wallet from a browser redirect, and the first real Hubtel SMS adapter once official documentation and sandbox credentials are in hand.
