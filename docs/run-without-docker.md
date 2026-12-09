# Run TextHub without Docker

Use this on a Linux machine that already has Node.js 24.9 or newer and pnpm. PostgreSQL and Redis are installed with the system packages. The browser only talks to the web app. The web app calls the API on localhost.

## Ports

| Service       | Port | Notes                                                            |
| ------------- | ---- | ---------------------------------------------------------------- |
| Web           | 3000 | What you open in a browser, or the port you put behind a tunnel  |
| API           | 4000 | Not opened to the public when the web app is on the same machine |
| PostgreSQL    | 5432 | Local only                                                       |
| Redis         | 6379 | Local only                                                       |
| Outbox worker | none | Connects to Postgres and Redis. It does not listen               |

## 1. PostgreSQL and Redis

Debian or Ubuntu package names are `postgresql` and `redis-server`. Start both, then create the role and the two databases:

```bash
sudo -u postgres psql <<'SQL'
CREATE USER texthub WITH PASSWORD 'texthub';
CREATE DATABASE texthub OWNER texthub;
CREATE DATABASE texthub_test OWNER texthub;
SQL
```

`texthub_test` is only for `pnpm test`. Redis on this install listens at `127.0.0.1:6379` with no password.

## 2. Environment

From the repository root:

```bash
cp .env.example .env
```

For this native layout the defaults in `.env.example` are already right:

```bash
DATABASE_URL=postgresql://texthub:texthub@127.0.0.1:5432/texthub?schema=public
TEST_DATABASE_URL=postgresql://texthub:texthub@127.0.0.1:5432/texthub_test?schema=public
REDIS_URL=redis://127.0.0.1:6379
PORT=4000
WEB_ORIGIN=http://127.0.0.1:3000
API_INTERNAL_URL=http://127.0.0.1:4000
JWT_ACCESS_SECRET=replace-with-a-random-string-of-at-least-32-characters
JWT_ACCESS_TTL_SECONDS=900
REFRESH_TTL_DAYS=14
COOKIE_SECURE=false
COOKIE_SAMESITE=lax
```

`JWT_ACCESS_SECRET` must be at least 32 characters and must be the same value for the API and the web app. `API_INTERNAL_URL` is the address the Next.js server uses to reach the API. Leave it on `http://127.0.0.1:4000` even when a tunnel sits in front of the web app. `WEB_ORIGIN` is the origin the browser uses. It is the API CORS allow-list. Do not set `NODE_ENV` in this file. `next build` stops when `.env` forces `NODE_ENV=development`. Quote any value that contains a space, including `SEED_ADMIN_NAME="Platform Admin"`, or `source .env` splits it.

## 3. Install, migrate, seed, run

```bash
corepack enable
corepack prepare pnpm@12.28.0 --activate
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Node.js 26 images no longer include Corepack. If `corepack` is missing, install pnpm with `npm install -g pnpm@12.28.0` instead of the two Corepack lines.

`pnpm dev` starts the API on port 4000, the outbox worker, and the web app on port 3000. Open http://127.0.0.1:3000.

To run them in separate terminals instead:

```bash
pnpm --filter @texthub/shared build
pnpm --filter @texthub/api dev
pnpm --filter @texthub/api worker
pnpm --filter @texthub/web dev
```

Demo logins, local only:

| Who                                | Email                        | Password           |
| ---------------------------------- | ---------------------------- | ------------------ |
| Platform admin                     | `admin@blinksit.local`       | `ChangeMe-Admin-1` |
| Direct customer (Accra Provisions) | `ama@accra-provisions.test`  | `Market-Pass-1`    |
| Reseller (Northstar Agency)        | `kojo@northstar-agency.test` | `Agency-Pass-1`    |

## 4. Public HTTPS tunnel

Put the tunnel on port 3000 only. The API stays on localhost. After the tunnel prints a URL such as `https://your-name.trycloudflare.com`, set these in `.env` and restart `pnpm dev`:

```bash
WEB_ORIGIN=https://your-name.trycloudflare.com
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
API_INTERNAL_URL=http://127.0.0.1:4000
NEXT_ALLOWED_ORIGINS=your-name.trycloudflare.com
```

What each one does:

- `WEB_ORIGIN` is sent to the API as the only browser origin allowed by CORS. Use the tunnel’s `https` origin, with no path.
- `COOKIE_SECURE=true` marks the session cookies `Secure`, which a browser requires on HTTPS. Leave it `false` for plain `http://127.0.0.1:3000`.
- `COOKIE_SAMESITE=lax` is correct when the browser only talks to the web app. Use `none` only if a second public host must receive the cookies, and then `COOKIE_SECURE` must stay `true` or the browser drops them.
- `API_INTERNAL_URL` stays on localhost. The Next.js server calls the API. The browser does not.
- `NEXT_ALLOWED_ORIGINS` is a comma-separated list of hostnames, without `https://`. Next.js uses it as `allowedDevOrigins` and as `experimental.serverActions.allowedOrigins`, so the dev server and server actions accept the tunnel host when it does not match the host Next sees.

Restart the web process after changing `NEXT_ALLOWED_ORIGINS`. That value is read when Next.js loads its config.
