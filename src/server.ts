import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { HandoverRequestSchema } from "./validation.js";
import { buildHandover } from "./reconcile.js";
import { renderHandoverPage } from "./ui/view.js";
import { AsyncLocalStorage } from "node:async_hooks";

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), "data");
const MAX_BODY_BYTES = Number(process.env.MAX_BODY_BYTES || 1_000_000);
const requestContext = new AsyncLocalStorage<{ reqId: string }>();

// Rate limit per IP (default: 60 req/min untuk umum, 15 req/min untuk POST /handover)
const RATE_WINDOW_MS = Number(process.env.RATE_WINDOW_MS || 60_000);
const GENERAL_LIMIT = Number(process.env.RATE_LIMIT_GENERAL || 60);
const HANDOVER_LIMIT = Number(process.env.RATE_LIMIT_HANDOVER || 15);

interface RateBucket {
    count: number;
    resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();
const HOST = process.env.HOST || "127.0.0.1";

function getRequestId(req: http.IncomingMessage): string {
    const raw = req.headers["x-request-id"];
    if (typeof raw === "string") {
        const cleaned = raw.trim().replace(/[^\w.-]/g, "").slice(0, 64);
        if (cleaned) return cleaned;
    }
    return crypto.randomUUID();
}

function getClientIp(req: http.IncomingMessage): string {
    // Tailscale Funnel bisa menyertakan X-Forwarded-For / socket remoteAddress
    const xff = req.headers["x-forwarded-for"];
    if (typeof xff === "string" && xff.trim()) {
        const first = xff.split(",")[0]?.trim();
        if (first) return first;
    }
    return req.socket.remoteAddress || "unknown";
}

function checkRateLimit(
    key: string,
    limit: number,
    now = Date.now()
): { allowed: boolean; remaining: number; resetSec: number } {
    const existing = rateBuckets.get(key);
    if (!existing || existing.resetAt <= now) {
        const next: RateBucket = { count: 1, resetAt: now + RATE_WINDOW_MS };
        rateBuckets.set(key, next);
        return { allowed: true, remaining: Math.max(0, limit - 1), resetSec: Math.ceil(RATE_WINDOW_MS / 1000) };
    }

    existing.count += 1;
    const resetSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    if (existing.count > limit) {
        return { allowed: false, remaining: 0, resetSec };
    }
    return { allowed: true, remaining: Math.max(0, limit - existing.count), resetSec };
}

// Pembersihan bucket kedaluwarsa agar memori tidak bocor
setInterval(() => {
    const now = Date.now();
    for (const [k, v] of rateBuckets.entries()) {
        if (v.resetAt <= now) rateBuckets.delete(k);
    }
}, RATE_WINDOW_MS).unref();

function applySecurityHeaders(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    rate?: { limit: number; remaining: number; resetSec: number },
    reqId?: string
): void {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'"
    );
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

    // Hanya set HSTS bila koneksi terindikasi HTTPS via proxy/funnel
    const proto = req.headers["x-forwarded-proto"];
    if (proto === "https") {
        res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }

    if (rate) {
        res.setHeader("X-RateLimit-Limit", String(rate.limit));
        res.setHeader("X-RateLimit-Remaining", String(rate.remaining));
        res.setHeader("X-RateLimit-Reset", String(rate.resetSec));
    }

    const resolvedReqId = reqId ?? requestContext.getStore()?.reqId;
    if (resolvedReqId) {
        res.setHeader("X-Request-Id", resolvedReqId);
    }
}

function sendJson(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    status: number,
    payload: unknown,
    rate?: { limit: number; remaining: number; resetSec: number }
): void {
    applySecurityHeaders(req, res, rate);
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(payload));
}

async function readJsonBody(req: http.IncomingMessage, maxBytes = MAX_BODY_BYTES): Promise<unknown> {
    const contentLengthHeader = req.headers["content-length"];
    if (contentLengthHeader) {
        const declared = Number(contentLengthHeader);
        if (!Number.isNaN(declared) && declared > maxBytes) {
            throw new Error("PAYLOAD_TOO_LARGE");
        }
    }

    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of req) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        total += buf.length;
        if (total > maxBytes) throw new Error("PAYLOAD_TOO_LARGE");
        chunks.push(buf);
    }
    const raw = Buffer.concat(chunks).toString("utf8").trim();
    if (!raw) throw new Error("EMPTY_BODY");
    return JSON.parse(raw);
}

const server = http.createServer(async (req, res) => {
    const startedAt = Date.now();
    const url = (req.url ?? "/").split("?")[0] || "/";
    const ip = getClientIp(req);
    const reqId = getRequestId(req);

    const isHandoverPost = req.method === "POST" && url === "/handover";
    const limit = isHandoverPost ? HANDOVER_LIMIT : GENERAL_LIMIT;
    const bucketKey = `${isHandoverPost ? "handover" : "general"}:${ip}`;
    const rl = checkRateLimit(bucketKey, limit);
    const rateMeta = { limit, remaining: rl.remaining, resetSec: rl.resetSec };

    res.on("finish", () => {
        const entry = {
            reqId,
            ip,
            method: req.method,
            url,
            status: res.statusCode,
            durationMs: Date.now() - startedAt,
        };
        if (res.statusCode >= 500) {
            console.error(JSON.stringify(entry));
        } else {
            console.log(JSON.stringify(entry));
        }
    });

    requestContext.run({ reqId }, async () => {
        if (!rl.allowed) {
            res.setHeader("Retry-After", String(rl.resetSec));
            sendJson(
                req,
                res,
                429,
                { error: "RATE_LIMIT_EXCEEDED", retryAfterSec: rl.resetSec },
                rateMeta
            );
            return;
        }

        // 1. GET / -> UI board
        if (req.method === "GET" && url === "/") {
            applySecurityHeaders(req, res, rateMeta);
            res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
            res.end(renderHandoverPage());
            return;
        }

        // 2. GET /api/sample
        if (req.method === "GET" && url === "/api/sample") {
            try {
                const [eventsRaw, proseText] = await Promise.all([
                    fs.readFile(path.join(DATA_DIR, "events.json"), "utf8"),
                    fs.readFile(path.join(DATA_DIR, "night-logs.md"), "utf8"),
                ]);
                const parsed = JSON.parse(eventsRaw) as
                    | { hotel?: unknown; note?: unknown; events?: unknown }
                    | unknown[];
                const eventFile = Array.isArray(parsed) ? { events: parsed } : parsed;
                if (!Array.isArray(eventFile.events)) throw new Error("INVALID_SAMPLE_EVENTS");
                // Keep the original events.json shape (hotel, note, events) + proseText.
                sendJson(req, res, 200, { ...eventFile, proseText }, rateMeta);
            } catch {
                sendJson(req, res, 502, { error: "SAMPLE_LOAD_FAILED" }, rateMeta);
            }
            return;
        }

        // 3. POST /handover
        if (isHandoverPost) {
            let parsedBody: unknown;
            try {
                parsedBody = await readJsonBody(req);
            } catch (err) {
                const msg = err instanceof Error ? err.message : "INVALID_JSON";
                const status = msg === "PAYLOAD_TOO_LARGE" ? 413 : 400;
                sendJson(req, res, status, { error: "INVALID_REQUEST", message: msg }, rateMeta);
                return;
            }

            const validated = HandoverRequestSchema.safeParse(parsedBody);
            if (!validated.success) {
                sendJson(
                    req,
                    res,
                    400,
                    {
                        error: "INVALID_SCHEMA",
                        details: validated.error.flatten().fieldErrors,
                    },
                    rateMeta
                );
                return;
            }

            try {
                const result = await buildHandover(validated.data);
                sendJson(req, res, 200, result, rateMeta);
            } catch (err) {
                const message = err instanceof Error ? err.message : "HANDOVER_GENERATION_FAILED";
                sendJson(req, res, 502, { error: "HANDOVER_GENERATION_FAILED", message }, rateMeta);
            }
            return;
        }

        sendJson(req, res, 404, { error: "NOT_FOUND" }, rateMeta);
    });
});

server.listen(PORT, () => {
    console.log(`Handover service listening on http://${HOST}:${PORT}`);
});