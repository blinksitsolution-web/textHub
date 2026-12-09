# Credentials for a live TextHub deployment

Sandbox mode needs none of these. The API uses the in-process mock Hubtel adapter and a sandbox checkout until the matching variables are present. Do not commit the values.

## SMS

| Variable                   | Purpose                                                                                                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `HUBTEL_SMS_CLIENT_ID`     | Business SMS client ID from Hubtel → API keys → SMS                                                                    |
| `HUBTEL_SMS_CLIENT_SECRET` | Business SMS client secret                                                                                             |
| `HUBTEL_DLR_TOKEN`         | Secret TextHub checks on `GET` query `token` for `/api/v1/providers/hubtel/dlr` and `/api/v1/providers/hubtel/inbound` |

Point Hubtel delivery and inbound callbacks at:

`https://<api-host>/api/v1/providers/hubtel/dlr?token=<HUBTEL_DLR_TOKEN>`

`https://<api-host>/api/v1/providers/hubtel/inbound?token=<HUBTEL_DLR_TOKEN>`

Hubtel's public SMS docs describe send (`POST https://sms.hubtel.com/v1/messages/send`) and status lookup (`GET /v1/messages/{messageId}`). Confirm the live account's callback shape with Hubtel before relying on it. Accepted is not delivered. A timeout after the request may have left the platform is marked ambiguous and is not sent again through another provider.

Advest stays unwired. Do not add credentials for it until Blinks has official current documentation.

## Payments

Wallet credit happens only after a verified webhook or, in sandbox, an authenticated mock completion. The browser return URL does not credit the wallet.

| Variable                    | Purpose                                                                                                                                                                                                   |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PAYSTACK_SECRET_KEY`       | Paystack secret. Initialize uses `POST https://api.paystack.co/transaction/initialize`. The webhook header is `x-paystack-signature` (HMAC SHA512 of the raw body). Amount is in pesewas, currency `GHS`. |
| `HUBTEL_API_ID`             | Payment API ID                                                                                                                                                                                            |
| `HUBTEL_API_KEY`            | Payment API key                                                                                                                                                                                           |
| `HUBTEL_COLLECTION_ACCOUNT` | Collection account number on the checkout                                                                                                                                                                 |
| `HUBTEL_CALLBACK_TOKEN`     | Query token on the checkout callback URL                                                                                                                                                                  |
| `API_PUBLIC_URL`            | Public API origin, used as the Hubtel callback host                                                                                                                                                       |
| `WEB_ORIGIN`                | Where the customer returns after checkout                                                                                                                                                                 |

Hubtel checkout is `POST https://payproxyapi.hubtel.com/items/initiate`. A callback with `ResponseCode` `0000` is checked again with `GET https://api-txnstatus.hubtel.com/transactions/{account}/status?clientReference=...` before credit.

## Email

| Variable                      | Purpose                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `SMTP_HOST`                   | When set, verification and reset mail is sent with SMTP. When unset, the same message is kept in the mock mailbox. |
| `SMTP_PORT`                   | Defaults to 587.                                                                                                   |
| `SMTP_SECURE`                 | `true` for implicit TLS, or port 465.                                                                              |
| `SMTP_USER` / `SMTP_PASSWORD` | Optional auth.                                                                                                     |
| `SMTP_FROM`                   | From address. Defaults to `TextHub <no-reply@texthub.local>`.                                                      |

## Already required

`DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET` (32+ characters), `COOKIE_SECURE=true` on HTTPS, `COOKIE_SAMESITE=lax`.

Email verification and password reset are stored in the mock mailbox (`GET /api/v1/admin/emails` for a platform admin). A live SMTP provider is not wired yet, so go-live still needs one before customers can verify without an administrator reading that log.

## Demo logins (change these before a public launch)

| Who             | Email                        | Password           |
| --------------- | ---------------------------- | ------------------ |
| Platform owner  | `admin@blinksit.local`       | `ChangeMe-Admin-1` |
| Direct customer | `ama@accra-provisions.test`  | `Market-Pass-1`    |
| Reseller        | `kojo@northstar-agency.test` | `Agency-Pass-1`    |
| Reseller child  | `efua@kejetia-shop.test`     | `Shop-Pass-1`      |

Accra Provisions demo API key: `thub_demo_ama_send_7f3a9c1e4b8d`
