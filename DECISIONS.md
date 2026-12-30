# Decisions

## What I Built

A night-shift handover service (`POST /handover` + `GET /api/sample` + Asana-style browser board on `/`) that reconciles structured `events` and free-text `proseText` for a single morning shift.

The core boundary keeps Gemini strictly as a prose reader/matcher for non-empty `proseText` blocks (extracting verbatim `quote`, `translation`, `matchedEventIds`, and `relation`), while deterministic TypeScript code enforces the `07:00` timezone cutoff, schema validation, contradiction detection, grounding checks, and response states.

## Session & Effort Log
- **Work Window:** 12:05 – 14:01 WITA (active build, debugging, UI polish, verification prep, and deploy docker -> tailscale funnle)
- **Scope Covered:** `src/server.ts` security headers/rate limiting/request-id logging, `src/validation.ts` wrapper handling, `src/ui/view.ts` board + Markdown export, TypeScript `NodeNext`/`node:*` imports, test alignment, and Gemini model migration notes.
- **Current Runtime State:** Verified locally on `http://localhost:8880` (Docker `127.0.0.1:8880` and Tailscale Funnel remain planned next steps).

## AI Agent Tool

| Tool / Model | Primary Function |
| :--- | :--- |
| **OpenCode Desktop** *(with DeepSeek V4 Flash)* | Used for bug fixing, adding features |
| **Antigravity** | Fixing errors and warnings in the VSCodium text editor. |
| **Google Gemini** | Understanding requirements in `BRIEF.md`, creating initial designs, and assisting with LLM model selection. |


## Limits & Constraints

- **Deployment & HA:** Planned for Docker on a single always-on host exposed via Tailscale Funnel (with Vercel option for static/serverless adaptation noted in `README.md`). Currently verified locally on `http://localhost:8880`; process restarts clear in-memory LLM cache, concurrency queues, and rate-limit buckets.
- **No authentication / shared limits:** The endpoint is unauthenticated for evaluation. Body size (`MAX_BODY_BYTES`), per-IP rate limits (`65` general / `15` handover req/min by default, configurable via env), concurrency caps, and cache TTL are shared across callers.
- **Zero-LLM fast path:** When `proseText` is empty or whitespace-only, Gemini is never called (`llmCalled: false`). Structured events are reconciled deterministically without model calls.
- **Cutoff boundary behavior:** Events are evaluated against `07:00:00` in `hotel.timezone` for `morningDate`. Malformed timestamps are excluded from eligible events; prose blocks do not carry independent timestamps unless parsed upstream.
- **Prompt injection & non-Latin risks:** Instruction-like notes (`evt_0026`) are neutralized as commands and flagged for manual review. Machine translations can still miss subtle idioms, word-form numbers, or added names; `sources[id].text` always preserves raw input.
- **Contradiction asymmetry:** Wrongly closing an issue is treated as worse than keeping it visible. Conflicting signals (such as room `312` disputes, `item_prose_10`) stay open/`act` with warnings rather than `newly_resolved` or `resolved_earlier`.
- **Fail-closed upstream errors:** Provider timeouts, `429` rate limits, or invalid JSON responses return `502` (never a fabricated `200` with empty `items`).
- **Dynamic thread matching:** Topic slugs are open strings rather than a rigid enum, so unseen incidents do not collapse into a single misleading bucket.

## LLM Model Migration: Deprecation to Gemini 3.5 Flash-Lite
- **Context:** Earlier Gemini model IDs configured for prose extraction hit deprecation / "no longer available" errors during verification.
- **Decision:** Switch the default Gemini model in `src/llm/gemini.ts` (and `.env.example`) to Gemini 3.5 Flash-Lite (configurable via `GEMINI_MODEL`), preserving the zero-LLM gate on empty/whitespace `proseText`, 30-minute in-memory cache, and concurrency cap to protect free-tier quota.
- **Trade-offs & Risks:** Hosted model availability and rate-limit tiers can still change upstream; mitigated by keeping the model name env-driven and failing closed with `502` on upstream errors without leaking `GEMINI_API_KEY`.

## Input Wrapper Compatibility & UI Export Enhancements
- **Context:** Raw `data/events.json` is a wrapper object (`{ hotel, note, events }`), whereas initial strict schema/UI assumptions expected a bare `events` array.
- **Decision:** Support both bare arrays and `{ events }` wrappers via `z.preprocess` in `src/validation.ts`, normalize `hotel.timezone` in `src/ui/view.ts`, and add `Export Markdown` (with clipboard fallback), priority/state filters, search, and source-grounding drawer inspection.
- **Trade-offs & Risks:** Tolerating wrapper objects slightly widens input parsing; invalid non-array structures still return `400 INVALID_SCHEMA` and `MAX_BODY_BYTES` still enforces `413`.

## TypeScript Node Types, Observability & Rate-Limit Posture
- **Context:** Editor/compiler diagnostics flagged `node:*` imports, `process.env`, deprecated `esModuleInterop` under `NodeNext`, and a test assertion mismatch (`out.events` vs `out.items`/`sources`); local debugging also lacked per-request correlation logs.
- **Decision:** Explicitly wire `@types/node` (`types: ["node"]`), remove deprecated `esModuleInterop` where `NodeNext` is used, align `test/handover.test.ts` assertions with `HandoverResponse`, propagate `X-Request-Id` via `AsyncLocalStorage` into structured JSON logs, and enforce per-IP in-memory rate limits (`429` + `Retry-After`) plus security headers in `src/server.ts`.
- **Trade-offs & Risks:** Single-node in-memory buckets reset on restart and share IP keys behind proxies/Funnel; acceptable for single-node local/Funnel verification.