/* SANCTUM://STUDIO — canvas editor + live run viewer + chronicle dashboard.
   Vanilla JS on purpose: local-first, no build step, no external requests. */
"use strict";

/* ------------------------------------------------------------ state */

const NODE_W = 150, NODE_H = 56;
const GLYPHS = { oracle: "◆", spell: "✦", transform: "≡" };

let spec = null;            // the ritual spec being edited
let selected = null;        // node id | "__META__" | null
let grimoire = [];          // spell schemas from /api/spells
let drag = null;            // {kind:"node"|"edge", ...}
let eventSource = null;     // active run stream
let noiseGlyphs = null;     // static decorative canvas glyphs
let sigilTimer = null;      // ascii sigil animation
let sigilT = 0;

const $ = (id) => document.getElementById(id);
const svg = $("canvas");

function esc(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function freshSpec() {
  return {
    name: "untitled-ritual",
    recursion_limit: 25,
    conduits: {},
    wards: {},
    sigils: [],
    entry: [],
    edges: [],
    routers: [],
    meta: { start: { x: 60, y: 240 }, end: { x: 760, y: 240 } },
  };
}

function persist() {
  localStorage.setItem("sanctum-studio-spec", JSON.stringify(spec));
}

function mutate(fn) {
  fn();
  persist();
  render();
}

function nodeById(id) {
  return spec.sigils.find((s) => s.id === id) || null;
}

function routerOf(id) {
  return spec.routers.find((r) => r.source === id) || null;
}

function uniqueId(base) {
  let name = base, n = 2;
  while (nodeById(name)) name = `${base}_${n++}`;
  return name;
}

function fmtAgo(ts) {
  const s = Math.max(0, (Date.now() / 1000) - ts);
  if (s < 60) return `${Math.round(s)}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

function fmtDur(s) {
  if (s == null) return "—";
  return s < 10 ? `${s.toFixed(2)}s` : `${Math.round(s)}s`;
}

/* ------------------------------------------------------------ views */

function showView(which) {
  const dashboard = which === "dashboard";
  $("view-dashboard").classList.toggle("hidden", !dashboard);
  $("view-editor").classList.toggle("hidden", dashboard);
  $("editor-controls").classList.toggle("hidden", dashboard);
  $("tab-dashboard").classList.toggle("active", dashboard);
  $("tab-editor").classList.toggle("active", !dashboard);
  $("sl-left").textContent = dashboard
    ? "SANCTUM STUDIO v0.2 — the chamber is open"
    : `RITE EDITOR — ${spec.name}`;
  if (dashboard) {
    loadDashboard();
    startSigil();
  } else {
    stopSigil();
    render();
  }
}

$("tab-dashboard").addEventListener("click", () => showView("dashboard"));
$("tab-editor").addEventListener("click", () => showView("editor"));
$("btn-open-editor").addEventListener("click", () => showView("editor"));
$("btn-refresh").addEventListener("click", () => loadDashboard());

/* ----------------------------------------------------- ascii sigil */

function sigilFrame(t) {
  const W = 37, H = 19, cx = (W - 1) / 2, cy = (H - 1) / 2, rx = 16, ry = 8.4;
  const grid = Array.from({ length: H }, () => Array(W).fill(" "));
  const put = (x, y, ch) => {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && x < W && y >= 0 && y < H) grid[y][x] = ch;
  };
  // three rotating spokes, drawn first so the rings write over them
  for (let s = 0; s < 3; s++) {
    const a = t * 0.9 + (s * 2 * Math.PI) / 3;
    for (let r = 3; r <= 12; r++)
      put(cx + Math.cos(a) * (r / 13) * rx, cy + Math.sin(a) * (r / 13) * ry, "·");
  }
  // inner ring, counter-rotating
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 2 * Math.PI - t * 0.55;
    put(cx + Math.cos(a) * rx * 0.55, cy + Math.sin(a) * ry * 0.55, i % 2 ? "∘" : "+");
  }
  // outer ring: the litany, crawling around the circle
  const litany = "SANCTVM·RITVS·AETHER·OMEN·SIGILLVM·";
  for (let i = 0; i < litany.length; i++) {
    const a = (i / litany.length) * 2 * Math.PI + t * 0.3;
    put(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, litany[i]);
  }
  put(cx, cy, "✦");
  // dirt: a stray glitch block now and then
  if (Math.random() < 0.3)
    put(Math.random() * W, Math.random() * H, "▓▒░"[Math.floor(Math.random() * 3)]);
  return grid.map((row) => row.join("")).join("\n");
}

function startSigil() {
  if (sigilTimer) return;
  const el = $("ascii-sigil");
  el.textContent = sigilFrame(sigilT);
  sigilTimer = setInterval(() => {
    sigilT += 0.13;
    el.textContent = sigilFrame(sigilT);
  }, 130);
}

function stopSigil() {
  clearInterval(sigilTimer);
  sigilTimer = null;
}

/* -------------------------------------------------------- dashboard */

async function loadDashboard() {
  let stats, rituals, runs;
  try {
    [stats, rituals, runs] = await Promise.all([
      fetch("/api/stats").then((r) => r.json()),
      fetch("/api/rituals").then((r) => r.json()),
      fetch("/api/runs").then((r) => r.json()),
    ]);
  } catch {
    $("grimoire-line").textContent = "$ backend offline — start `python -m studio.app`";
    return;
  }
  $("stat-rituals").textContent = stats.rituals;
  $("stat-runs").textContent = stats.total;
  $("stat-manifested").textContent = stats.manifested;
  $("stat-failed").textContent = stats.failed;
  $("stat-supersteps").textContent = stats.supersteps;
  $("stat-spells").textContent = stats.spells;
  $("grimoire-line").textContent = stats.grimoire
    ? `$ grimoire bound :: ${stats.grimoire} :: ${stats.spells} spells`
    : "$ no grimoire found — set SANCTUM_STUDIO_GRIMOIRE";
  renderLibrary(rituals);
  renderRuns(runs);
}

function renderLibrary(rituals) {
  const box = $("library");
  if (!rituals.length) {
    box.innerHTML = '<div class="empty">// nothing inscribed yet — draw a rite and press INSCRIBE</div>';
    return;
  }
  box.innerHTML = rituals.map((r) => `
    <div class="rit-card">
      <div class="name">◈ ${esc(r.name)}</div>
      <div class="meta">${r.sigils} sigil${r.sigils === 1 ? "" : "s"} · inscribed ${fmtAgo(r.saved)}</div>
      <div class="actions">
        <button data-open="${esc(r.file)}">open</button>
        <button data-burn="${esc(r.file)}">burn</button>
      </div>
    </div>`).join("");
  box.querySelectorAll("[data-open]").forEach((btn) => btn.onclick = () => {
    const found = rituals.find((r) => r.file === btn.dataset.open);
    if (found) { loadSpec(found.spec, found.spec.demo); showView("editor"); }
  });
  box.querySelectorAll("[data-burn]").forEach((btn) => btn.onclick = async () => {
    await fetch(`/api/rituals/${encodeURIComponent(btn.dataset.burn)}`, { method: "DELETE" });
    loadDashboard();
  });
}

function renderRuns(runs) {
  const box = $("run-history");
  if (!runs.length) {
    box.innerHTML = '<div class="empty">// no invocations recorded</div>';
    return;
  }
  const glyph = (s) => s === "manifested" ? ["✔", "ok"] : s === "failed" ? ["✖", "bad"] : ["▶", "live"];
  box.innerHTML = runs.map((r) => {
    const [g, cls] = glyph(r.status);
    const dur = r.finished ? fmtDur(r.finished - r.started) : "…";
    return `
    <div class="run-row">
      <span class="st ${cls}">${g}</span>
      <span class="rname">${esc(r.name)}</span>
      <span class="rid">${r.run_id}</span>
      <span class="rmeta">${r.supersteps} steps · ${dur} · ${fmtAgo(r.started)}</span>
      <span class="actions">
        <button data-inspect="${r.run_id}">inspect</button>
        ${r.has_trace ? `<button data-trace="${r.run_id}">trace</button>` : ""}
        <button data-rm="${r.run_id}">✕</button>
      </span>
    </div>`;
  }).join("");
  box.querySelectorAll("[data-inspect]").forEach((btn) =>
    btn.onclick = () => openInspector(btn.dataset.inspect));
  box.querySelectorAll("[data-trace]").forEach((btn) =>
    btn.onclick = () => window.open(`/api/trace/${btn.dataset.trace}`, "_blank"));
  box.querySelectorAll("[data-rm]").forEach((btn) => btn.onclick = async () => {
    await fetch(`/api/runs/${btn.dataset.rm}`, { method: "DELETE" });
    loadDashboard();
  });
}

/* -------------------------------------------------------- inspector */

function omenLine(omen) {
  switch (omen.type) {
    case "RiteBegan": return [`rite began — invocation ${omen.invocation_id}`, "info"];
    case "SuperstepBegan":
      return [`── superstep ${omen.superstep}: {${(omen.frontier || []).join(", ")}}`, "SuperstepBegan"];
    case "SigilBegan": return [`   ${omen.sigil} began`, "SigilBegan"];
    case "SigilCompleted": return [`   ${omen.sigil} → ${short(omen.delta)}`, "SigilCompleted"];
    case "SigilRetried":
      return [`   retry #${omen.attempt} of ${omen.sigil} (${short(omen.cause, 90)})`, "SigilRetried"];
    case "DeltaRejected":
      return [`   delta of ${omen.sigil} VETOED by ${omen.ward}: ${omen.reason}`, "DeltaRejected"];
    case "TokenEmitted": return [omen.token, "TokenEmitted"];
    case "SealWritten": return [`   seal ${String(omen.seal_id).slice(0, 8)} written`, "info"];
    case "RiteManifested": return ["✦ rite manifested", "RiteManifested"];
    case "RunFailed": return [`✖ ${omen.error}: ${omen.message}`, "RunFailed"];
    case "SuperstepCompleted": return null;
    default: return [omen.type, "info"];
  }
}

async function openInspector(runId) {
  const record = await (await fetch(`/api/runs/${runId}`)).json();
  if (record.error) return;
  $("inspector-title").textContent =
    `RUN ${record.run_id} — ${record.name} [${record.status.toUpperCase()}]`;
  const omens = record.omens || [];
  const lines = [];
  for (const omen of omens.slice(0, 1200)) {
    const line = omenLine(omen);
    if (line) lines.push(`<div class="t-${line[1]}">${esc(line[0])}</div>`);
  }
  if (omens.length > 1200) lines.push(`<div class="t-info">… ${omens.length - 1200} more omens</div>`);
  $("inspector-omens").innerHTML = lines.join("") || '<div class="t-info">// no omens recorded</div>';
  $("inspector-aether").textContent = record.error
    ? `${record.error}\n\n${JSON.stringify(record.result, null, 2) || ""}`.trim()
    : JSON.stringify(record.result, null, 2) || "—";
  const traceBtn = $("inspector-trace");
  traceBtn.classList.toggle("hidden", !record.trace_path);
  traceBtn.onclick = () => window.open(`/api/trace/${record.run_id}`, "_blank");
  $("inspector").classList.remove("hidden");
}

$("inspector-close").addEventListener("click", () => $("inspector").classList.add("hidden"));
$("inspector").addEventListener("click", (e) => {
  if (e.target === $("inspector")) $("inspector").classList.add("hidden");
});

/* ------------------------------------------------------------ canvas */

function portXY(id, side) {
  if (id === "__START__") return { x: spec.meta.start.x + 34, y: spec.meta.start.y };
  if (id === "END") return { x: spec.meta.end.x - 30, y: spec.meta.end.y };
  const node = nodeById(id);
  if (!node) return { x: 0, y: 0 };
  return side === "out"
    ? { x: node.x + NODE_W, y: node.y + NODE_H / 2 }
    : { x: node.x, y: node.y + NODE_H / 2 };
}

function edgePath(a, b) {
  const dx = Math.max(46, Math.abs(b.x - a.x) / 2);
  return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
}

function edgeSVG(source, target, cls, key, label) {
  const a = portXY(source, "out");
  const b = portXY(target, "in");
  const path = edgePath(a, b);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 7 };
  const text = label
    ? `<text class="edge-label" x="${mid.x}" y="${mid.y}" text-anchor="middle">${esc(label)}</text>`
    : "";
  return `<path class="edge ${cls}" data-ekey="${esc(key)}" d="${path}"/>
          <path class="edge-hit" data-ekey="${esc(key)}" d="${path}"/>${text}`;
}

function cornerTicks() {
  const t = 7;
  return `<path class="corners" d="M 0 ${t} L 0 0 L ${t} 0
    M ${NODE_W - t} 0 L ${NODE_W} 0 L ${NODE_W} ${t}
    M ${NODE_W} ${NODE_H - t} L ${NODE_W} ${NODE_H} L ${NODE_W - t} ${NODE_H}
    M ${t} ${NODE_H} L 0 ${NODE_H} L 0 ${NODE_H - t}"/>`;
}

function canvasNoise() {
  if (!noiseGlyphs) {
    const chars = "▓▒░·†✦◆∴";
    noiseGlyphs = Array.from({ length: 26 }, () => ({
      x: Math.round(Math.random() * 1500 + 20),
      y: Math.round(Math.random() * 820 + 20),
      c: chars[Math.floor(Math.random() * chars.length)],
    }));
  }
  return noiseGlyphs.map((g) =>
    `<text class="canvas-noise" x="${g.x}" y="${g.y}">${g.c}</text>`).join("");
}

function policyBadge(node) {
  const bits = [];
  if (node.join === "all") bits.push("⋈ALL");
  const policy = node.policy || {};
  if (policy.timeout) bits.push(`⏱${policy.timeout}`);
  if (policy.retries) bits.push(`⟳${policy.retries}`);
  if (policy.on_error) bits.push("↯");
  return bits.join(" ");
}

function render() {
  $("ritual-name").value = spec.name;
  let out = `<defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7"
            markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#463830"/>
    </marker></defs>`;
  out += canvasNoise();

  for (const entry of spec.entry)
    out += edgeSVG("__START__", entry, "", `entry|${entry}`, "");
  for (let i = 0; i < spec.edges.length; i++) {
    const e = spec.edges[i];
    out += edgeSVG(e.source, e.target, "", `edge|${i}`, "");
  }
  for (const router of spec.routers) {
    const seen = new Set();
    router.rules.forEach((rule, i) => {
      const label = `${rule.key || ""} ${rule.op}${"value" in rule && rule.value !== "" ? " " + rule.value : ""}`;
      if (!seen.has(rule.target)) {
        out += edgeSVG(router.source, rule.target, "router", `router|${router.source}|${i}`, label);
        seen.add(rule.target);
      }
    });
    if (!seen.has(router.default))
      out += edgeSVG(router.source, router.default, "router", `router|${router.source}|default`, "default");
  }

  const s = spec.meta.start, e = spec.meta.end;
  out += `<g class="endpoint" data-node="__START__" id="ep-START" transform="translate(${s.x},${s.y})">
      <circle r="26"/><text text-anchor="middle" dy="4">START</text>
      <circle class="port" data-port="out" data-node="__START__" cx="34" cy="0" r="6"/></g>`;
  out += `<g class="endpoint" data-node="END" id="ep-END" transform="translate(${e.x},${e.y})">
      <circle r="24"/><text text-anchor="middle" dy="4">END</text></g>`;

  for (const node of spec.sigils) {
    const cls = `node k-${node.type}${node.id === selected ? " selected" : ""}`;
    const badge = policyBadge(node);
    out += `<g class="${cls}" data-node="${esc(node.id)}" id="node-${esc(node.id)}"
              transform="translate(${node.x},${node.y})">
      <rect class="body" width="${NODE_W}" height="${NODE_H}"/>
      ${cornerTicks()}
      <text class="glyph" x="12" y="24">${GLYPHS[node.type] || "?"}</text>
      <text x="30" y="24">${esc(node.id.length > 15 ? node.id.slice(0, 14) + "…" : node.id)}</text>
      <text class="ntype" x="30" y="42">${node.type.toUpperCase()}</text>
      ${badge ? `<text class="join-tag" x="${NODE_W - 8}" y="42" text-anchor="end">${esc(badge)}</text>` : ""}
      <circle class="port" data-port="out" data-node="${esc(node.id)}"
              cx="${NODE_W}" cy="${NODE_H / 2}" r="6"/>
      <circle class="port" data-port="in" data-node="${esc(node.id)}"
              cx="0" cy="${NODE_H / 2}" r="6"/></g>`;
  }
  svg.innerHTML = out;
  renderProps();
}

/* --------------------------------------------------- pointer handling */

function svgPoint(event) {
  const box = svg.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
}

svg.addEventListener("mousedown", (event) => {
  const port = event.target.closest("[data-port]");
  const nodeEl = event.target.closest("[data-node]");
  if (port && port.dataset.port === "out") {
    drag = { kind: "edge", from: port.dataset.node };
    event.preventDefault();
    return;
  }
  if (nodeEl) {
    const id = nodeEl.dataset.node;
    const point = svgPoint(event);
    let pos;
    if (id === "__START__") pos = spec.meta.start;
    else if (id === "END") pos = spec.meta.end;
    else pos = nodeById(id);
    drag = { kind: "node", id, dx: point.x - pos.x, dy: point.y - pos.y, moved: false };
    if (id !== "__START__" && id !== "END") { selected = id; render(); }
    event.preventDefault();
    return;
  }
  selected = "__META__";
  render();
});

svg.addEventListener("mousemove", (event) => {
  if (!drag) return;
  const point = svgPoint(event);
  if (drag.kind === "node") {
    drag.moved = true;
    const x = Math.round(point.x - drag.dx), y = Math.round(point.y - drag.dy);
    if (drag.id === "__START__") { spec.meta.start = { x, y }; }
    else if (drag.id === "END") { spec.meta.end = { x, y }; }
    else { const n = nodeById(drag.id); n.x = x; n.y = y; }
    render();
  } else if (drag.kind === "edge") {
    render();
    const from = portXY(drag.from, "out");
    const ghost = document.createElementNS("http://www.w3.org/2000/svg", "path");
    ghost.setAttribute("class", "draft-edge");
    ghost.setAttribute("d", edgePath(from, point));
    svg.appendChild(ghost);
  }
});

svg.addEventListener("mouseup", (event) => {
  if (!drag) return;
  const current = drag;
  drag = null;
  if (current.kind === "node") { persist(); render(); return; }

  const targetEl = document.elementFromPoint(event.clientX, event.clientY);
  const nodeEl = targetEl && targetEl.closest("[data-node]");
  render();
  if (!nodeEl) return;
  const target = nodeEl.dataset.node === "__START__" ? null : nodeEl.dataset.node;
  const source = current.from;
  if (!target || target === source) return;

  if (source === "__START__") {
    if (target === "END") return status("START cannot bind directly to END.", "err");
    if (!spec.entry.includes(target)) mutate(() => spec.entry.push(target));
    return;
  }
  if (routerOf(source))
    return status(`'${source}' routes conditionally — edit its rules in the panel instead.`, "err");
  if (spec.edges.some((e) => e.source === source && e.target === target)) return;
  mutate(() => spec.edges.push({ source, target }));
});

svg.addEventListener("dblclick", (event) => {
  const hit = event.target.closest("[data-ekey]");
  if (!hit) return;
  const [kind, a] = hit.dataset.ekey.split("|");
  if (kind === "entry") mutate(() => { spec.entry = spec.entry.filter((x) => x !== a); });
  else if (kind === "edge") mutate(() => spec.edges.splice(Number(a), 1));
  else if (kind === "router") { selected = a; render(); status("Router edges are edited in the panel →", ""); }
});

svg.addEventListener("keydown", (event) => {
  if (event.key === "Delete" && selected && selected !== "__META__") deleteNode(selected);
});

/* -------------------------------------------------------- properties */

function propInput(label, id, value, kind = "input") {
  const field = kind === "textarea"
    ? `<textarea id="${id}" spellcheck="false">${esc(value ?? "")}</textarea>`
    : `<input type="text" id="${id}" value="${esc(value ?? "")}" spellcheck="false">`;
  return `<label>${label}</label>${field}`;
}

function targetOptions(chosen, excludeId) {
  let out = "";
  for (const node of spec.sigils)
    if (node.id !== excludeId)
      out += `<option ${node.id === chosen ? "selected" : ""}>${esc(node.id)}</option>`;
  out += `<option ${chosen === "END" ? "selected" : ""}>END</option>`;
  return out;
}

function renderProps() {
  const panel = $("props");
  if (selected && selected !== "__META__" && nodeById(selected)) {
    renderNodeProps(panel, nodeById(selected));
  } else {
    renderMetaProps(panel);
  }
}

function renderMetaProps(panel) {
  const rows = Object.entries(spec.conduits).map(([key, reducer], i) => `
    <div class="row">
      <input type="text" value="${esc(key)}" data-ckey="${i}" spellcheck="false">
      <select data-cred="${i}">
        ${["overwrite", "append", "add", "merge_dict"].map((r) =>
          `<option ${r === reducer ? "selected" : ""}>${r}</option>`).join("")}
      </select>
      <button data-cdel="${i}">×</button>
    </div>`).join("");
  const patterns = (spec.wards && spec.wards.redact) || [];
  const wardRows = patterns.map((pattern, i) => `
    <div class="row">
      <input type="text" value="${esc(pattern)}" data-wpat="${i}" spellcheck="false" placeholder="regex">
      <button data-wdel="${i}">×</button>
    </div>`).join("");
  panel.innerHTML = `
    <h2>RITUAL</h2><span class="type-tag">canvas settings</span>
    ${propInput("Recursion limit", "p-limit", spec.recursion_limit)}
    <label>Conduits <span style="text-transform:none">(state channels & reducers)</span></label>
    ${rows || '<div class="note">No conduits declared: every key defaults to overwrite. Declare one to append, add or merge instead.</div>'}
    <button class="add-row" id="p-conduit-add">+ conduit</button>
    <div class="note">Sigils write partial deltas; each conduit's reducer decides how
      a delta merges into the Aether. <b>append</b> accumulates lists,
      <b>add</b> sums (loop counters!), <b>merge_dict</b> merges dicts.</div>
    <div class="subhead">░ WARDS — REDACTION</div>
    ${wardRows || '<div class="note">No redaction patterns. Every delta that matches a pattern is masked to [REDACTED] before it touches the Aether, the Seals or the logs.</div>'}
    <button class="add-row" id="p-ward-add">+ pattern</button>`;
  $("p-limit").onchange = (e) => mutate(() => {
    spec.recursion_limit = Math.max(1, parseInt(e.target.value, 10) || 25);
  });
  $("p-conduit-add").onclick = () => mutate(() => {
    let key = "channel", n = 2;
    while (key in spec.conduits) key = `channel_${n++}`;
    spec.conduits[key] = "overwrite";
  });
  $("p-ward-add").onclick = () => mutate(() => {
    spec.wards = spec.wards || {};
    spec.wards.redact = [...(spec.wards.redact || []), ""];
  });
  panel.querySelectorAll("[data-wpat]").forEach((el) => el.onchange = () => mutate(() => {
    spec.wards.redact[Number(el.dataset.wpat)] = el.value;
  }));
  panel.querySelectorAll("[data-wdel]").forEach((el) => el.onclick = () => mutate(() => {
    spec.wards.redact.splice(Number(el.dataset.wdel), 1);
    if (!spec.wards.redact.length) delete spec.wards.redact;
  }));
  panel.querySelectorAll("[data-ckey]").forEach((el) => el.onchange = () => {
    const entries = Object.entries(spec.conduits);
    entries[Number(el.dataset.ckey)][0] = el.value.trim() || "channel";
    mutate(() => { spec.conduits = Object.fromEntries(entries); });
  });
  panel.querySelectorAll("[data-cred]").forEach((el) => el.onchange = () => {
    const entries = Object.entries(spec.conduits);
    entries[Number(el.dataset.cred)][1] = el.value;
    mutate(() => { spec.conduits = Object.fromEntries(entries); });
  });
  panel.querySelectorAll("[data-cdel]").forEach((el) => el.onclick = () => {
    const entries = Object.entries(spec.conduits);
    entries.splice(Number(el.dataset.cdel), 1);
    mutate(() => { spec.conduits = Object.fromEntries(entries); });
  });
}

function renderNodeProps(panel, node) {
  const config = node.config;
  let body = `<h2>${esc(node.id)}</h2><span class="type-tag">${node.type} sigil</span>
    ${propInput("Name", "p-id", node.id)}`;

  if (node.type === "oracle") {
    body += propInput("System role (optional)", "p-role", config.role, "textarea");
    body += propInput("Prompt — use {aether_keys}", "p-prompt", config.prompt, "textarea");
    body += propInput("Write response to key", "p-out", config.output_key);
  } else if (node.type === "transform") {
    const mode = "template" in config ? "template" : "value";
    body += `<label>Mode</label><select id="p-mode">
      <option value="template" ${mode === "template" ? "selected" : ""}>template (render text)</option>
      <option value="value" ${mode === "value" ? "selected" : ""}>literal value (JSON)</option></select>`;
    body += mode === "template"
      ? propInput("Template — use {aether_keys}", "p-template", config.template, "textarea")
      : propInput("Value (JSON)", "p-value", JSON.stringify(config.value ?? 1));
    body += propInput("Write to key", "p-out", config.output_key);
  } else if (node.type === "spell") {
    body += `<label>Spell</label><select id="p-spell">
      ${grimoire.map((s) => `<option ${s.name === config.spell ? "selected" : ""}>${esc(s.name)}</option>`).join("")}
      ${grimoire.some((s) => s.name === config.spell) || !config.spell ? "" : `<option selected>${esc(config.spell)}</option>`}
    </select>`;
    const args = Object.entries(config.arguments || {});
    body += `<label>Arguments — values are templates</label>`;
    body += args.map(([key, value], i) => `
      <div class="row">
        <input type="text" value="${esc(key)}" data-akey="${i}" spellcheck="false" title="argument">
        <input type="text" value="${esc(value)}" data-aval="${i}" spellcheck="false" title="template">
        <button data-adel="${i}">×</button>
      </div>`).join("");
    body += `<button class="add-row" id="p-arg-add">+ argument</button>`;
    body += propInput("Write result to key", "p-out", config.output_key);
  }

  const router = routerOf(node.id);
  body += `<label>Routing</label>
    <div class="row"><select id="p-routing">
      <option value="static" ${router ? "" : "selected"}>static edges (drag on canvas)</option>
      <option value="router" ${router ? "selected" : ""}>conditional router</option>
    </select></div>`;
  if (router) {
    body += router.rules.map((rule, i) => `
      <div class="row">
        <input type="text" value="${esc(rule.key || "")}" data-rkey="${i}" placeholder="key" spellcheck="false">
        <select data-rop="${i}">
          ${["equals", "not_equals", "contains", "gt", "lt", "exists", "not_exists"].map((op) =>
            `<option ${op === rule.op ? "selected" : ""}>${op}</option>`).join("")}
        </select>
      </div>
      <div class="row">
        <input type="text" value="${esc(rule.value ?? "")}" data-rval="${i}" placeholder="value" spellcheck="false">
        <select data-rtarget="${i}">${targetOptions(rule.target, node.id)}</select>
        <button data-rdel="${i}">×</button>
      </div>`).join("");
    body += `<button class="add-row" id="p-rule-add">+ rule</button>
      <label>Default target</label>
      <select id="p-rdefault">${targetOptions(router.default, node.id)}</select>
      <div class="note">Rules check the Aether after each superstep, first match
        wins. Targeting this sigil from itself (via another sigil) closes a loop.</div>`;
  }

  const policy = node.policy || {};
  body += `<div class="subhead">░ JOIN & RESILIENCE</div>
    <label>Fan-in join</label>
    <select id="p-join">
      <option value="any" ${node.join !== "all" ? "selected" : ""}>any — run on first activation</option>
      <option value="all" ${node.join === "all" ? "selected" : ""}>all — wait for every static predecessor</option>
    </select>
    <div class="note">join=all turns this sigil into a barrier: it runs once,
      after ALL incoming static edges have fired (uneven branches welcome).</div>
    <div class="row">
      <input type="text" id="p-timeout" value="${esc(policy.timeout ?? "")}" placeholder="timeout s" title="Timeout per attempt, seconds">
      <input type="text" id="p-retries" value="${esc(policy.retries ?? "")}" placeholder="retries" title="Retries with exponential backoff">
    </div>
    <label>On definitive failure, run</label>
    <select id="p-onerror">
      <option value="">— fail the invocation —</option>
      ${spec.sigils.filter((s) => s.id !== node.id).map((s) =>
        `<option ${policy.on_error === s.id ? "selected" : ""}>${esc(s.id)}</option>`).join("")}
    </select>`;

  body += `<button class="danger" id="p-delete">Remove sigil</button>`;
  panel.innerHTML = body;

  $("p-id").onchange = (e) => renameNode(node.id, e.target.value.trim());
  $("p-delete").onclick = () => deleteNode(node.id);
  const bind = (id, fn) => { const el = $(id); if (el) el.onchange = (e) => mutate(() => fn(e.target.value)); };
  bind("p-role", (v) => (config.role = v));
  bind("p-prompt", (v) => (config.prompt = v));
  bind("p-template", (v) => (config.template = v));
  bind("p-out", (v) => (config.output_key = v.trim()));
  bind("p-spell", (v) => (config.spell = v));
  bind("p-value", (v) => {
    try { config.value = JSON.parse(v); } catch { config.value = v; }
  });
  bind("p-join", (v) => { if (v === "all") node.join = "all"; else delete node.join; });
  const setPolicy = (key, value) => {
    node.policy = node.policy || {};
    if (value === "" || value == null) delete node.policy[key];
    else node.policy[key] = value;
    if (!Object.keys(node.policy).length) delete node.policy;
  };
  bind("p-timeout", (v) => setPolicy("timeout", v === "" ? "" : Number(v) || ""));
  bind("p-retries", (v) => setPolicy("retries", v === "" ? "" : parseInt(v, 10) || 0));
  bind("p-onerror", (v) => setPolicy("on_error", v));
  const modeEl = $("p-mode");
  if (modeEl) modeEl.onchange = (e) => mutate(() => {
    if (e.target.value === "template") { delete config.value; config.template = config.template || ""; }
    else { delete config.template; config.value = config.value ?? 1; }
  });
  const argAdd = $("p-arg-add");
  if (argAdd) argAdd.onclick = () => mutate(() => {
    config.arguments = config.arguments || {};
    let key = "arg", n = 2;
    while (key in config.arguments) key = `arg_${n++}`;
    config.arguments[key] = "";
  });
  panel.querySelectorAll("[data-akey],[data-aval],[data-adel]").forEach((el) => {
    const apply = () => {
      const entries = Object.entries(config.arguments || {});
      if (el.dataset.adel !== undefined) entries.splice(Number(el.dataset.adel), 1);
      else if (el.dataset.akey !== undefined) entries[Number(el.dataset.akey)][0] = el.value.trim();
      else entries[Number(el.dataset.aval)][1] = el.value;
      mutate(() => { config.arguments = Object.fromEntries(entries); });
    };
    if (el.dataset.adel !== undefined) el.onclick = apply; else el.onchange = apply;
  });

  $("p-routing").onchange = (e) => mutate(() => {
    if (e.target.value === "router") {
      spec.edges = spec.edges.filter((edge) => edge.source !== node.id);
      spec.routers.push({ source: node.id, rules: [], default: "END" });
    } else {
      spec.routers = spec.routers.filter((r) => r.source !== node.id);
    }
  });
  const ruleAdd = $("p-rule-add");
  if (ruleAdd) ruleAdd.onclick = () => mutate(() =>
    routerOf(node.id).rules.push({ key: "", op: "contains", value: "", target: "END" }));
  const rdefault = $("p-rdefault");
  if (rdefault) rdefault.onchange = (e) => mutate(() => (routerOf(node.id).default = e.target.value));
  panel.querySelectorAll("[data-rkey],[data-rop],[data-rval],[data-rtarget],[data-rdel]").forEach((el) => {
    const rules = routerOf(node.id).rules;
    const apply = () => {
      if (el.dataset.rdel !== undefined) rules.splice(Number(el.dataset.rdel), 1);
      else if (el.dataset.rkey !== undefined) rules[Number(el.dataset.rkey)].key = el.value.trim();
      else if (el.dataset.rop !== undefined) rules[Number(el.dataset.rop)].op = el.value;
      else if (el.dataset.rval !== undefined) rules[Number(el.dataset.rval)].value = el.value;
      else rules[Number(el.dataset.rtarget)].target = el.value;
      mutate(() => {});
    };
    if (el.dataset.rdel !== undefined) el.onclick = apply; else el.onchange = apply;
  });
}

function renameNode(oldId, newId) {
  if (!newId || newId === oldId) return render();
  if (newId === "END" || newId === "__START__" || nodeById(newId))
    return status(`'${newId}' is taken.`, "err");
  mutate(() => {
    nodeById(oldId).id = newId;
    spec.entry = spec.entry.map((x) => (x === oldId ? newId : x));
    for (const edge of spec.edges) {
      if (edge.source === oldId) edge.source = newId;
      if (edge.target === oldId) edge.target = newId;
    }
    for (const router of spec.routers) {
      if (router.source === oldId) router.source = newId;
      if (router.default === oldId) router.default = newId;
      for (const rule of router.rules) if (rule.target === oldId) rule.target = newId;
    }
    for (const sigil of spec.sigils) {
      if (sigil.policy && sigil.policy.on_error === oldId) sigil.policy.on_error = newId;
    }
    selected = newId;
  });
}

function deleteNode(id) {
  mutate(() => {
    spec.sigils = spec.sigils.filter((s) => s.id !== id);
    spec.entry = spec.entry.filter((x) => x !== id);
    spec.edges = spec.edges.filter((e) => e.source !== id && e.target !== id);
    spec.routers = spec.routers.filter((r) => r.source !== id);
    for (const router of spec.routers) {
      router.rules = router.rules.filter((rule) => rule.target !== id);
      if (router.default === id) router.default = "END";
    }
    for (const sigil of spec.sigils) {
      if (sigil.policy && sigil.policy.on_error === id) delete sigil.policy.on_error;
    }
    selected = null;
  });
}

/* ------------------------------------------------------------ palette */

function addNode(type, extra = {}) {
  const id = uniqueId(extra.id || type);
  const defaults = {
    oracle: { role: "", prompt: "", output_key: "response" },
    transform: { template: "", output_key: "note" },
    spell: { spell: extra.spell || (grimoire[0] && grimoire[0].name) || "", arguments: {}, output_key: "result" },
  };
  mutate(() => {
    spec.sigils.push({
      id, type,
      x: 220 + (spec.sigils.length % 4) * 40,
      y: 90 + (spec.sigils.length % 5) * 60,
      config: { ...defaults[type], ...(extra.config || {}) },
    });
    selected = id;
  });
}

document.querySelectorAll(".add-node").forEach((btn) =>
  btn.addEventListener("click", () => addNode(btn.dataset.type)));

async function loadGrimoire() {
  try {
    const data = await (await fetch("/api/spells")).json();
    grimoire = data.spells || [];
    const list = $("spell-list");
    if (!grimoire.length) {
      list.innerHTML = '<em style="color:var(--faint)">no grimoire found</em>';
      return;
    }
    list.innerHTML = grimoire.map((s) =>
      `<button title="${esc(s.description || "")}" data-spell="${esc(s.name)}">✦ ${esc(s.name)}</button>`).join("");
    list.querySelectorAll("[data-spell]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const schema = grimoire.find((s) => s.name === btn.dataset.spell);
        const params = (schema.parameters && schema.parameters.properties) || {};
        const args = {};
        for (const key of Object.keys(params)) args[key] = "";
        addNode("spell", { id: schema.name, spell: schema.name, config: { spell: schema.name, arguments: args } });
      }));
  } catch {
    $("spell-list").innerHTML = '<em style="color:var(--faint)">backend offline</em>';
  }
}

/* ------------------------------------------------------------ status */

let statusTimer = null;
function status(message, kind) {
  const el = $("status");
  el.textContent = message;
  el.className = `show ${kind || ""}`;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (el.className = ""), 6000);
}

/* ----------------------------------------------------------- run bar */

$("oracle-kind").addEventListener("change", (e) => {
  $("oracle-scripted").classList.toggle("hidden", e.target.value !== "scripted");
  $("oracle-openai").classList.toggle("hidden", e.target.value !== "openai");
});

function oracleConfig() {
  if ($("oracle-kind").value === "openai")
    return { kind: "openai", base_url: $("oracle-url").value.trim(), arcana: $("oracle-arcana").value.trim() };
  return { kind: "scripted", script: $("oracle-script").value.split("\n").filter((l) => l.trim()) };
}

function log(message, type) {
  const el = $("log");
  const line = document.createElement("div");
  line.className = `t-${type || "info"}`;
  line.textContent = message;
  el.appendChild(line);
  el.scrollTop = el.scrollHeight;
}

function markNode(id, cls) {
  const el = document.getElementById(id === "__START__" ? "ep-START" : `node-${id}`);
  if (el) el.classList.add(cls);
}

function clearRunMarks() {
  svg.querySelectorAll(".running,.done,.failed").forEach((el) =>
    el.classList.remove("running", "done", "failed"));
}

function short(value, max = 160) {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > max ? text.slice(0, max) + "…" : text;
}

async function runRitual() {
  if (eventSource) { eventSource.close(); eventSource = null; }
  let input;
  try {
    input = JSON.parse($("run-input").value || "{}");
  } catch (error) {
    return status(`Initial Aether is not valid JSON: ${error.message}`, "err");
  }
  $("log").innerHTML = "";
  $("aether-view").textContent = "—";
  $("superstep-badge").textContent = "";
  clearRunMarks();
  render();

  const response = await fetch("/api/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spec, input, oracle: oracleConfig() }),
  });
  const { run_id } = await response.json();
  log(`invocation started (run ${run_id})`, "info");
  $("sl-right").textContent = `▶ invoking ${run_id}…`;

  let tokenLine = null;
  eventSource = new EventSource(`/api/stream/${run_id}`);
  eventSource.onmessage = (message) => {
    const omen = JSON.parse(message.data);
    tokenLine = omen.type === "TokenEmitted" ? tokenLine : null;
    switch (omen.type) {
      case "RiteBegan":
        log(`rite began — invocation ${omen.invocation_id}`, "info");
        break;
      case "SuperstepBegan":
        $("superstep-badge").textContent = `superstep ${omen.superstep}`;
        log(`── superstep ${omen.superstep}: {${(omen.frontier || []).join(", ")}}`, "SuperstepBegan");
        svg.querySelectorAll(".running").forEach((el) => el.classList.remove("running"));
        (omen.frontier || []).forEach((id) => markNode(id, "running"));
        break;
      case "SigilBegan":
        markNode(omen.sigil, "running");
        log(`   ${omen.sigil} began`, "SigilBegan");
        break;
      case "SigilCompleted": {
        const el = document.getElementById(`node-${omen.sigil}`);
        if (el) { el.classList.remove("running"); el.classList.add("done"); }
        log(`   ${omen.sigil} → ${short(omen.delta)}`, "SigilCompleted");
        break;
      }
      case "SigilRetried":
        log(`   retry #${omen.attempt} of ${omen.sigil} (${short(omen.cause, 90)})`, "SigilRetried");
        break;
      case "DeltaRejected":
        log(`   delta of ${omen.sigil} VETOED by ${omen.ward}: ${omen.reason}`, "DeltaRejected");
        break;
      case "TokenEmitted":
        if (!tokenLine) {
          tokenLine = document.createElement("div");
          tokenLine.className = "t-TokenEmitted";
          $("log").appendChild(tokenLine);
        }
        tokenLine.textContent += omen.token;
        $("log").scrollTop = $("log").scrollHeight;
        break;
      case "SuperstepCompleted":
        $("aether-view").textContent = JSON.stringify(omen.aether, null, 2);
        break;
      case "SealWritten":
        break;
      case "RiteManifested":
        $("aether-view").textContent = JSON.stringify(omen.aether, null, 2);
        log("✦ rite manifested", "RiteManifested");
        $("sl-right").textContent = "✦ rite manifested · ⚑ local-only";
        clearRunMarksKeepDone();
        break;
      case "RunFailed":
        log(`✖ ${omen.error}: ${omen.message}`, "RunFailed");
        svg.querySelectorAll(".running").forEach((el) => {
          el.classList.remove("running"); el.classList.add("failed");
        });
        $("sl-right").textContent = "✖ invocation failed · ⚑ local-only";
        status(`${omen.error}: ${short(omen.message, 220)}`, "err");
        break;
      default:
        log(`${omen.type}`, "info");
    }
  };
  eventSource.addEventListener("done", () => { eventSource.close(); eventSource = null; });
  eventSource.onerror = () => { if (eventSource) { eventSource.close(); eventSource = null; } };
}

function clearRunMarksKeepDone() {
  svg.querySelectorAll(".running").forEach((el) => el.classList.remove("running"));
}

async function validateRitual() {
  const response = await fetch("/api/validate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spec }),
  });
  const result = await response.json();
  if (result.ok) status("The Ritual compiles: the graph is sound.", "ok");
  else status(result.errors.join(" · "), "err");
}

async function inscribeRitual() {
  const response = await fetch("/api/rituals", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spec }),
  });
  const result = await response.json();
  if (result.ok) status(`Inscribed into the library as ${result.file}.`, "ok");
  else status("Could not inscribe the ritual.", "err");
}

/* ----------------------------------------------------- top bar wiring */

$("ritual-name").addEventListener("change", (e) =>
  mutate(() => (spec.name = e.target.value.trim() || "untitled-ritual")));
$("btn-run").addEventListener("click", runRitual);
$("btn-validate").addEventListener("click", validateRitual);
$("btn-inscribe").addEventListener("click", inscribeRitual);
$("btn-new").addEventListener("click", () => { spec = freshSpec(); selected = null; persist(); render(); });

$("btn-save").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(spec, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${spec.name}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
});

$("btn-load").addEventListener("click", () => {
  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = "application/json";
  picker.onchange = async () => {
    if (!picker.files[0]) return;
    try {
      loadSpec(JSON.parse(await picker.files[0].text()));
    } catch (error) {
      status(`Could not load spec: ${error.message}`, "err");
    }
  };
  picker.click();
});

function loadSpec(loaded, demo) {
  spec = { ...freshSpec(), ...loaded };
  spec.meta = { ...freshSpec().meta, ...(loaded.meta || {}) };
  selected = null;
  if (demo) {
    if (demo.input) $("run-input").value = JSON.stringify(demo.input, null, 2);
    if (demo.oracle) {
      $("oracle-kind").value = demo.oracle.kind || "scripted";
      $("oracle-kind").dispatchEvent(new Event("change"));
      if (demo.oracle.script) $("oracle-script").value = demo.oracle.script.join("\n");
    }
  }
  persist();
  render();
}

async function loadExamples() {
  try {
    const examples = await (await fetch("/api/examples")).json();
    const wanted = new URLSearchParams(location.search).get("example");
    const preload = examples.find((x) => x.file === wanted || x.name === wanted);
    if (preload) { loadSpec(preload.spec, preload.spec.demo); showView("editor"); }
    const select = $("examples");
    for (const example of examples) {
      const option = document.createElement("option");
      option.value = example.file;
      option.textContent = example.name;
      select.appendChild(option);
    }
    select.addEventListener("change", () => {
      const example = examples.find((x) => x.file === select.value);
      if (example) loadSpec(example.spec, example.spec.demo);
      select.value = "";
    });
  } catch { /* backend offline; canvas still works */ }
}

/* -------------------------------------------------------------- boot */

(function boot() {
  const saved = localStorage.getItem("sanctum-studio-spec");
  spec = saved ? { ...freshSpec(), ...JSON.parse(saved) } : freshSpec();
  render();
  loadGrimoire();
  loadExamples();
  showView("dashboard");
})();
