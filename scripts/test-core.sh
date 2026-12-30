#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8880}"
# Tailscale Funnel:
# BASE_URL="https://<host>.<tailnet>.ts.net"
PAYLOAD="/tmp/nh_core.payload.json"
HDR="/tmp/nh_core.hdr"
OUT="/tmp/nh_core.out.json"

node -e '
    const fs = require("node:fs");
    const raw = JSON.parse(fs.readFileSync("data/events.json", "utf8"));
    const prose = fs.existsSync("data/night-logs.md")
        ? fs.readFileSync("data/night-logs.md", "utf8") : "";
    fs.writeFileSync(
        process.argv[1],
        JSON.stringify({
            hotel: raw.hotel,
            morningDate: "2026-05-30",
            events: raw,
            proseText: prose
        })
    );
' "$PAYLOAD"

curl -sS -D "$HDR" -X POST "$BASE_URL/handover" \
    -H "Content-Type: application/json" \
    -H "X-Request-Id: curl-core-001" \
    --data-binary @"$PAYLOAD" > "$OUT"

head -n 1 "$HDR"

node -e '
    const fs = require("node:fs");
    const d = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    console.log({
        error: d.error,
        llmCalled: d.llmCalled,
        items: (d.items || []).length,
        warnings: d.warnings,
        evt0026: Boolean(d.sources && d.sources.evt_0026),
        room312: (d.items || [])
        .filter((i) => (i.refs || []).some((r) => r === "evt_0010" || r === "evt_0012"))
        .map((i) => ({
            id: i.id,
            priority: i.priority,
            state: i.state,
            contradiction: i.contradiction,
            refs: i.refs
        }))
    });
' "$OUT"
