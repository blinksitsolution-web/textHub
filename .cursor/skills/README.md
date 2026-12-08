# TextHub AI Build Skills

These skill files are project instructions for an AI coding assistant. The company is **Blinks IT Solution**. The product is **TextHub** (Bulk SMS & Messaging API). Tagline: One Platform. Multiple Networks. Unlimited Possibilities.

`TextHub-Blueprint.md` is not in this repository yet. Until it arrives, `docs/decisions/` is the source of truth for decisions already made. Read that, then load the relevant skill before changing code.

## Skills

- `product-architect/SKILL.md` — product scope, domain boundaries and architecture decisions.
- `backend-engineer/SKILL.md` — backend modules, database, ledger, queue and API implementation.
- `frontend-ux/SKILL.md` — dashboard UX, accessibility and design system.
- `sms-provider-integration/SKILL.md` — provider adapters, routing, DLRs and safe retry semantics.
- `security-compliance/SKILL.md` — tenant isolation, consent, privacy and abuse prevention.
- `qa-release/SKILL.md` — test strategy, acceptance criteria and release gates.

## Global project rules

1. Treat the blueprint as the product source of truth unless a newer approved decision supersedes it.
2. Do not invent provider endpoints, payloads, authentication, rates or webhook signatures. Ask for official documentation when missing.
3. Do not store money in floating-point values.
4. Do not update wallet balance as the only record of a financial event. Use immutable ledger entries.
5. Never equate provider acceptance with handset delivery.
6. Never blindly retry an ambiguous provider timeout through a second provider.
7. Every tenant-owned record and query must be tenant-scoped and authorization-checked.
8. Use idempotency for payments, sends, webhooks and ledger posting.
9. Build a modular monolith and background workers first; avoid premature microservices.
10. Keep secrets out of source control, logs and client-side code.
11. Add tests for every financial, routing, status and tenancy behavior.
12. Before implementing a feature, state assumptions, affected modules, migrations, API changes, tests and risks.
13. Prefer small, reviewable pull requests. Do not silently rewrite unrelated modules.
14. Do not send real SMS or make real payments in tests.
