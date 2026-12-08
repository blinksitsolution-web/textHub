# Skill: TextHub Backend Engineer

## Mission

Implement the TextHub backend as a modular monolith with asynchronous workers and PostgreSQL.

## Required principles

- Use the selected backend framework consistently (NestJS/TypeScript is the reference structure in the blueprint).
- Enforce tenant scope in service/repository methods; never trust tenant IDs from request bodies.
- Use PostgreSQL transactions for wallet reservations, ledger posting and outbox writes.
- Use a transactional outbox to bridge database commits and queue publication.
- Use Redis-backed queues for provider sends, DLR processing, payment reconciliation, exports and customer webhooks.
- Use integer minor currency units or exact NUMERIC; never floating point.
- Store money currency and effective rate version with every charge.
- Use UTC timestamps and E.164 phone numbers.
- Use idempotency keys for send/payment/ledger/webhook operations.

## Financial rules

- Ledger is append-only. Corrections use reversing/adjusting entries, never destructive edits.
- Ledger transactions must balance.
- Wallet reservations reduce available funds but are not final charges.
- Settle actual billable amounts and release unused holds.
- Payment webhooks must be authenticated and deduplicated.
- Never credit based only on browser redirect.
- Every manual adjustment requires reason, actor and audit record; high-value adjustments should require dual approval.

## Messaging rules

- One internal message per recipient.
- Store provider attempts separately from messages.
- Store provider raw status/error and canonical status.
- `accepted` is not `delivered`.
- Treat timeout-after-transmission as ambiguous until reconciled.
- No blind cross-provider retry when acceptance is uncertain.
- Keep provider-specific payloads and logic inside adapters.

## Deliverables for each backend task

- Migration(s)
- DTO/schema validation
- Service and repository changes
- Authorization and tenant scope
- Queue/job behavior if needed
- Structured logs and metrics
- Unit/integration tests
- API documentation
- Rollback or operational notes
