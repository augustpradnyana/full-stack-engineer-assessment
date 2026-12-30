import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { HandoverRequestSchema } from "./validation.js";
import { buildHandover } from "./reconcile.js";
import { renderHandoverPage } from "./ui/view.js";

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), "data");

async function readJsonBody(req: http.IncomingMessage, maxBytes = 1_000_000): Promise<unknown> {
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
    const url = req.url ?? "/";

    // 1. GET /api/sample (atau GET / untuk membuka UI board)
    if (req.method === "GET" && url === "/") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(renderHandoverPage());
        return;
    }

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
            res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
            // Kembalikan struktur file events.json apa adanya (hotel, note, events) + proseText.
            res.end(JSON.stringify({ ...eventFile, proseText }));
        } catch {
            res.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ error: "SAMPLE_LOAD_FAILED" }));
        }
        return;
    }

    // 2. POST /handover
    if (req.method === "POST" && url === "/handover") {
        let parsedBody: unknown;
        try {
            parsedBody = await readJsonBody(req);
        } catch (err) {
            const msg = err instanceof Error ? err.message : "INVALID_JSON";
            res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ error: "INVALID_REQUEST", message: msg }));
            return;
        }

        const validated = HandoverRequestSchema.safeParse(parsedBody);
        if (!validated.success) {
            res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
            res.end(
                JSON.stringify({
                    error: "INVALID_SCHEMA",
                    details: validated.error.flatten().fieldErrors,
                })
            );
            return;
        }

        try {
            const result = await buildHandover(validated.data);
            res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify(result));
        } catch (err) {
            const message = err instanceof Error ? err.message : "HANDOVER_GENERATION_FAILED";
            res.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ error: "HANDOVER_GENERATION_FAILED", message }));
        }
        return;
    }

    res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "NOT_FOUND" }));
});

server.listen(PORT, () => {
    console.log(`Handover service listening on http://localhost:${PORT}`);
});