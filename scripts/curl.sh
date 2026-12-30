BASE_URL="${BASE_URL:-http://127.0.0.1:8880}"
# Tailscale Funnel:
# BASE_URL="https://<host>.<tailnet>.ts.net"

echo "=== 1. GET / & GET /api/sample (headers + security) ==="
curl -sS -o /dev/null -w "GET / -> %{http_code}\n" "$BASE_URL/"
curl -i -sS "$BASE_URL/api/sample" | awk 'BEGIN{RS="\r\n\r\n"} NR==1{print}' | grep -iE "^(HTTP/|x-content-type-options|x-frame-options|referrer-policy|content-security-policy|x-request-id|x-ratelimit-)"

echo "=== 2. 404 & 400 (INVALID_SCHEMA) ==="
curl -sS -o /dev/null -w "GET /missing -> %{http_code}\n" "$BASE_URL/missing"
curl -i -sS -X POST "$BASE_URL/handover" \
  -H "Content-Type: application/json" \
  -H "X-Request-Id: curl-400-check" \
  -d '{"bad":true}' | tail -n 6

echo "=== 3. 413 (PAYLOAD_TOO_LARGE) ==="
node -e '
  const payload = JSON.stringify({
    hotel: { id: "h1", name: "Test", timezone: "+08:00" },
    morningDate: "2026-05-30",
    events: [],
    proseText: "x".repeat(1_200_000)
  });
  process.stdout.write(payload);
' | curl -sS -o /dev/null -w "POST /handover (oversize) -> %{http_code}\n" \
    -X POST "$BASE_URL/handover" \
    -H "Content-Type: application/json" \
    --data-binary @-

echo "=== 4. Zero-LLM gate (empty proseText -> 200, llmCalled: false) ==="
curl -sS -D /tmp/nh_empty.hdr -X POST "$BASE_URL/handover" \
  -H "Content-Type: application/json" \
  -H "X-Request-Id: curl-empty-001" \
  -d '{"hotel":{"id":"lumen-sg","name":"Lumen Boutique Hotel","timezone":"+08:00"},"morningDate":"2026-05-30","events":[],"proseText":"   "}'
echo ""
grep -iE "^(HTTP/|x-request-id|x-ratelimit-)" /tmp/nh_empty.hdr

echo "=== 5. Core payload (wrapper events.json + prose) ==="
TMP_PAYLOAD="/tmp/nh_core_payload.json"
node -e '
  const fs = require("node:fs");
  const raw = JSON.parse(fs.readFileSync("data/events.json", "utf8"));
  const prose = fs.existsSync("data/night-logs.md") ? fs.readFileSync("data/night-logs.md", "utf8") : "";
  fs.writeFileSync(process.argv[1], JSON.stringify({
    hotel: raw.hotel,
    morningDate: "2026-05-30",
    events: raw,
    proseText: prose
  }));
' "$TMP_PAYLOAD"

curl -sS -D /tmp/nh_core.hdr -X POST "$BASE_URL/handover" \
  -H "Content-Type: application/json" \
  -H "X-Request-Id: curl-core-001" \
  --data-binary @"$TMP_PAYLOAD" > /tmp/nh_core.json

echo "CORE HTTP: $(head -n 1 /tmp/nh_core.hdr)"
grep -iE "^(x-request-id|x-ratelimit-)" /tmp/nh_core.hdr
node -e '
  const fs = require("node:fs");
  const d = JSON.parse(fs.readFileSync("/tmp/nh_core.json", "utf8"));
  console.log({
    error: d.error,
    llmCalled: d.llmCalled,
    itemCount: Array.isArray(d.items) ? d.items.length : undefined,
    warnings: d.warnings,
    hasEvt0026Source: Boolean(d.sources && d.sources["evt_0026"]),
    room312: (d.items || []).filter(i => (i.refs || []).some(r => r === "evt_0010" || r === "evt_0012"))
      .map(i => ({ id: i.id, priority: i.priority, state: i.state, contradiction: i.contradiction, refs: i.refs }))
  });
'

echo "=== 6. Rate limit 429 probe ==="
for i in $(seq 1 25); do
  code=$(curl -sS -o /tmp/nh_rl.json -D /tmp/nh_rl.hdr -w "%{http_code}" \
    -X POST "$BASE_URL/handover" \
    -H "Content-Type: application/json" \
    -d '{"hotel":{"id":"h1","name":"Test","timezone":"+08:00"},"morningDate":"2026-05-30","events":[],"proseText":""}')
  if [ "$code" = "429" ]; then
    echo "Hit 429 at request #$i"
    grep -iE "^(retry-after|x-request-id|x-ratelimit-)" /tmp/nh_rl.hdr
    cat /tmp/nh_rl.json; echo
    break
  fi
done