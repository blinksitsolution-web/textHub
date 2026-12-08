# Skill: TextHub SMS Provider Integration Engineer

## Mission

Integrate SMS gateways behind a stable internal provider interface without leaking provider-specific behavior into business logic.

## Non-negotiable rules

- Obtain official, current provider documentation and sandbox credentials first.
- Never guess base URLs, endpoints, auth headers, payload fields, webhook signatures, rates or throughput.
- Keep credentials encrypted at rest and never return them to the browser.
- Implement adapter contract: send, status lookup, batch lookup (if supported), webhook verification/parsing and balance query (if supported).
- Store raw request/response metadata with secrets and message body redacted where possible.
- Persist provider batch/message IDs for every recipient.
- Normalise provider statuses but retain raw status and error code.
- A provider success response may only mean accepted/queued.
- Handle DLRs idempotently; deduplicate provider event IDs.
- Implement bounded retries only for errors proven safe to retry.
- On timeout after a request may have reached provider, mark ambiguous/unknown and reconcile before retrying.
- Never send the same message through both providers as routine “load balancing”.

## Routing

Eligibility checks: country, network, sender approval, provider capability, tenant policy, route health, provider balance, cost, throughput and quality.
Support manual primary, lowest cost (with quality floor), quality first, weighted and tenant override.
Record route decision and reason for every message.

## Provider onboarding checklist

1. Official docs and base URL
2. Sandbox and test destination restrictions
3. Authentication and key rotation
4. Single/bulk/personalised endpoints
5. Batch size and throughput limits
6. Message IDs and status lookup
7. DLR webhook payload and signature
8. Network/country coverage
9. Sender ID registration
10. Rate card by network/encoding/segment
11. Accepted vs delivered semantics
12. Retry, timeout, duplicate and refund behavior
13. Balance and invoice reconciliation
14. SLA and escalation contacts

## Specific provider notes

- Hubtel: public docs describe API ID/API Key authentication, single/batch/personalised send and message/batch status lookup. Confirm the current business account contract and exact DLR options.
- Advest: do not implement until Blinks has obtained and verified official current documentation, sandbox credentials, commercial rates and callback semantics.

## Tests

Use mocked HTTP and provider sandbox only. Test success, validation failure, rate limit, auth failure, server error, timeout-before-send, timeout-after-send, duplicate callback, out-of-order callback, missing DLR and provider failover eligibility.
