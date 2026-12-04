/* Firmit5 Lab · utilidades compartidas por la consola del centro y el portal del paciente. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cap = (t) => String(t || "").charAt(0).toUpperCase() + String(t || "").slice(1);
  const LOC = "es-SV";
  const asDate = (iso) => (iso && iso.length === 10 ? new Date(iso + "T12:00:00") : new Date(iso));
  const fmtDate = (iso, o) => (iso ? asDate(iso).toLocaleDateString(LOC, o || { day: "numeric", month: "short", year: "numeric" }) : "—");
  const fmtDT = (iso) => (iso ? asDate(iso).toLocaleDateString(LOC, { day: "numeric", month: "short" }) + " · " + asDate(iso).toLocaleTimeString(LOC, { hour: "2-digit", minute: "2-digit" }) : "—");
  const fmtTime = (iso) => asDate(iso).toLocaleTimeString(LOC, { hour: "2-digit", minute: "2-digit" });
  const dayKey = (iso) => (iso || "").slice(0, 10);
  const initials = (n) => String(n || "?").replace(/^(Dra?\.|Lic\.)\s*/, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const greet = () => { const h = new Date().getHours(); return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches"; };
  const kb = (n) => (n >= 1024 * 1024 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
  const EXT = { "application/pdf": "PDF", "image/gif": "GIF", "image/png": "PNG", "image/jpeg": "JPG" };

  const I = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const ICONS = {
    home: I('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
    grid: I('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
    cal: I('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>'),
    desk: I('<path d="M3 7h18v4H3zM5 11v9M19 11v9M9 15h6"/>'),
    steth: I('<path d="M6 3v6a5 5 0 0 0 10 0V3"/><path d="M11 14v2a5 5 0 0 0 10 0v-2"/><circle cx="21" cy="12" r="2"/>'),
    file: I('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>'),
    chat: I('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
    chart: I('<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>'),
    gear: I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    heart: I('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/><path d="M8 12h2l1-2 2 4 1-2h2"/>'),
    user: I('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
    lock: I('<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'),
    send: I('<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>'),
    clip: I('<path d="m21 12-8.5 8.5a5 5 0 0 1-7-7L14 5a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 8"/>'),
    out: I('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
    share: I('<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v14"/>'),
    plus: I('<path d="M12 5v14M5 12h14"/>'),
    alert: I('<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>'),
    print: I('<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>'),
    x: I('<path d="M18 6 6 18M6 6l12 12"/>'),
    dl: I('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>'),
    route: I('<circle cx="6" cy="19" r="3"/><circle cx="18" cy="5" r="3"/><path d="M12 19h4.5a3.5 3.5 0 0 0 0-7h-9a3.5 3.5 0 0 1 0-7H12"/>'),
    shield: I('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'),
  };

  // ---------------------------------------------------------------- aviso y diálogos
  function toast(t, bad) {
    const el = $("#toast"); el.textContent = t; el.className = "toast" + (bad ? " bad" : ""); el.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => (el.hidden = true), 4600);
  }
  function modal(html, opts = {}) {
    const m = $("#modal"); $("#mBody").innerHTML = html; m.classList.toggle("wide", !!opts.wide); m.hidden = false;
    const f = $("#mBody").querySelector("input:not([type=checkbox]):not([type=file]),select,textarea"); if (f) f.focus();
  }
  function closeModal() { $("#modal").hidden = true; $("#mBody").innerHTML = ""; }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!$("#viewer").hidden) closeViewer(); else closeModal(); } });
  document.addEventListener("click", (e) => {
    if (e.target.id === "modal" || e.target.closest("#modal [data-close]")) closeModal();
    if (e.target.closest("#viewer [data-vclose]") || e.target.classList.contains("vbody")) closeViewer();
  });

  // ---------------------------------------------------------------- archivos
  async function viewFile(f) {
    const v = $("#viewer");
    v.innerHTML = `<div class="vbar"><b>${esc(f.name)}</b><span class="sub" style="color:#aab3c8">${EXT[f.mime] || ""} · ${kb(f.size || 0)}</span><span class="grow"></span>
      <a class="btn sm" id="vDl" download="${esc(f.name)}">${ICONS.dl} Descargar</a><button class="btn sm" type="button" data-vclose>${ICONS.x} Cerrar</button></div><div class="vbody"><div class="spin"></div></div>`;
    v.hidden = false;
    try {
      const url = await Api.fileUrl(f);
      $("#vDl").href = url;
      $(".vbody", v).innerHTML = f.mime === "application/pdf" ? `<iframe src="${esc(url)}" title="${esc(f.name)}"></iframe>` : `<img src="${esc(url)}" alt="${esc(f.name)}">`;
    } catch (err) { $(".vbody", v).innerHTML = `<p style="color:#fff">${esc(err.message)}</p>`; }
  }
  function closeViewer() { const v = $("#viewer"); v.hidden = true; v.innerHTML = ""; }
  // Chip de adjunto. files: catálogo de archivos visibles (S.files)
  function attChip(files, id) {
    const f = (files || []).find((x) => x.id === id); if (!f) return "";
    return `<button class="att" type="button" data-file="${esc(f.id)}"><span class="ext ${EXT[f.mime] || ""}">${EXT[f.mime] || "ARCH"}</span>${esc(f.name)} <small>${kb(f.size || 0)}</small></button>`;
  }
  // Miniatura de imagen: carga perezosa del contenido
  function thumb(files, id, label) {
    const f = (files || []).find((x) => x.id === id); if (!f) return "";
    if (!f.mime.startsWith("image/")) return attChip(files, id);
    return `<button class="thumb" type="button" data-file="${esc(f.id)}" aria-label="Ver ${esc(f.name)}"><img data-src-file="${esc(f.id)}" alt=""><span>${esc(label || f.name)}</span></button>`;
  }
  async function hydrateImages(files, root = document) {
    for (const img of $$("img[data-src-file]", root)) {
      const f = (files || []).find((x) => x.id === img.dataset.srcFile); if (!f) continue;
      img.removeAttribute("data-src-file");
      try { img.src = await Api.fileUrl(f); } catch (e) { /* sin acceso */ }
    }
  }
  // Lee los archivos elegidos y los valida (tipo y tamaño) antes de enviarlos
  async function readUploads(fileList) {
    const out = [], max = Api.maxFile();
    for (const file of Array.from(fileList || [])) {
      const mime = file.type || "";
      if (!EXT[mime]) throw new Error(`«${file.name}»: formato no admitido. Use PDF, GIF, PNG o JPG.`);
      if (file.size > max) throw new Error(`«${file.name}» pesa ${kb(file.size)}. Máximo en este modo: ${kb(max)}.`);
      const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error("No se pudo leer " + file.name)); r.readAsDataURL(file); });
      out.push({ name: file.name, mime, data, size: file.size });
    }
    return out;
  }
  const pendingChip = (u, i) => `<span class="att"><span class="ext ${EXT[u.mime] || ""}">${EXT[u.mime]}</span>${esc(u.name)} <small>${kb(u.size)}</small><button class="btn ghost sm" type="button" data-unpend="${i}" aria-label="Quitar">${ICONS.x}</button></span>`;

  // ---------------------------------------------------------------- piezas clínicas
  const riskBadge = (r) => (r ? `<span class="risk ${esc(r)}"><i><b></b><b></b><b></b></i>Riesgo ${esc(r.toLowerCase())}</span>` : "");
  const trendChip = (t) => (t ? `<span class="chip ${t === "Mejora" ? "ok" : t === "Empeora" ? "bad" : ""}">${esc(t)}</span>` : "");
  const statusChip = (s) => `<span class="chip ${/Resuelto/.test(s) ? "ok" : /tratamiento/i.test(s) ? "acc" : /control/i.test(s) ? "vio" : "warn"}"><span class="dot"></span>${esc(s || "Activo")}</span>`;
  const REF_STATES = ["Enviada", "Recibida", "Cita asignada", "Atendida"];
  function refStepper(status) {
    const i = REF_STATES.indexOf(status);
    return `<div class="stepper">${REF_STATES.map((s, k) => `<div class="st ${k < i ? "done" : ""} ${k === i ? "cur done" : ""}">${s}</div>`).join("")}</div>`;
  }
  // Gráfico de presión arterial (registros [fecha, hora, "128/82"])
  function bpChart(rows) {
    const data = (rows || []).map((r) => ({ d: r[0], s: +String(r[2] || r[1]).split("/")[0], di: +String(r[2] || r[1]).split("/")[1] })).filter((x) => x.s && x.di).reverse();
    if (data.length < 2) return '<p class="empty">Aún no hay suficientes registros para el gráfico.</p>';
    const W = 560, H = 210, L = 38, R = 14, T = 14, B = 30, lo = 60, hi = Math.max(160, ...data.map((x) => x.s + 5));
    const x = (i) => L + (i * (W - L - R)) / (data.length - 1), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    const line = (k) => data.map((p, i) => `${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(" ");
    const grid = [80, 100, 120, 140, 160].filter((v) => v <= hi).map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#eef0f5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#98a1b8">${v}</text>`).join("");
    const goal = `<rect x="${L}" y="${y(130)}" width="${W - L - R}" height="${y(80) - y(130)}" fill="#0e9f6e" opacity=".06"/><text x="${W - R - 4}" y="${y(130) - 4}" font-size="10" text-anchor="end" fill="#0e9f6e">Meta &lt; 130/80</text>`;
    const pts = (k, c) => data.map((p, i) => `<circle cx="${x(i)}" cy="${y(p[k])}" r="3.5" fill="#fff" stroke="${c}" stroke-width="2"><title>${fmtDate(p.d, { day: "numeric", month: "short" })}: ${p.s}/${p.di}</title></circle>`).join("");
    const lbl = data.map((p, i) => (i % Math.ceil(data.length / 6) === 0 || i === data.length - 1 ? `<text x="${x(i)}" y="${H - 10}" font-size="10" text-anchor="middle" fill="#98a1b8">${fmtDate(p.d, { day: "numeric", month: "short" })}</text>` : "")).join("");
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de presión arterial"><defs><linearGradient id="bpg" x1="0" x2="1"><stop offset="0" stop-color="#096ff8"/><stop offset="1" stop-color="#b620d7"/></linearGradient></defs>
      ${grid}${goal}<polyline points="${line("s")}" fill="none" stroke="url(#bpg)" stroke-width="2.5"/><polyline points="${line("di")}" fill="none" stroke="#8b2fe0" stroke-width="2" stroke-dasharray="5 4" opacity=".7"/>
      ${pts("s", "#096ff8")}${pts("di", "#8b2fe0")}${lbl}</svg><div class="row small sub" style="gap:14px"><span><b style="color:#096ff8">━</b> Sistólica</span><span><b style="color:#8b2fe0">╍</b> Diastólica</span><span>mmHg</span></div>`;
  }

  // Vista básica para el paciente: qué tiene, tratamiento, señales de alarma, evolución e informes compartidos
  function healthCards(problems, reports, files, patient, docName) {
    if (!problems.length) return '<div class="hcard"><p class="sub">No hay problemas de salud registrados en su historial.</p></div>';
    return problems.map((h) => {
      const reps = reports.filter((r) => r.problem === h.id);
      const evo = (h.evolution || []).filter((e) => e.patient_note).slice().reverse();
      return `<article class="hcard"><div class="hd"><div><div class="eyebrow">${esc(h.category || "")}</div><h2 style="margin-top:4px">${esc(h.plain || h.title)}</h2></div>${statusChip(h.status)}</div>
        <div class="row small sub" style="margin-top:4px">${h.code ? `<span class="mono">${esc(h.code)}</span> ·` : ""} Desde ${fmtDate(h.onset)}${h.next_control ? ` · Próximo control: <b style="color:var(--ink)">${fmtDate(h.next_control, { weekday: "long", day: "numeric", month: "long" })}</b>` : ""}</div>
        <div class="lbl">Qué tengo</div><p>${esc(h.patient_summary || "Su médico aún no ha escrito la explicación.")}</p>
        <div class="lbl">Mi tratamiento</div><p>${esc(h.patient_treatment || "—")}</p>
        ${h.patient_alerts ? `<div class="alert">${ICONS.alert}<span><b>Acuda de inmediato si:</b> ${esc(h.patient_alerts.replace(/^Acuda de inmediato si\s*/i, ""))}</span></div>` : ""}
        ${evo.length ? `<div class="lbl">Cómo voy</div><div class="timeline">${evo.map((e) => `<div class="tl ${esc(e.trend || "")}"><div class="h">${fmtDate(e.date)} ${trendChip(e.trend)}</div><div class="x">${esc(e.patient_note)}</div></div>`).join("")}</div>` : ""}
        ${reps.length ? `<div class="lbl">Mis informes</div>${reps.map((r) => `<div class="report" style="margin-top:8px"><div class="hd"><b>${esc(r.title)}</b><span class="sub small">${esc(r.type)} · ${fmtDate(r.date)}</span></div>
            ${r.patient_text ? `<p class="small" style="margin-top:4px">${esc(r.patient_text)}</p>` : ""}${r.chart === "bp" ? `<div style="margin-top:8px">${bpChart(patient.bp)}</div>` : ""}
            ${(r.files || []).length ? `<div class="thumbs">${r.files.map((f) => thumb(files, f)).join("")}</div>` : ""}</div>`).join("")}` : ""}
        ${docName ? `<p class="small sub" style="margin-top:12px">Información revisada por ${esc(docName)}. Si tiene dudas, escríbale en Mensajes.</p>` : ""}</article>`;
    }).join("");
  }


  // ---------------------------------------------------------------- guardado en GitHub
  const syncText = (st) => {
    if (!Api.sync || !Api.sync.available()) return "";
    const t = st.at ? st.at.toLocaleTimeString(LOC, { hour: "2-digit", minute: "2-digit" }) : "";
    return { off: "Datos solo en este navegador", connecting: "Conectando con GitHub…", pending: "Cambios por guardar en GitHub…", saving: "Guardando en GitHub…",
      saved: `Guardado en GitHub · ${t}`, error: "Error al guardar en GitHub" }[st.state] || "";
  };
  const syncTone = (s) => ({ saved: "ok", error: "bad", pending: "warn", saving: "acc", connecting: "acc" }[s] || "");
  function paintSync(st) {
    $$(".syncbadge").forEach((el) => { el.className = "syncbadge chip " + syncTone(st.state); el.innerHTML = `<span class="dot"></span>${esc(syncText(st))}`; el.title = st.state === "error" ? st.message : st.target || ""; });
    $$(".syncmsg").forEach((el) => { el.hidden = !st.message; el.className = "syncmsg rule " + (st.state === "error" ? "bad" : "ok"); el.textContent = st.message || ""; });
  }
  function syncForm() {
    const c = Api.sync.config() || { branch: "main", path: "estado.json" };
    return `<div class="formgrid"><div><label for="syOwner">Usuario u organización de GitHub</label><input type="text" id="syOwner" value="${esc(c.owner || "")}" placeholder="SU_USUARIO" autocomplete="off"></div>
      <div><label for="syRepo">Repositorio de datos (privado)</label><input type="text" id="syRepo" value="${esc(c.repo || "firmit5-datos")}" autocomplete="off"></div>
      <div><label for="syBranch">Rama</label><input type="text" id="syBranch" value="${esc(c.branch || "main")}"></div>
      <div><label for="syPath">Archivo JSON</label><input type="text" id="syPath" value="${esc(c.path || "estado.json")}"></div></div>
      <label for="syToken" style="margin-top:10px">Token de GitHub (fine-grained, permiso «Contents: Read and write» solo sobre ese repositorio)</label>
      <input type="password" id="syToken" autocomplete="off" placeholder="${c.token ? "Guardado: " + esc(c.token) + " · deje vacío para conservarlo" : "github_pat_…"}">
      <div class="syncmsg rule" hidden style="margin-top:10px"></div>
      <div class="row" style="margin-top:12px"><button class="btn pri" type="button" id="syConnect">${c.owner ? "Guardar y reconectar" : "Conectar"}</button>
      ${c.owner ? '<button class="btn" type="button" id="syNow">Guardar ahora</button><button class="btn" type="button" id="syReload">Traer cambios de GitHub</button><button class="btn danger" type="button" id="syOff">Desconectar este equipo</button>' : ""}<span class="syncbadge chip"></span></div>
      <p class="sub small" style="margin-top:10px">El token se guarda solo en este navegador. Cada cambio sobrescribe el archivo en GitHub (queda un commit por guardado) y los demás equipos conectados lo leen cada 30 segundos. Use solo datos ficticios.</p>`;
  }
  function syncDialog() {
    modal(`<h2>Guardar los datos en GitHub</h2><p class="sub" style="margin:4px 0 12px">Conecte este equipo al archivo JSON donde se guardan los datos del centro. Todos los equipos conectados al mismo archivo comparten los datos.</p>${syncForm()}<div class="mfoot"><button class="btn" type="button" data-close>Cerrar</button></div>`, { wide: true });
    paintSync(Api.sync.status());
  }
  let syncChanged = null;   // la interfaz registra aquí cómo recargarse
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("#syConnect,#syNow,#syReload,#syOff,[data-sync-open]"); if (!b || !Api.sync) return;
    if (b.dataset.syncOpen !== undefined) return syncDialog();
    b.disabled = true;
    let r;
    if (b.id === "syConnect") r = await Api.sync.connect({ owner: $("#syOwner").value, repo: $("#syRepo").value, branch: $("#syBranch").value, path: $("#syPath").value, token: $("#syToken").value });
    if (b.id === "syNow") r = await Api.sync.saveNow();
    if (b.id === "syReload") r = await Api.sync.reload();
    if (b.id === "syOff") r = Api.sync.disconnect();
    b.disabled = false;
    toast(r.ok ? r.message : r.error, !r.ok);
    if (r.ok && (b.id === "syConnect" || b.id === "syOff")) { closeModal(); if (syncChanged) syncChanged(); }
  });
  function initSync(onChange) { syncChanged = onChange; if (Api.sync && Api.sync.available()) Api.sync.onStatus(paintSync); }

  window.F5 = { syncForm, syncDialog, initSync, paintSync, healthCards, $, $$, esc, cap, fmtDate, fmtDT, fmtTime, dayKey, initials, greet, kb, EXT, ICONS, toast, modal, closeModal, viewFile, closeViewer, attChip, thumb, hydrateImages, readUploads, pendingChip, riskBadge, trendChip, statusChip, refStepper, REF_STATES, bpChart };
})();
