# Night-Shift Handover Service

A hotel night-shift handover service that reconciles structured `events` (`events.json`) and free-text `proseText` (`night-logs.md`) for a single morning shift, paired with an Asana-style browser board on `/`, source-grounding drawer inspection, and **Copy JSON** (with clipboard fallback).

## Live URL

- **Browser / Vercel Deployment:** `https://backend.taild53927.ts.net`
- **Local Dev (Verified):** `http://localhost:8880`

## Architecture & Specs

- **Zero-LLM Fast Path:** Empty or whitespace-only `proseText` skips Gemini completely (`llmCalled: false`).
- **Bounded LLM Role:** Gemini (configured via `GEMINI_MODEL`, migrated to Gemini 3.5 Flash-Lite after earlier model deprecation) only extracts `quote`, `translation`, `matchedEventIds`, and `relation` for non-empty prose blocks, guarded by a 30-minute in-memory cache and concurrency cap.
- **Deterministic Rules:** `07:00:00` cutoff in `hotel.timezone` for `morningDate`, Zod schema validation (`z.preprocess` accepting both bare arrays and `{ events }` wrappers), contradiction preservation (e.g., room `312` stays open/`act`), and command neutralization for prompt-injection notes (`evt_0026`).
- **Security & Limits:** Security headers (`nosniff`, `DENY`, `no-referrer`, CSP, `Permissions-Policy`, conditional HSTS), `MAX_BODY_BYTES` enforcement, per-IP rate limiting (`429` + `Retry-After`), and `AsyncLocalStorage`-propagated `X-Request-Id`.
- **Planned Infrastructure:** Single-host Docker (`127.0.0.1:8880`) with Tailscale Funnel is documented in `DECISIONS.md` as the next deployment step beyond local `localhost:8880` verification.

## Running Locally & Tests

````bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env

# 3. Typecheck (src and test)
npm run typecheck
npx tsc --noEmit -p tsconfig.test.json

# 4. Run unit tests
npm test
# or directly:
node --import tsx --test test/handover.test.ts

# 5. Start local server
PORT=8880 npm run dev

## API Specification

| Method & Path | Purpose | Typical Status Codes |
| --- | --- | --- |
| `GET /` | Handover board UI (state/priority filters, search, source drawer, Copy JSON) | `200`, `429` |
| `GET /api/sample` | Loads sample `events` and `proseText` from `data/` | `200`, `429`, `502` |
| `POST /handover` | Reconciles `hotel`, `morningDate`, `events`, and `proseText` | `200`, `400`, `413`, `429`, `502` |

### Status & Error Codes

* `200 OK`: Handover generated (`items`, `sources`, `warnings`, `llmCalled`).
* `400 Bad Request`: Empty/malformed JSON or schema validation failure (`INVALID_REQUEST` / `INVALID_SCHEMA`).
* `413 Payload Too Large`: Request body exceeds `MAX_BODY_BYTES`.
* `429 Too Many Requests`: Per-IP rate limit exceeded; includes `Retry-After`.
* `502 Bad Gateway`: Sample load failure (`SAMPLE_LOAD_FAILED`) or fail-closed upstream LLM error (`HANDOVER_GENERATION_FAILED`), without leaking `GEMINI_API_KEY`.
* `404 Not Found`: Unknown route (`NOT_FOUND`).

## Verification with `curl`

```bash
BASE_URL="http://localhost:8880"

# 1. Sample & security headers
curl -i -sS "$BASE_URL/api/sample" | head -n 25

# 2. 400 INVALID_SCHEMA
curl -i -sS -X POST "$BASE_URL/handover" \
  -H "Content-Type: application/json" \
  -H "X-Request-Id: curl-400-check" \
  -d '{"bad":true}'

# 3. 413 PAYLOAD_TOO_LARGE
node -e 'console.log(JSON.stringify({hotel:{id:"h1",name:"Test",timezone:"+08:00"},morningDate:"2026-05-30",events:[],proseText:"x".repeat(1_200_000)}))' \
  | curl -sS -o /dev/null -w "413 -> %{http_code}\n" -X POST "$BASE_URL/handover" -H "Content-Type: application/json" --data-binary @-

# 4. Zero-LLM gate (200, llmCalled: false)
curl -i -sS -X POST "$BASE_URL/handover" \
  -H "Content-Type: application/json" \
  -H "X-Request-Id: curl-empty-001" \
  -d '{"hotel":{"id":"lumen-sg","name":"Lumen Boutique Hotel","timezone":"+08:00"},"morningDate":"2026-05-30","events":[],"proseText":"   "}'

# 5. Core payload (wrapper events.json + night-logs.md)
node -e 'const fs=require("node:fs");const raw=JSON.parse(fs.readFileSync("data/events.json","utf8"));const prose=fs.existsSync("data/night-logs.md")?fs.readFileSync("data/night-logs.md","utf8"):"";fs.writeFileSync("/tmp/nh_core.payload.json",JSON.stringify({hotel:raw.hotel,morningDate:"2026-05-30",events:raw,proseText:prose}));' && curl -sS -D /tmp/nh_core.hdr -X POST "http://localhost:8880/handover" -H "Content-Type: application/json" -H "X-Request-Id: curl-core-001" --data-binary @/tmp/nh_core.payload.json > /tmp/nh_core.out.json && head -n 1 /tmp/nh_core.hdr && node -e 'const d=JSON.parse(require("node:fs").readFileSync("/tmp/nh_core.out.json","utf8"));console.log({error:d.error,llmCalled:d.llmCalled,items:(d.items||[]).length,warnings:d.warnings,evt0026:Boolean(d.sources&&d.sources.evt_0026),room312:(d.items||[]).filter(i=>(i.refs||[]).some(r=>r==="evt_0010"||r==="evt_0012")).map(i=>({id:i.id,priority:i.priority,state:i.state,contradiction:i.contradiction,refs:i.refs}))});'
# or
bash scripts/test-core.sh

````

## Deploy Docker
```bash
docker compose up -d --build
# check log
docker compose ps
docker compose logs --tail=100
# check log with x-request-id
docker compose logs --tail=100 | grep -i "curl-smoke-001\|429\|502\|error"
```

## Logging & Correlation (`X-Request-Id`)

Each request accepts or generates a sanitized `X-Request-Id` (up to 64 chars), echoes it on the response header, and emits a structured JSON log line on `res.on("finish")`:

```json
{
  "reqId": "curl-empty-001",
  "ip": "::ffff:127.0.0.1",
  "method": "POST",
  "url": "/handover",
  "status": 200,
  "durationMs": 2
}
```

- Responses with `status >= 500` write to `console.error`; responses below `500` write to `console.log`.
- For local terminal runs, capture output with `2>&1 | tee /tmp/night-handover.log` and correlate with `grep "curl-core-001" /tmp/night-handover.log`.