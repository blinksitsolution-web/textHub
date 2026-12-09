# TextHub

Bulk SMS & Messaging API by **Blinks IT Solution**.

One Platform. Multiple Networks. Unlimited Possibilities.

TextHub is a multi-tenant SMS aggregation platform for the Ghanaian market. Businesses and resellers hold their own organisation, GHS wallet, and (in a later phase) API credentials. Blinks buys wholesale capacity from upstream providers and earns the margin between wholesale and retail. This repository is **phase 1**: identity, tenant hierarchy, permissions, audit, ledger-ready tables, and the SMS provider contract. It does not send SMS or take payment.

## Stack

- Next.js, TypeScript, Tailwind
- NestJS, TypeScript, OpenAPI
- PostgreSQL 19, Redis 8, BullMQ
- Docker Compose
- pnpm workspaces

Currency is GHS, stored as integer pesewas.

## Prerequisites

- Node.js 24.9 or newer. NestJS 12 is ESM, and the test runner needs that runtime. The Docker images use the current Node.js LTS, 26.14.
- pnpm 12 (`corepack enable`)
- Docker with Compose

## Run it locally

One command. The first start builds the images, then Postgres, Redis, the API, the outbox worker, and the web app come up together. The API applies migrations and the demo seed before it listens.

```bash
docker compose --profile app up --build
```

- Web: http://127.0.0.1:3000
- API: http://127.0.0.1:4000
- OpenAPI: http://127.0.0.1:4000/api/docs

Postgres 19 and Redis 8.12 are the Compose images. Postgres 18 and newer keep their data under `/var/lib/postgresql`, not `/var/lib/postgresql/data`. A volume created for an older image cannot be reused; reset it with `docker compose down -v` before the first start on 19.

Copy `.env.example` to `.env` only when you want to override the local JWT secret or the admin password. The command above works without that file.

### Demo logins

These accounts are created by the seed. They are for local trial only. Change them before any shared deployment.

| Who                                 | Email                        | Password           | Lands on                      |
| ----------------------------------- | ---------------------------- | ------------------ | ----------------------------- |
| Platform admin (Blinks IT Solution) | `admin@blinksit.local`       | `ChangeMe-Admin-1` | Tenants                       |
| Direct customer (Accra Provisions)  | `ama@accra-provisions.test`  | `Market-Pass-1`    | Overview                      |
| Reseller (Northstar Agency)         | `kojo@northstar-agency.test` | `Agency-Pass-1`    | Overview, with child accounts |

A new organisation that registers at `/register` stays **pending** until the platform admin approves it. An approved reseller can create child customers. Child customers start active.

### Run the apps on the host instead

Use this when you want hot reload and only the databases in Docker.

```bash
cp .env.example .env
docker compose up -d postgres redis
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm dev
```

`pnpm dev` starts the API, the worker, and the web app. The worker publishes the outbox and runs scheduled campaigns and webhook retries. SMS uses the Hubtel sandbox until live credentials are set.

A machine without Docker is covered in [docs/run-without-docker.md](docs/run-without-docker.md), including a public HTTPS tunnel in front of the web app.

## Portals

Each role signs in on its own page. The API rejects an account that uses the wrong one and returns the correct link.

| Portal                                          | URL               |
| ----------------------------------------------- | ----------------- |
| Operator (Blinks IT Solution)                   | `/admin/login`    |
| Customer, including a reseller’s child accounts | `/login`          |
| Reseller                                        | `/reseller/login` |

The home page links to all three. A child customer who opens `/login?reseller=northstar-agency` sees Northstar’s white-label name and colour.

## What the app does

Customers send and schedule SMS, keep contacts, request sender IDs, and pay from a GHS wallet. Resellers fund child accounts and set their prices. Blinks administrators approve tenants and sender IDs and read platform margin. Without live credentials the Hubtel adapter and checkout run in sandbox mode. The feature list is [docs/feature-matrix.md](docs/feature-matrix.md). Credentials for a real launch are [docs/go-live-credentials.md](docs/go-live-credentials.md). A child customer is also seeded: `efua@kejetia-shop.test` / `Shop-Pass-1`.

## Deploy a public demo

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/blinksitsolution-web/textHub)

That button applies [`render.yaml`](render.yaml) on Render's free plan: Postgres, Key Value, the API, and the web app. Step-by-step instructions, the demo logins, and the free-tier limits are in [docs/deploy-render.md](docs/deploy-render.md).

## Checks

```bash
pnpm lint
pnpm test
```

Tests cover registration and login, refresh-token rotation, tenant isolation, reseller transfers, sandbox send and top-up, and the rule that an ambiguous provider timeout is not retried on another provider. They use the `texthub_test` database and do not call Hubtel or Paystack.

## Layout

```text
apps/api          NestJS modular monolith and outbox worker
apps/web          Next.js console
packages/shared   Permissions, GHS formatting, Ghana numbers, segment estimate
apps/api/src/providers   SMS provider interface
  hubtel/         Adapter not implemented
  advest/         Adapter not implemented — no API details invented
.cursor/skills    Project skills for later phases
docs/decisions    Architecture decisions
```

## Tenant model

`platform` (Blinks IT Solution) → `direct` business or `reseller` → `child` customer.

The tenant id used for authorisation comes from the membership (`X-Tenant-Id`), never from a body field. Platform administration is a separate permission set.

## Money, still schema-only

Three records, kept apart:

1. Customer wallet (available and reserved).
2. Provider account (what Blinks has prepaid or owes upstream).
3. Platform revenue ledger account.

Phase 1 creates the rows at zero. It does not post ledger entries. The ledger tables are append-only by design: later corrections will be reversing entries, not edits. Wallet reservation before send, and settlement after delivery, are phase 2. An ambiguous provider timeout must be marked unknown and reconciled. It must not be retried on a second provider.

## Phase 2

- Wallet engine: reserve, settle, release, refund, in one database transaction with balanced ledger entries.
- Payments: Hubtel Payments or Paystack. Verify webhooks, dedupe them, and never credit a wallet from a browser redirect.
- First real SMS path: Hubtel adapter from current official documentation and sandbox credentials, transactional outbox, delivery receipts, and reconciliation of the three financial records.
- Advest stays unimplemented until Blinks IT Solution has official documentation, sandbox credentials, rates, and callback semantics.

MFA for privileged users is a known gap. The column exists; enforcement does not.

See `docs/decisions/0001-phase-1-foundation.md`.
