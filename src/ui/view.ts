export function renderHandoverPage(): string {
    return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Night Handover — Asana Board</title>
  <style>
    :root { --bg:#f6f8f9; --card:#fff; --line:#e2e8f0; --ink:#0f172a; --muted:#64748b; --accent:#2563eb; }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin:0; background:var(--bg); color:var(--ink); padding:20px; }
    .wrap { max-width:1200px; margin:0 auto; display:grid; gap:16px; }
    .panel { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:16px; }
    .grid-2 { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
    textarea { width:100%; min-height:170px; border:1px solid var(--line); border-radius:8px; padding:10px; font-family:ui-monospace,monospace; font-size:12px; }
    .toolbar { display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin-bottom:12px; }
    button { background:var(--accent); color:#fff; border:0; border-radius:8px; padding:9px 14px; font-weight:600; cursor:pointer; }
    button.secondary { background:#e2e8f0; color:var(--ink); }
    .board { display:grid; grid-template-columns:repeat(3,minmax(260px,1fr)); gap:14px; align-items:start; }
    .col { background:#eef2f6; border-radius:12px; padding:12px; }
    .col h3 { margin:0 0 10px; font-size:14px; text-transform:uppercase; letter-spacing:.04em; }
    .task { background:var(--card); border:1px solid var(--line); border-left:4px solid var(--accent); border-radius:10px; padding:12px; margin-bottom:10px; }
    .task.act { border-left-color:#dc2626; }
    .task.pending { border-left-color:#d97706; }
    .task.fyi { border-left-color:#16a34a; }
    .meta { display:flex; gap:6px; flex-wrap:wrap; font-size:11px; color:var(--muted); margin-top:8px; }
    .pill { background:#f1f5f9; padding:2px 8px; border-radius:999px; }
    .warn { background:#fef3c7; border:1px solid #f59e0b; border-radius:10px; padding:10px 14px; font-size:13px; }
    @media (max-width:900px) { .grid-2, .board { grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="panel">
      <div class="toolbar">
        <label>Morning Date <input id="morningDate" type="date" value="2026-05-30" /></label>
        <label>Hotel ID <input id="hotelId" value="lumen-sg" size="12" /></label>
        <label>Hotel Name <input id="hotelName" value="Lumen Boutique Hotel" size="20" /></label>
        <label>Timezone <input id="timezone" value="+08:00" size="7" /></label>
        <button id="btnLoadSample" class="secondary" type="button">Load Sample (GET)</button>
        <button id="btnRun" type="button">Generate Handover (POST)</button>
        <span id="status" style="font-size:13px;color:#64748b;"></span>
      </div>
      <div class="grid-2">
        <div>
          <label><strong>events.json (hotel, note, events)</strong></label>
          <textarea id="eventsInput"></textarea>
        </div>
        <div>
          <label><strong>proseText (night-logs.md)</strong></label>
          <textarea id="proseInput"></textarea>
        </div>
      </div>
    </div>

    <div id="warningsBox"></div>

    <div class="board">
      <div class="col"><h3>Act</h3><div id="col-act"></div></div>
      <div class="col"><h3>Pending</h3><div id="col-pending"></div></div>
      <div class="col"><h3>FYI</h3><div id="col-fyi"></div></div>
    </div>
  </div>

  <script>
    const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));

    function applyHotel(hotel) {
      if (!hotel) return;
      if (hotel.id) document.getElementById("hotelId").value = hotel.id;
      if (hotel.name) document.getElementById("hotelName").value = hotel.name;
      if (hotel.timezone) document.getElementById("timezone").value = hotel.timezone;
    }

    function syncHotelFromEventsInput() {
      try {
        const parsed = JSON.parse(document.getElementById("eventsInput").value);
        if (parsed && !Array.isArray(parsed) && parsed.hotel) applyHotel(parsed.hotel);
      } catch {
        // Biarkan input hotel apa adanya selama JSON belum valid.
      }
    }

    async function loadSample() {
      document.getElementById("status").textContent = "Loading sample…";
      try {
        const res = await fetch("/api/sample");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "SAMPLE_LOAD_FAILED");
        if (!Array.isArray(data.events)) throw new Error("Sample events must be an array");
        const eventFile = { hotel: data.hotel, note: data.note, events: data.events };
        document.getElementById("eventsInput").value = JSON.stringify(eventFile, null, 2);
        document.getElementById("proseInput").value = data.proseText;
        applyHotel(data.hotel);
        document.getElementById("status").textContent = "Sample loaded";
      } catch (err) {
        document.getElementById("status").textContent = "Failed to load sample: " + (err?.message || err);
      }
    }

    function renderBoard(payload) {
      const warnEl = document.getElementById("warningsBox");
      warnEl.innerHTML = (payload.warnings || []).length
        ? '<div class="warn"><strong>Warnings:</strong><ul>' + payload.warnings.map(w => "<li>" + esc(w) + "</li>").join("") + "</ul></div>"
        : "";

      for (const p of ["act", "pending", "fyi"]) {
        const col = document.getElementById("col-" + p);
        const list = (payload.items || []).filter(i => i.priority === p);
        col.innerHTML = list.map(item => \`
          <div class="task \${esc(item.priority)}">
            <div style="font-weight:700;font-size:14px;">\${esc(item.title)}</div>
            <div style="font-size:13px;margin-top:6px;">\${esc(item.text)}</div>
            <div class="meta">
              <span class="pill">state: \${esc(item.state)}</span>
              \${item.contradiction ? '<span class="pill">conflict</span>' : ""}
              \${item.translationNote ? '<span class="pill">' + esc(item.translationNote) + '</span>' : ""}
              <span class="pill">refs: \${esc((item.refs || []).join(", "))}</span>
            </div>
          </div>
        \`).join("") || '<div style="font-size:12px;color:#64748b;">Tidak ada item</div>';
      }
      document.getElementById("status").textContent = "LLM called: " + (payload.llmCalled ? "yes (cached/live)" : "no");
    }

    document.getElementById("eventsInput").addEventListener("input", syncHotelFromEventsInput);
    document.getElementById("btnLoadSample").addEventListener("click", loadSample);
    document.getElementById("btnRun").addEventListener("click", async () => {
      let parsed;
      try {
        parsed = JSON.parse(document.getElementById("eventsInput").value);
      } catch {
        alert("events.json tidak valid");
        return;
      }
      // File events.json utuh (hotel, note, events) dipilah: events dikirim ke /handover,
      // sedangkan hotel diambil dari field hotel (yang otomatis tersinkron dari JSON).
      const events = Array.isArray(parsed) ? parsed : parsed?.events;
      if (!Array.isArray(events)) {
        alert("events harus berupa array event (atau objek events.json dengan field events)");
        return;
      }
      const hotel = {
        id: document.getElementById("hotelId").value.trim(),
        name: document.getElementById("hotelName").value.trim(),
        timezone: document.getElementById("timezone").value.trim()
      };
      if (!hotel.id || !hotel.name) {
        alert("Hotel id dan name wajib diisi");
        return;
      }
      const body = {
        hotel,
        morningDate: document.getElementById("morningDate").value,
        events,
        proseText: document.getElementById("proseInput").value
      };
      const res = await fetch("/handover", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(body)
      });
      const json = await res.json();
      if (!res.ok) {
        alert("Error " + res.status + ": " + JSON.stringify(json));
        return;
      }
      renderBoard(json);
    });

    loadSample();
  </script>
</body>
</html>`;
}