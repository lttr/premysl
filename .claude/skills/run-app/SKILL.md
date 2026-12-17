---
name: run-app
description: Start, check and stop Premysl's dev or production server, optionally with offline fakes and a test session. Use before driving the app in a browser, or when /verify needs the app running.
---

# Run the app

`nuxt.config.ts` pins the dev port to 5040. When another instance or worktree already holds it, pick a free port and pass `--port`:

```bash
PORT=5040; while curl -s -o /dev/null "localhost:$PORT"; do PORT=$((PORT+1)); done; echo $PORT
```

## Dev server

Start it in the background (Monitor or `run_in_background`), not in the foreground:

```bash
./node_modules/.bin/nuxt dev --port $PORT
```

It's ready when `curl -sf localhost:$PORT/api/health` returns `{"status":"ok"}`.

### Offline, with a session

Real LLM, GitHub and Voyage calls need keys. To run without them, put the flags in a separate env file and pass it with `--dotenv`; inline `NUXT_*` variables don't reach the server:

```bash
cp .env /tmp/premysl-dev.env
printf 'NUXT_FAKE_EXTERNALS=1\nNUXT_PUBLIC_REQUIRE_AUTH=false\n' >> /tmp/premysl-dev.env
./node_modules/.bin/nuxt dev --port $PORT --dotenv /tmp/premysl-dev.env
```

`GET /auth/test-login` then sets a session cookie (`curl -c jar`), and `GET /test/seed-repo` links a fixture repository.

## Production build

Hydration and server-only bugs only show up here. The fakes are dev-only, so this needs the real keys from `.env`:

```bash
vp run build && (set -a; . ./.env; set +a; PORT=$PORT node .output/server/index.mjs)
```

## Stop

Stop by port, so other node processes survive: `fuser -k $PORT/tcp`.

## Rules

- Drive the app headless. Don't open the user's browser.
- Stop the servers you started when you're done.
