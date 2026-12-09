# TextHub feature matrix

Company: Blinks IT Solution. Product: TextHub. Currency: GHS, stored as integer pesewas.

Compared with the phase-1 architecture, the six TextHub skills, and public product pages for Hubtel, mNotify, Arkesel, Twilio, Africa's Talking, Termii, ClickSend, and Infobip. Those pages describe what a customer can see. They are not claims about private implementations or unpublished prices.

| Feature                                                       | Status | Notes                                                                                                                                    |
| ------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in, refresh rotation, tenant hierarchy, roles, isolation | built  | Unchanged from phase 1, plus API-key auth bound to one tenant.                                                                           |
| Team members                                                  | built  | Add, and the existing owner/admin assignment rules. Role edit and email invite are still the create-member form.                         |
| Email verification and password reset                         | built  | Tokens are stored and the link is written to the mock mailbox. Platform admins read it at `GET /api/v1/admin/emails`. SMTP is not wired. |
| TOTP two-factor                                               | built  | Setup, enable, disable, and a code required at login when it is on.                                                                      |
| Notification settings and low-balance alert                   | built  | Alert fires when available balance crosses the threshold. Preferences are stored.                                                        |
| Rate limiting                                                 | built  | Global throttle, tighter auth throttle, OTP capped at 5 per 10 minutes.                                                                  |
| Audit log                                                     | built  | Includes register, login, sends, transfers, adjustments, and sender decisions.                                                           |
| Double-entry ledger and wallet cache                          | built  | Append-only, balanced, idempotent. Reservation, settlement, and release.                                                                 |
| Customer wallet, provider prepaid, platform revenue and cost  | built  | Separate accounts. Provider prepaid is reduced on settlement.                                                                            |
| Paystack and Hubtel checkout, sandbox when keys are absent    | built  | Credit only after signature or status check, or an authenticated sandbox completion.                                                     |
| Admin credit/debit with a second approver over GHS 500        | built  | Pending adjustments are visible to platform admins.                                                                                      |
| Invoices, ledger history                                      | built  | Receipts for top-ups and adjustments. CSV message export.                                                                                |
| Wholesale and retail rates, MTN / Telecel / AirtelTigo        | built  | Demo rates, not a carrier tariff. Child price cannot sit under the reseller buy rate.                                                    |
| GSM-7 / Unicode preview and cost                              | built  | Segment count before send. Charge uses the same rules.                                                                                   |
| Hubtel SMS adapter and sandbox                                | built  | Live call is `POST https://sms.hubtel.com/v1/messages/send` when client id and secret exist. Otherwise sandbox.                          |
| Advest                                                        | stub   | No request is sent. No API was invented.                                                                                                 |
| Routing and failover                                          | built  | Primary plus optional fallback. Ambiguous timeouts stay on hold and are not sent to the other provider.                                  |
| Quick send, bulk, schedule, daily/weekly recurrence           | built  | Worker promotes due campaigns. `RUN_WORKER_IN_API` still starts that loop on Render.                                                     |
| Contacts, groups, CSV and xlsx import, `{{name}}` templates   | built  | xlsx is read from the first worksheet.                                                                                                   |
| Message history and campaign list                             | built  | Filter by status and text.                                                                                                               |
| Delivery receipts                                             | built  | Sandbox delivers immediately. Live Hubtel lookup and a token-guarded callback.                                                           |
| Inbound inbox and STOP                                        | built  | STOP, STOPALL, UNSUBSCRIBE, CANCEL, QUIT suppress the number.                                                                            |
| Ghana number cleaning                                         | built  | Normalise, drop invalid, drop duplicates, drop suppressed.                                                                               |
| Sender ID request, document, admin approve/reject             | built  | Document up to 1.5 MB, stored as bytes and a hash.                                                                                       |
| API keys, scopes, rotate, revoke, IP allowlist                | built  | Secret shown once. Demo key is documented and must be revoked before a public launch.                                                    |
| REST send, balance, status, OTP                               | built  | OTP is hashed, expires in 5 minutes, and is sent as SMS.                                                                                 |
| Signed webhooks and retry log                                 | built  | HMAC-SHA256, up to 6 attempts.                                                                                                           |
| OpenAPI                                                       | built  | `/api/docs`.                                                                                                                             |
| Reseller child create, fund, price plan, branding, margin     | built  | Branding stores logo URL, colour, and custom domain. DNS is outside the app.                                                             |
| Admin tenants, providers, analytics, settings, audit          | built  | Charts for 14-day volume, revenue, cost, and margin.                                                                                     |
| Dashboards per role                                           | built  | Customer, reseller, and platform pages read the same APIs.                                                                               |

## Owner console

Public operator consoles (Twilio, Infobip, Africa's Talking, Termii, ClickSend, mNotify, Arkesel, Hubtel business dashboards, and white-label reseller panels such as Jasmin/Kannel admin UIs) group the same jobs: traffic, customers, sender IDs, connectors and routes, money, reports, support, and system health. TextHub's platform owner now has that grouping. Figures below are product status, not claims about those companies' private tools.

| Area                                                                        | Status | Notes                                                                                                                                                                      |
| --------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grouped owner navigation                                                    | built  | Overview, customers, routing, finance, support, security, system.                                                                                                          |
| Operations KPIs, network split, provider latency, live feed, alerts         | built  | Last 24 hours. Queue depth includes queued messages and the outbox.                                                                                                        |
| Tenant profile: KYC, manager, notes, TPS, daily cap, postpaid credit        | built  | Caps are enforced on send. Postpaid may draw the wallet down to the credit limit.                                                                                          |
| Impersonation                                                               | built  | Platform owner only. Audited as `admin.impersonate`. API returns the owner session.                                                                                        |
| Global message search, held resend, campaign moderation                     | built  | Ambiguous messages cannot be resent onto another provider.                                                                                                                 |
| Content keyword rules and platform blacklist                                | built  | `casino` is blocked in the demo. A sample DND number is seeded.                                                                                                            |
| Sender registry with per-network status                                     | built  | Status is an operator record, not a live network registration.                                                                                                             |
| Routing rules, MCC/MNC prefixes, provider balances                          | built  | First matching rule wins. Advest still does not send.                                                                                                                      |
| Finance: payments, VAT setting, adjustments, promotions, CSV/XLS/PDF export | built  | `WELCOME100` adds GHS 10.00 once a top-up is confirmed. Reports export from the analytics page. The worker emails a due daily report.                                      |
| Support tickets, announcements, notice templates                            | built  |                                                                                                                                                                            |
| Login history, sessions, API key oversight, admin MFA flag, IP rules        | built  | MFA enforcement flag defaults off so existing operators can still sign in.                                                                                                 |
| SMTP, maintenance mode, feature flags, job counts, backup note              | built  | SMTP uses `SMTP_HOST` and falls back to the mock mailbox.                                                                                                                  |
| Separate portals                                                            | built  | `/admin/login`, `/login`, `/reseller/login`. The API rejects the wrong portal. Child customers use `/login`, with reseller branding via `?reseller=` or the custom domain. |

## Page audit (customer, reseller, child, owner)

Before this pass, list pages for contacts, campaigns, developer tools, and most owner screens rendered data with no create, edit, or delete control. Send, wallet top-up, sender requests, child creation, tenant approve/suspend, and role creation already posted. After this pass, the pages below submit a form or button that the API writes.

| Page                                                                                                   | Before             | After                                                              |
| ------------------------------------------------------------------------------------------------------ | ------------------ | ------------------------------------------------------------------ |
| Customer dashboard, send, wallet, sender IDs, settings                                                 | working or partial | working, plus SMS credit bundles, onboarding checklist             |
| Contacts, groups, CSV import                                                                           | read-only          | add, import, delete                                                |
| Campaign list and detail                                                                               | list only          | detail shows each recipient status                                 |
| Developer keys, webhooks, OTP                                                                          | read-only          | create, revoke, sign, send/verify                                  |
| Birthday SMS, request a service                                                                        | missing            | working                                                            |
| Reseller children, transfers, prices                                                                   | partial            | children and transfers already posted; prices remain the rate list |
| Owner operations, tenants, moderation, finance, DND, flags, maintenance, announcements, roles, refunds | read-only lists    | buttons and forms post to the API                                  |

## Still not done

| Item                          | Why                                                                                                                                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live SMTP without SMTP_HOST   | With `SMTP_HOST` set, mail is sent over SMTP. Without it, the same message stays in the mock mailbox.                                                                                                         |
| Advest sending                | Official docs and a contract are still required.                                                                                                                                                              |
| Hubtel inbound field contract | Public SMS docs used here cover send and status, not a signed inbound schema. The callback accepts `From`/`To`/`Content` (or lowercase) and ignores anything else. Confirm the account's payload with Hubtel. |
| HLR network lookup            | Network is a Ghana prefix hint, not a carrier lookup.                                                                                                                                                         |
| Dual control below GHS 500    | Smaller adjustments post immediately and are still audited.                                                                                                                                                   |
| Custom domain TLS             | The domain is stored. Serving the white-label host is a DNS and proxy task.                                                                                                                                   |

## Regulatory note

Consent, opt-out, and retention are product controls, not a legal opinion. Ghana's Data Protection Act and electronic-communications rules need review by qualified Ghanaian counsel before go-live claims.
