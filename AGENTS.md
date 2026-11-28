# AGENTS.md

## Run Node only in the container

Never run `node`, `npm`, or `npx` on the host — including `npm test`. Use Podman.

Tests (from the repo root; verified 12/12):

```sh
podman run --rm --security-opt label=disable \
  -v "$PWD":/app:ro -v /app/node_modules -w /app \
  docker.io/library/node:22-slim sh -c 'npm ci && npm test'
```

The repo mount is read-only and `node_modules` is a throwaway volume. `--security-opt label=disable` is required on Fedora SELinux, matching `container.sh`.

Run or rebuild the app:

```sh
./container.sh start   # npm ci && npm run build && npm start in Podman
./container.sh logs    # first build takes ~1 min
./container.sh stop
```

App: http://localhost:3000.

## Layout

- `server/index.js` — Express 5 API and serving. `--production` or `NODE_ENV=production` serves `dist`; otherwise Vite runs in middleware mode.
- `server/translate.js` — validation, prompt, provider request. OpenCode Go is detected from `AI_BASE_URL`.
- `src/App.jsx` — the entire client UI; `src/examples.js` has the 4 chat modes and 40 demo pairs; `src/reportExamples.js` has 15 report demos.
- `tests/app.test.js` — single `node --test` file, 12 top-level tests named TC1–TC3 and TC7–TC13 (no TC4–TC6; those are manual browser checks).
- `meta/docs/respect/app_req.md` — requirement and test map; `meta/plans/implementation.md` — implementation plan. Update both when behavior changes.

Code is deliberately terse (compact one-liners, no formatter config). Match the surrounding files instead of reformatting them.

## Behavior to preserve

- All 55 demo pairs (40 chat, 15 report) work without a key; never present a preset as AI output.
- `.env` is server-only: `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`. Never prefix secrets with `VITE_`. `.env` is ignored; `.env.example` contains placeholders only.
- Go preset: `AI_BASE_URL=https://opencode.ai/inference/go/openai/v1`. The server adds `x-opencode-session` and a real `User-Agent`; 401/403 must surface to the user, including for preset input.
- Default model `gpt-6-luna` uses `reasoning_effort: "none"` and `max_completion_tokens`; other models keep `temperature` and `max_tokens`.
- API: 20 requests/minute/IP in memory, cross-site browser requests blocked, CSP permits Telegram embedding. Do not add request-body logging.
