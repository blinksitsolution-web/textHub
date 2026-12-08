# Skill: TextHub QA and Release Engineer

## Mission

Prove the SMS brokerage platform is correct, safe and operable before release.

## Test critical paths

1. Signup, tenant creation, membership and role boundaries.
2. Payment initiation, webhook verification, duplicate callback and reversal.
3. Wallet reservation, settlement, release and refund.
4. Ledger balancing and idempotent posting.
5. Ghana phone number normalisation and duplicate removal.
6. GSM-7/Unicode segmentation and segment price calculation.
7. Sender ID approval restrictions.
8. Campaign creation, scheduling, fanout and cancellation.
9. Provider acceptance, delivery receipt, rejection and unknown state.
10. Provider timeout after transmission and no duplicate failover.
11. Customer webhook signature, retry and replay.
12. Reseller parent-child tenant permissions and credit transfer.
13. Tenant isolation and admin audit.

## Required test layers

- Unit tests for deterministic business logic.
- Integration tests with PostgreSQL/Redis and mocked providers.
- Provider sandbox tests only with explicit permission.
- E2E tests for customer/admin workflows.
- Load tests for CSV import, campaign fanout, DLR bursts and concurrent wallet holds.
- Security tests for tenant escape, API-key leakage, webhook spoofing and privilege escalation.

## Release checklist

- Migrations tested on a production-like copy.
- Rollback/forward plan documented.
- No real SMS or payment calls in automated test suites.
- Queue depth and provider health dashboards available.
- Dead-letter queue replay procedure documented.
- Backups and restore verified.
- Reconciliation report reviewed.
- No critical/high unresolved security issues.
- Support and incident escalation path ready.
