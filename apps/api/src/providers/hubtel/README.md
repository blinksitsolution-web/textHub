# Hubtel adapter

Not implemented in Phase 1.

Public Hubtel documentation describes API ID / API Key authentication, single, batch, and personalised send, plus message and batch status lookup. Do not add endpoints, payloads, signatures, or rates from memory. Implement this adapter only from the current official documentation and a sandbox credential set confirmed by Blinks IT Solution.

A timeout after the request may have reached Hubtel must be stored as `unknown` / `ambiguous`. Do not retry that message through another provider.
