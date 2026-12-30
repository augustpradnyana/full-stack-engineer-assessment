export function renderHandoverPage(): string {
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Night-Shift Handover</title>
  <style>
    :root {
      --bg: #f1f5f9;
      --surface: #ffffff;
      --surface-soft: #f8fafc;
      --line: #e2e8f0;
      --ink: #0f172a;
      --muted: #64748b;
      --accent: #2563eb;
      --accent-dark: #1d4ed8;
      --act: #dc2626;
      --pending: #d97706;
      --fyi: #16a34a;
      --shadow: 0 10px 30px rgba(15, 23, 42, 0.06);
      --radius: 16px;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background:
        radial-gradient(circle at top left, rgba(37, 99, 235, 0.12), transparent 32rem),
        linear-gradient(180deg, #f8fafc 0%, var(--bg) 100%);
      color: var(--ink);
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
      padding: 28px 20px 48px;
    }
    button, input, textarea { font: inherit; }
    .page { max-width: 1280px; margin: 0 auto; display: grid; gap: 20px; }
    .hero {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 6px 4px;
    }
    .hero-mark {
      width: 48px;
      height: 48px;
      border-radius: 14px;
      display: grid;
      place-items: center;
      background: linear-gradient(135deg, #0f172a, #2563eb);
      color: #fff;
      font-weight: 800;
      letter-spacing: .04em;
      box-shadow: 0 10px 24px rgba(37, 99, 235, .28);
    }
    .hero h1 { margin: 0; font-size: clamp(24px, 3vw, 32px); letter-spacing: -.03em; }
    .hero p { margin: 5px 0 0; color: var(--muted); font-size: 14px; }
    .panel {
      background: rgba(255, 255, 255, .92);
      border: 1px solid rgba(226, 232, 240, .9);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
      padding: 22px;
      backdrop-filter: blur(8px);
    }
    .panel-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 18px;
    }
    .panel h2 { margin: 0; font-size: 17px; letter-spacing: -.01em; }
    .hint { margin: 5px 0 0; color: var(--muted); font-size: 13px; }
    .actions { display: flex; gap: 10px; flex-wrap: wrap; }
    .btn {
      border: 0;
      border-radius: 10px;
      padding: 10px 16px;
      font-weight: 700;
      font-size: 14px;
      cursor: pointer;
      transition: transform .15s ease, box-shadow .15s ease, background .15s ease, opacity .15s ease;
    }
    .btn:hover:not(:disabled) { transform: translateY(-1px); }
    .btn:disabled { opacity: .55; cursor: not-allowed; }
    .btn.primary {
      background: linear-gradient(135deg, var(--accent), var(--accent-dark));
      color: #fff;
      box-shadow: 0 8px 18px rgba(37, 99, 235, .24);
    }
    .btn.secondary {
      background: #e2e8f0;
      color: var(--ink);
    }
    .btn.secondary:hover:not(:disabled) { background: #cbd5e1; }
    .form-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
      margin-bottom: 16px;
    }
    .field { display: grid; gap: 6px; }
    .field span, .source-label {
      font-size: 12px;
      font-weight: 700;
      color: #475569;
      text-transform: uppercase;
      letter-spacing: .05em;
    }
    input[type="date"], input[type="text"], input:not([type]) {
      width: 100%;
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 10px 12px;
      background: var(--surface);
      color: var(--ink);
      outline: none;
      transition: border-color .15s ease, box-shadow .15s ease;
    }
    input:focus, textarea:focus {
      border-color: #93c5fd;
      box-shadow: 0 0 0 3px rgba(37, 99, 235, .12);
    }
    .source-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
    }
    .source-label { display: block; margin-bottom: 7px; }
    textarea {
      width: 100%;
      min-height: 220px;
      resize: vertical;
      border: 1px solid var(--line);
      border-radius: 12px;
      padding: 12px;
      background: #0f172a;
      color: #dbeafe;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
      line-height: 1.55;
      outline: none;
    }
    textarea::placeholder { color: #64748b; }
    .status-row {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 14px;
      color: var(--muted);
      font-size: 13px;
    }
    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: #94a3b8;
    }
    .status-row.loading .status-dot { background: var(--pending); animation: pulse 1s infinite; }
    .status-row.success .status-dot { background: var(--fyi); }
    .status-row.error .status-dot { background: var(--act); }
    @keyframes pulse { 50% { opacity: .35; } }
    .notice {
      margin-top: 12px;
      border-radius: 10px;
      padding: 11px 14px;
      font-size: 13px;
      line-height: 1.45;
      border: 1px solid transparent;
      white-space: pre-wrap;
    }
    .notice.hidden { display: none; }
    .notice.error { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
    .notice.info { background: #eff6ff; border-color: #bfdbfe; color: #1e40af; }
    .warn {
      background: #fffbeb;
      border: 1px solid #fcd34d;
      border-radius: 14px;
      padding: 14px 18px;
      box-shadow: 0 8px 20px rgba(217, 119, 6, .07);
      font-size: 13px;
      color: #78350f;
    }
    .warn strong { display: block; margin-bottom: 6px; }
    .warn ul { margin: 0; padding-left: 18px; display: grid; gap: 4px; }
    .board {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
      align-items: start;
    }
    .column {
      background: rgba(226, 232, 240, .55);
      border: 1px solid rgba(203, 213, 225, .65);
      border-radius: var(--radius);
      padding: 14px;
      min-width: 0;
    }
    .column-head {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 4px;
    }
    .column-head h2 {
      margin: 0;
      font-size: 14px;
      text-transform: uppercase;
      letter-spacing: .07em;
    }
    .column-head .dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
    }
    .column.act .dot, .column.act .count { background: var(--act); }
    .column.pending .dot, .column.pending .count { background: var(--pending); }
    .column.fyi .dot, .column.fyi .count { background: var(--fyi); }
    .count {
      margin-left: auto;
      color: #fff;
      min-width: 24px;
      height: 22px;
      padding: 0 7px;
      border-radius: 999px;
      display: inline-grid;
      place-items: center;
      font-size: 11px;
      font-weight: 800;
    }
    .column-sub { margin: 0 0 12px; color: var(--muted); font-size: 12px; }
    .cards { display: grid; gap: 10px; }
    .task {
      background: var(--surface);
      border: 1px solid var(--line);
      border-left: 4px solid var(--accent);
      border-radius: 12px;
      padding: 13px 14px;
      box-shadow: 0 4px 12px rgba(15, 23, 42, .04);
    }
    .task.act { border-left-color: var(--act); }
    .task.pending { border-left-color: var(--pending); }
    .task.fyi { border-left-color: var(--fyi); }
    .task-title { font-weight: 750; font-size: 14px; line-height: 1.35; }
    .task-text { font-size: 13px; line-height: 1.5; margin-top: 6px; color: #334155; overflow-wrap: anywhere; }
    .meta { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
    .pill {
      background: #f1f5f9;
      color: #475569;
      border: 1px solid #e2e8f0;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .pill.state-still_open { background: #fef2f2; color: #991b1b; border-color: #fecaca; }
    .pill.state-newly_resolved, .pill.state-resolved_earlier { background: #f0fdf4; color: #166534; border-color: #bbf7d0; }
    .pill.state-new_tonight { background: #eff6ff; color: #1e40af; border-color: #bfdbfe; }
    .pill.conflict { background: #fff7ed; color: #9a3412; border-color: #fed7aa; }
    .evidence { margin-top: 10px; border-top: 1px dashed var(--line); padding-top: 9px; }
    .evidence summary {
      cursor: pointer;
      color: var(--accent-dark);
      font-size: 12px;
      font-weight: 700;
      user-select: none;
    }
    .evidence-list { display: grid; gap: 8px; margin-top: 9px; }
    .evidence-row { background: var(--surface-soft); border: 1px solid var(--line); border-radius: 9px; padding: 9px 10px; }
    .evidence-head { display: flex; gap: 6px; align-items: center; margin-bottom: 5px; }
    .evidence-id { font-family: ui-monospace, monospace; font-size: 11px; font-weight: 700; color: #1e40af; }
    .evidence-kind { font-size: 10px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); }
    .evidence-text { font-size: 12px; line-height: 1.5; color: #334155; white-space: pre-wrap; overflow-wrap: anywhere; }
    .empty {
      border: 1px dashed #cbd5e1;
      border-radius: 12px;
      padding: 22px 12px;
      text-align: center;
      color: var(--muted);
      font-size: 13px;
      background: rgba(255, 255, 255, .5);
    }
    @media (max-width: 1000px) {
      .form-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .board { grid-template-columns: 1fr; }
    }
    @media (max-width: 700px) {
      body { padding: 18px 12px 36px; }
      .form-grid, .source-grid { grid-template-columns: 1fr; }
      .panel { padding: 16px; }
    }
  </style>
</head>
<body>
  <div class="page">
    <header class="hero">
      <div class="hero-mark">VH</div>
      <div>
        <h1>Night-Shift Handover</h1>
        <p>Action-first morning brief for the front desk team.</p>
      </div>
    </header>

    <section class="panel">
      <div class="panel-head">
        <div>
          <h2>Request setup</h2>
          <p class="hint">Load the sample feed or paste another hotel's events.json and prose log.</p>
        </div>
        <div class="actions">
          <button id="btnLoadSample" class="btn secondary" type="button">Load sample</button>
          <button id="btnRun" class="btn primary" type="button">Generate handover</button>
        </div>
      </div>

      <div class="form-grid">
        <label class="field">
          <span>Morning date</span>
          <input id="morningDate" type="date" value="2026-05-30" />
        </label>
        <label class="field">
          <span>Hotel ID</span>
          <input id="hotelId" type="text" value="lumen-sg" />
        </label>
        <label class="field">
          <span>Hotel name</span>
          <input id="hotelName" type="text" value="Lumen Boutique Hotel" />
        </label>
        <label class="field">
          <span>Timezone</span>
          <input id="timezone" type="text" value="+08:00" placeholder="+08:00" />
        </label>
      </div>

      <div class="source-grid">
        <div>
          <label class="source-label" for="eventsInput">events.json (hotel, note, events)</label>
          <textarea id="eventsInput" spellcheck="false" placeholder="Paste events.json here..."></textarea>
        </div>
        <div>
          <label class="source-label" for="proseInput">proseText (night-logs.md)</label>
          <textarea id="proseInput" spellcheck="false" placeholder="Paste free-text night log here..."></textarea>
        </div>
      </div>

      <div id="statusRow" class="status-row">
        <span class="status-dot"></span>
        <span id="status">Ready</span>
      </div>
      <div id="noticeBox" class="notice hidden" role="alert"></div>
    </section>

    <div id="warningsBox"></div>

    <section class="board" aria-label="Handover priorities">
      <div class="column act">
        <div class="column-head">
          <span class="dot"></span>
          <h2>Act</h2>
          <span id="count-act" class="count">0</span>
        </div>
        <p class="column-sub">Handle these first.</p>
        <div id="col-act" class="cards"></div>
      </div>
      <div class="column pending">
        <div class="column-head">
          <span class="dot"></span>
          <h2>Pending</h2>
          <span id="count-pending" class="count">0</span>
        </div>
        <p class="column-sub">Track and follow up.</p>
        <div id="col-pending" class="cards"></div>
      </div>
      <div class="column fyi">
        <div class="column-head">
          <span class="dot"></span>
          <h2>FYI</h2>
          <span id="count-fyi" class="count">0</span>
        </div>
        <p class="column-sub">Context for the morning team.</p>
        <div id="col-fyi" class="cards"></div>
      </div>
    </section>
  </div>

  <script>
    const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));

    function setStatus(text, state) {
      document.getElementById("status").textContent = text;
      const row = document.getElementById("statusRow");
      row.className = "status-row" + (state ? " " + state : "");
    }

    function setNotice(message, type) {
      const box = document.getElementById("noticeBox");
      if (!message) {
        box.className = "notice hidden";
        box.textContent = "";
        return;
      }
      box.className = "notice " + (type || "info");
      box.textContent = message;
    }

    function setBusy(busy) {
      document.getElementById("btnLoadSample").disabled = busy;
      document.getElementById("btnRun").disabled = busy;
    }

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
        // Keep existing hotel fields while the pasted JSON is still incomplete.
      }
    }

    async function loadSample() {
      setBusy(true);
      setNotice("");
      setStatus("Loading sample...", "loading");
      try {
        const res = await fetch("/api/sample");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "SAMPLE_LOAD_FAILED");
        if (!Array.isArray(data.events)) throw new Error("Sample events must be an array");
        const eventFile = { hotel: data.hotel, note: data.note, events: data.events };
        document.getElementById("eventsInput").value = JSON.stringify(eventFile, null, 2);
        document.getElementById("proseInput").value = data.proseText;
        applyHotel(data.hotel);
        setStatus("Sample loaded", "success");
      } catch (err) {
        const message = "Failed to load sample: " + (err && err.message ? err.message : err);
        setNotice(message, "error");
        setStatus("Sample load failed", "error");
      } finally {
        setBusy(false);
      }
    }

    function renderEvidence(item, sources) {
      const refs = item.refs || [];
      if (!refs.length) return "";
      const rows = refs.map(function (ref) {
        const src = sources && sources[ref];
        const text = src && src.text ? src.text : "(source not found)";
        const kind = src && src.kind ? src.kind : "source";
        return '<div class="evidence-row">' +
          '<div class="evidence-head">' +
            '<span class="evidence-id">' + esc(ref) + '</span>' +
            '<span class="evidence-kind">' + esc(kind) + '</span>' +
          '</div>' +
          '<div class="evidence-text">' + esc(text) + '</div>' +
        '</div>';
      }).join("");
      return '<details class="evidence"><summary>View evidence (' + refs.length + ')</summary>' +
        '<div class="evidence-list">' + rows + '</div></details>';
    }

    function renderBoard(payload) {
      const warnings = payload.warnings || [];
      document.getElementById("warningsBox").innerHTML = warnings.length
        ? '<div class="warn"><strong>Warnings</strong><ul>' +
            warnings.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") +
          "</ul></div>"
        : "";

      ["act", "pending", "fyi"].forEach(function (priority) {
        const list = (payload.items || []).filter(function (item) { return item.priority === priority; });
        document.getElementById("count-" + priority).textContent = String(list.length);
        const cards = list.map(function (item) {
          return '<article class="task ' + esc(item.priority) + '">' +
            '<div class="task-title">' + esc(item.title) + '</div>' +
            '<div class="task-text">' + esc(item.text) + '</div>' +
            '<div class="meta">' +
              '<span class="pill state-' + esc(item.state) + '">' + esc(String(item.state || "").replace(/_/g, " ")) + '</span>' +
              (item.contradiction ? '<span class="pill conflict">conflict</span>' : "") +
              (item.translationNote ? '<span class="pill">' + esc(item.translationNote) + '</span>' : "") +
              '<span class="pill">refs: ' + esc((item.refs || []).join(", ")) + '</span>' +
            '</div>' +
            renderEvidence(item, payload.sources) +
          '</article>';
        }).join("");
        document.getElementById("col-" + priority).innerHTML = cards || '<div class="empty">No items</div>';
      });
      setStatus("Handover ready - LLM " + (payload.llmCalled ? "used" : "not used"), "success");
    }

    document.getElementById("eventsInput").addEventListener("input", syncHotelFromEventsInput);
    document.getElementById("btnLoadSample").addEventListener("click", loadSample);
    document.getElementById("btnRun").addEventListener("click", async () => {
      let parsed;
      try {
        parsed = JSON.parse(document.getElementById("eventsInput").value);
      } catch {
        setNotice("Invalid JSON in events.json. Please check the syntax and try again.", "error");
        setStatus("Invalid input", "error");
        return;
      }

      // Split a full events.json file (hotel, note, events): send only the events array
      // to /handover; hotel metadata comes from the synchronized hotel fields above.
      const events = Array.isArray(parsed) ? parsed : parsed && parsed.events;
      if (!Array.isArray(events)) {
        setNotice("The events input must be an event array, or a full events.json object with an events field.", "error");
        setStatus("Invalid input", "error");
        return;
      }

      const hotel = {
        id: document.getElementById("hotelId").value.trim(),
        name: document.getElementById("hotelName").value.trim(),
        timezone: document.getElementById("timezone").value.trim()
      };
      if (!hotel.id || !hotel.name) {
        setNotice("Hotel ID and Hotel Name are required.", "error");
        setStatus("Invalid input", "error");
        return;
      }

      const body = {
        hotel: hotel,
        morningDate: document.getElementById("morningDate").value,
        events: events,
        proseText: document.getElementById("proseInput").value
      };

      setBusy(true);
      setNotice("");
      setStatus("Generating handover...", "loading");
      try {
        const res = await fetch("/handover", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify(body)
        });
        const json = await res.json().catch(function () { return {}; });
        if (!res.ok) {
          const detail = json.message || (json.details ? JSON.stringify(json.details) : JSON.stringify(json));
          throw new Error("HTTP " + res.status + ": " + detail);
        }
        renderBoard(json);
      } catch (err) {
        const message = "Failed to generate handover: " + (err && err.message ? err.message : err);
        setNotice(message, "error");
        setStatus("Generation failed", "error");
      } finally {
        setBusy(false);
      }
    });

    loadSample();
  </script>
</body>
</html>`;
}
