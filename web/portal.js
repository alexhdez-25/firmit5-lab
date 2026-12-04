/* Firmit5 Lab · portal del paciente. Cada paciente entra con su usuario y solo ve sus datos.
   El motor Python filtra la información antes de enviarla (firmit5/engine.py, public_state). */
(function () {
  "use strict";
  const { $, $$, esc, cap, fmtDate, fmtDT, fmtTime, dayKey, initials, greet, ICONS, toast, modal, closeModal, viewFile, attChip, thumb, hydrateImages,
    readUploads, pendingChip, refStepper, bpChart, healthCards } = window.F5;
  const B = Api.base;

  let S = null, tab = "inicio", pick = { day: null, time: null, reason: null, svc: null }, pend = [];
  const TABS = [["inicio", "Inicio", "home"], ["citas", "Citas", "cal"], ["salud", "Mi salud", "heart"], ["mensajes", "Mensajes", "chat"], ["datos", "Mis datos", "lock"]];
  const ACTIVE = ["agendado", "en espera", "triaje"];
  const money = (n) => "$" + Number(n || 0).toFixed(2);
  const withIva = (p) => (S.config.iva_included ? p : Math.round(p * (1 + S.config.iva_rate) * 100) / 100);
  const me = () => S.patients[0] || { name: "—", bp: [] };
  const docName = () => (S.users.find((u) => u.id === S.my_doctor) || {}).name || "su médico";
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const futureSlot = (date, t) => date !== S.now.date || (+t.slice(0, 2) * 60 + +t.slice(3)) > nowMin();
  const myRoom = () => Object.keys((S.agenda[(S.days[0] || {}).date] || {}))[0];
  const slotsFor = (date) => ((S.agenda[date] || {})[myRoom()] || []).filter((t) => futureSlot(date, t));
  const dayShort = (iso) => { const x = (S.days || []).find((d) => d.date === iso); return x ? x.short : fmtDate(iso, { weekday: "short", day: "numeric", month: "short" }); };
  const when = (v) => (v.date === S.now.date ? "Hoy" : dayShort(v.date)) + " · " + v.time;
  const upcoming = () => S.visits.filter((v) => ACTIVE.includes(v.st) && (v.date > S.now.date || (v.date === S.now.date && (v.st !== "agendado" || futureSlot(v.date, v.time))))).sort((a, c) => (a.date + a.time).localeCompare(c.date + c.time));
  const stChip = (st) => ({ agendado: '<span class="chip acc">Confirmada</span>', "en espera": '<span class="chip warn">En sala de espera</span>', triaje: '<span class="chip vio">Signos tomados</span>', atendido: '<span class="chip ok">Atendida</span>', cancelada: '<span class="chip bad">Cancelada</span>' }[st] || esc(st));
  const val = (id) => ($("#" + id) ? $("#" + id).value : undefined);
  const destName = (id) => (S.destinations.find((d) => d.id === id) || {}).name || "Destino sanitario";

  async function act(action, payload, opts = {}) {
    const r = await Api.act(action, payload || {});
    if (!r.ok) { toast(r.error || "No se pudo completar la acción.", true); if (/Sesión/.test(r.error || "")) showLogin(); return false; }
    S = r.state; if (!opts.silent) toast(r.message); if (opts.close) closeModal(); render(); return true;
  }

  // ================================================================ acceso
  function showLogin() {
    S = null;
    $("#app").innerHTML = `<div class="auth"><section class="art"><img src="${B}logo.png" alt="Firmit5">
      <h1>Su salud, con su médico de cabecera</h1><p>Consulte su historial, sus informes y radiografías, agende citas y escriba a su médico desde cualquier dispositivo.</p>
      <ul><li>Qué tiene y cuál es su tratamiento, explicado con claridad</li><li>Informes e imágenes que su médico comparte con usted</li><li>Mensajes con su médico, con archivos PDF o imágenes</li><li>Sus datos protegidos: solo usted ve su información</li></ul>
      <p class="small sub">Versión lab · datos ficticios</p></section>
      <section class="form"><div class="box"><div class="eyebrow">Portal del paciente</div><h2 style="margin-top:6px">Ingresar</h2>
      <form id="fLogin"><div><label for="lu">Usuario</label><input type="text" id="lu" autocomplete="username" value="paciente"></div>
        <div><label for="lp">Contraseña</label><input type="password" id="lp" autocomplete="current-password"></div>
        <button class="btn pri" type="submit" style="width:100%;padding:10px">Ingresar</button></form>
      <details class="demo"><summary>Pacientes de demostración (contraseña demo123)</summary><table><tr><th>Usuario</th><th>Paciente</th></tr>
        <tr><td class="mono">paciente</td><td>María José Rivas · hipertensión</td></tr>
        <tr><td class="mono">jose.mejia</td><td>José Antonio Mejía · fractura de muñeca</td></tr>
        <tr><td class="mono">carlos.henriquez</td><td>Carlos Henríquez · diabetes tipo 2</td></tr>
        <tr><td class="mono">sofia.alvarenga</td><td>Sofía Alvarenga</td></tr>
        <tr><td class="mono">tutor.portillo</td><td>Responsable de Lucía Portillo (menor)</td></tr></table></details>
      ${Api.sync.available() ? '<div class="switch-portal row" style="justify-content:space-between">Datos: <span class="syncbadge chip"></span><button class="btn sm" type="button" data-sync-open>Guardar en GitHub…</button></div>' : ""}
      <div class="switch-portal">¿Es personal del centro? Ingrese por la <a href="${B || "./"}">consola del centro</a>.</div></div></section></div>`;
    if (Api.sync.available()) F5.paintSync(Api.sync.status());
    $("#lp").focus();
    $("#fLogin").addEventListener("submit", async (e) => {
      e.preventDefault();
      const r = await Api.login($("#lu").value, $("#lp").value);
      if (!r.ok) { toast(r.error, true); return; }
      S = r.state; tab = "inicio"; start();
    });
  }

  function start() {
    $("#app").innerHTML = `<div class="pp"><header class="pp-top"><div class="in"><img src="${B}logo.png" alt="Firmit5"><span class="tag">PORTAL DEL PACIENTE</span>
      <div class="who"><span class="avatar" style="width:32px;height:32px;font-size:12px">${esc(initials(S.me.name))}</span><span class="small" style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b>${esc(S.me.name)}</b></span><button class="btn ghost sm" type="button" id="btnOut" aria-label="Salir" title="Salir">${ICONS.out}</button></div></div>
      <nav class="pp-nav" role="tablist" id="ppNav"></nav></header>
      ${Api.mode === "browser" ? '<div class="modebar row" style="padding-left:20px">Demostración en el navegador. <span class="syncbadge chip"></span></div>' : ""}
      <main class="pp-main" id="content"></main><nav class="pp-tabs" role="tablist" id="ppTabs"></nav></div>`;
    $("#btnOut").addEventListener("click", async () => { await Api.logout(); showLogin(); });
    render();
  }

  function render() {
    if (!S || !$("#content")) return;
    const navHtml = (cls) => TABS.map(([k, t, ic]) => `<button role="tab" type="button" aria-selected="${tab === k}" data-tab="${k}">${ICONS[ic]}<span>${t}</span>${k === "mensajes" && S.unread ? `<span class="badge">${S.unread}</span>` : ""}</button>`).join("");
    $("#ppNav").innerHTML = navHtml(); $("#ppTabs").innerHTML = navHtml();
    $("#content").innerHTML = { inicio: vInicio, citas: vCitas, salud: vSalud, mensajes: vMensajes, datos: vDatos }[tab]();
    hydrateImages(S.files, $("#content"));
    if (tab === "mensajes") { const m = $(".msgs"); if (m) m.scrollTop = m.scrollHeight; }
    if (Api.sync.available()) F5.paintSync(Api.sync.status());
  }

  // ================================================================ inicio
  function vInicio() {
    const p = me(), next = upcoming()[0];
    const newReports = S.reports.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
    const refs = S.referrals.filter((r) => r.status !== "Atendida");
    const lastMsg = S.messages.slice(-1)[0];
    return `<section class="pp-hero"><div class="sub">${greet()}</div><h1>${esc(p.name.split(" ")[0])}</h1><div class="sub">Su médico de cabecera: <b style="color:#fff">${esc(docName())}</b></div>
      <div class="next">${next ? `<div><div class="small" style="opacity:.85">Próxima cita</div><div style="font:600 18px var(--f-d)">${when(next)}</div><div class="small" style="opacity:.85">${esc(next.reason)}</div></div>${stChip(next.st)}`
        : `<div><div class="small" style="opacity:.85">Próxima cita</div><div style="font:600 16px var(--f-d)">No tiene citas programadas</div></div><button class="btn sm" type="button" data-tab="citas">Agendar cita</button>`}</div></section>
      <div class="pp-grid"><div class="hcard"><div class="hd"><h2>Mensajes</h2>${S.unread ? `<span class="badge">${S.unread}</span>` : ""}</div>
        ${lastMsg ? `<p class="small" style="margin-top:8px"><b>${esc(lastMsg.role === "paciente" ? "Usted" : lastMsg.name)}:</b> ${esc((lastMsg.text || "Archivo adjunto").slice(0, 120))}</p><p class="sub small">${fmtDT(lastMsg.at)}</p>` : '<p class="sub small" style="margin-top:8px">Aún no ha escrito a su médico.</p>'}
        <button class="btn sm" type="button" data-tab="mensajes" style="margin-top:10px">${ICONS.chat} Escribir a mi médico</button></div>
      <div class="hcard"><h2>Informes recientes</h2>${newReports.map((r) => `<div class="li"><div><b class="small">${esc(r.title)}</b><div class="sub small">${esc(r.type)} · ${fmtDate(r.date)}</div></div>${(r.files || []).length ? `<span class="chip vio">${r.files.length} imagen</span>` : r.chart ? '<span class="chip acc">gráfico</span>' : ""}</div>`).join("") || '<p class="sub small" style="margin-top:8px">Su médico aún no ha compartido informes.</p>'}
        ${newReports.length ? '<button class="btn sm" type="button" data-tab="salud" style="margin-top:8px">Ver en Mi salud</button>' : ""}</div>
      ${refs.length ? `<div class="hcard"><h2>Mis derivaciones</h2>${refs.map((r) => `<div style="margin-top:10px"><b class="small">${esc(destName(r.dest))}</b><div class="sub small">${esc(r.specialty)}${r.appt ? " · cita el " + fmtDate(r.appt, { weekday: "long", day: "numeric", month: "long" }) : ""}</div>${refStepper(r.status)}</div>`).join("")}</div>` : ""}
      <div class="hcard"><h2>Registre su presión</h2><p class="sub small" style="margin-top:4px">Su médico la verá en su historial.</p><div class="row" style="margin-top:10px;flex-wrap:nowrap"><input type="text" id="bpIn" aria-label="Presión arterial" placeholder="Ej. 128/82"><button class="btn" type="button" data-a="bp">Guardar</button></div></div>
      <div class="hcard"><h2>Teleconsulta</h2><p class="sub small" style="margin-top:4px">Su médico decide si debe venir en persona.</p><button class="btn" type="button" data-a="tele" style="margin-top:10px">Solicitar teleconsulta</button></div></div>`;
  }

  // ================================================================ citas
  function vCitas() {
    const up = upcoming();
    if (!S.days.length) return '<div class="hcard"><p class="sub">No hay días disponibles.</p></div>';
    if (!pick.day || !S.days.find((d) => d.date === pick.day)) pick.day = S.days[0].date;
    const times = slotsFor(pick.day);
    if (pick.time && !times.includes(pick.time)) pick.time = null;
    const services = S.services.filter((s) => s.active);
    const sv = services.find((s) => s.id === pick.svc) || services[0];
    return `${up.length ? `<div class="hcard"><h2>Mis próximas citas</h2>${up.map((v) => `<div class="li"><div><b>${when(v)}</b><div class="sub small">${esc(v.reason)}</div></div>${v.st === "agendado" ? `<button class="btn sm" type="button" data-cancel="${v.id}">Cancelar</button>` : stChip(v.st)}</div>`).join("")}</div>` : ""}
      <div class="hcard" style="margin-top:14px"><h2>Agendar con ${esc(docName())}</h2>
      <div class="f2" style="margin-top:12px"><div><label for="pSvc">Servicio</label><select id="pSvc">${services.map((s) => `<option value="${s.id}" ${sv && sv.id === s.id ? "selected" : ""}>${esc(s.name)} · ${money(withIva(s.price))}</option>`).join("")}</select></div>
      <div><label for="pReason">Motivo</label><input type="text" id="pReason" value="${esc(pick.reason || "Control")}"></div></div>
      <label style="margin-top:12px">Día</label><div class="slots">${S.days.map((d) => `<button class="slot" type="button" data-day="${d.date}" aria-pressed="${pick.day === d.date}">${d.date === S.now.date ? "Hoy" : esc(d.short)}</button>`).join("")}</div>
      <label style="margin-top:12px">Horas libres · consultas de ${S.config.slot_minutes} min</label>
      <div class="slots" style="max-height:170px;overflow:auto">${times.map((t) => `<button class="slot" type="button" data-time="${t}" aria-pressed="${pick.time === t}">${t}</button>`).join("") || '<p class="sub small">No quedan horas libres ese día.</p>'}</div>
      <div class="rule info" style="margin-top:14px">Precio informado antes de confirmar: <b>${sv ? money(withIva(sv.price)) : "—"}</b> (IVA incluido).</div>
      <button class="btn pri" type="button" data-a="book" style="width:100%;margin-top:12px;padding:10px" ${pick.time ? "" : "disabled"}>Confirmar cita${pick.time ? " · " + (pick.day === S.now.date ? "hoy" : dayShort(pick.day)) + " " + pick.time : ""}</button></div>`;
  }

  // ================================================================ mi salud
  function vSalud() {
    const p = me();
    const refs = S.referrals.slice().reverse();
    return `<div class="hd" style="margin-bottom:12px"><div><h1>Mi salud</h1><p class="sub">Lo que su médico registró para usted, explicado de forma sencilla.</p></div></div>
      <div class="row" style="margin-bottom:12px">${p.allergy ? `<span class="chip bad">Alergia: ${esc(p.allergy)}</span>` : '<span class="chip">Sin alergias registradas</span>'}${(p.chronic || []).map((c) => `<span class="chip vio">${esc(c)}</span>`).join("")}</div>
      <div class="health">${healthCards(S.history, S.reports, S.files, p, docName())}
      ${S.reports.filter((r) => !r.problem).map((r) => `<div class="hcard"><div class="hd"><b>${esc(r.title)}</b><span class="sub small">${esc(r.type)} · ${fmtDate(r.date)}</span></div>${r.patient_text ? `<p class="small" style="margin-top:4px">${esc(r.patient_text)}</p>` : ""}${(r.files || []).length ? `<div class="thumbs">${r.files.map((f) => thumb(S.files, f)).join("")}</div>` : ""}</div>`).join("")}
      ${refs.length ? `<div class="hcard"><h2>Mis derivaciones</h2><p class="sub small" style="margin-top:2px">Su médico envió sus informes a estos lugares. Le avisaremos de cada avance.</p>${refs.map((r) => `<div style="margin-top:14px"><div class="hd"><b>${esc(destName(r.dest))}</b><span class="chip ${r.status === "Atendida" ? "ok" : "acc"}">${esc(r.status)}</span></div><div class="sub small">${esc(r.specialty)} · enviada el ${fmtDate(r.sent)}${r.appt ? " · cita el " + fmtDate(r.appt, { weekday: "long", day: "numeric", month: "long" }) : ""}</div>${refStepper(r.status)}</div>`).join("")}</div>` : ""}
      ${(p.bp || []).length ? `<div class="hcard"><h2>Mis registros de presión</h2><div style="margin-top:8px">${bpChart(p.bp)}</div></div>` : ""}</div>`;
  }

  // ================================================================ mensajes
  function vMensajes() {
    let lastDay = "";
    const body = S.messages.map((m) => { const mine = m.role === "paciente"; const d = dayKey(m.at); const sep = d !== lastDay ? `<div class="daysep">${fmtDate(d, { weekday: "long", day: "numeric", month: "long" })}</div>` : ""; lastDay = d;
      const atts = (m.files || []).map((fid) => { const f = S.files.find((x) => x.id === fid); if (!f) return ""; return f.mime.startsWith("image/") ? `<button class="thumb" type="button" data-file="${f.id}" style="width:auto;height:auto;max-width:220px;background:#fff"><img class="gif" data-src-file="${f.id}" alt="${esc(f.name)}" style="max-height:200px;width:auto"></button>` : attChip(S.files, fid); }).join("");
      return `${sep}<div class="msg ${mine ? "me" : ""}">${m.text ? `<div class="bub">${esc(m.text)}</div>` : ""}${atts ? `<div class="atts">${atts}</div>` : ""}<div class="meta">${esc(mine ? "Usted" : m.name)} · ${fmtTime(m.at)}</div></div>`; }).join("") || `<p class="empty">Escriba a ${esc(docName())}. Puede adjuntar PDF o imágenes (GIF, PNG, JPG).</p>`;
    return `<div class="chat" style="grid-template-columns:1fr"><div class="conv"><div class="head"><span class="avatar">${esc(initials(docName()))}</span><div class="grow"><b>${esc(docName())}</b><div class="sub small">Su médico de cabecera · responde en horario de atención</div></div></div>
      <div class="msgs">${body}</div><div class="compose"><div class="pending" id="pendList">${pend.map(pendingChip).join("")}</div>
      <div class="row" style="flex-wrap:nowrap"><label class="btn" for="mFiles" title="Adjuntar" style="margin:0" aria-label="Adjuntar">${ICONS.clip}</label><input type="file" id="mFiles" accept="application/pdf,image/png,image/jpeg,image/gif" multiple hidden>
      <textarea id="mText" placeholder="Escriba su mensaje" aria-label="Mensaje"></textarea><button class="btn pri" type="button" data-send="1">${ICONS.send}<span>Enviar</span></button></div>
      <div class="alert" style="margin-top:0">${ICONS.alert}<span>Este canal no es para emergencias. Si tiene una emergencia, acuda a urgencias o llame al 911.</span></div></div></div></div>`;
  }

  // ================================================================ mis datos
  function vDatos() {
    const p = me();
    const reqs = S.data_requests || [];
    return `<h1>Mis datos</h1><p class="sub" style="margin-top:2px">Usted decide cómo se usan sus datos personales y de salud.</p>
      <div class="pp-grid"><div class="hcard"><h2>Mis consentimientos</h2>
        <div class="li"><span>Atención y expediente clínico</span><span class="chip ${p.consent_data ? "ok" : "bad"}">${p.consent_data ? "Firmado" : "Pendiente"}</span></div>
        <div class="li"><span>Recordatorios de citas</span><span class="chip ${p.consent_reminders ? "ok" : ""}">${p.consent_reminders ? "Activo" : "No autorizado"}</span></div>
        <div class="li"><span>Mensajes de promoción</span><span class="chip ${p.consent_promo ? "ok" : ""}">${p.consent_promo ? "Activo" : "No autorizado"}</span></div>
        <p class="sub small" style="margin-top:8px">Sus datos se comparten con un destino sanitario solo con su autorización, cuando su médico le deriva.</p></div>
      <div class="hcard"><h2>Ejercer mis derechos</h2><p class="sub small" style="margin-top:4px">Respuesta en un máximo de 20 días hábiles.</p>
        ${reqs.map((r) => `<div class="rule ok" style="margin-top:8px">${esc(r.id)} · ${esc(r.kind)} · ${esc(r.status)} · vence ${esc(r.due)}</div>`).join("")}
        <select id="drType" aria-label="Tipo de solicitud" style="margin-top:10px"><option>Acceso a mis datos</option><option>Rectificación</option><option>Supresión</option><option>Oposición</option></select>
        <button class="btn" type="button" data-a="data_request" style="margin-top:8px">Enviar solicitud</button></div>
      <div class="hcard"><h2>Mi cuenta</h2><div class="li"><span>Usuario</span><span class="mono">${esc(S.me.username)}</span></div><div class="li"><span>Expediente</span><span class="mono">${esc(p.id)}</span></div><div class="li"><span>Documento</span><span>${esc(p.doc)}</span></div>
        <p class="sub small" style="margin-top:8px">Para cambiar su contraseña, solicítelo en recepción.</p></div></div>`;
  }

  // ================================================================ eventos
  function keepPick() { if ($("#pReason")) pick.reason = val("pReason"); if ($("#pSvc")) pick.svc = val("pSvc"); }
  document.addEventListener("click", async (e) => {
    if (!S) return;
    const fb = e.target.closest("[data-file]");
    if (fb) { const f = S.files.find((x) => x.id === fb.dataset.file); if (f) viewFile(f); return; }
    const t = e.target.closest("button"); if (!t || t.closest("#mBody")) return;
    const d = t.dataset;
    if (d.tab) { keepPick(); tab = d.tab; window.scrollTo(0, 0); if (tab === "mensajes" && S.unread) { await act("msg_read", {}, { silent: true }); return; } render(); return; }
    if (d.day) { keepPick(); pick.day = d.day; pick.time = null; render(); return; }
    if (d.time) { keepPick(); pick.time = d.time; render(); return; }
    if (d.cancel) return act("cancel", { vid: d.cancel });
    if (d.unpend !== undefined) { pend.splice(+d.unpend, 1); $("#pendList").innerHTML = pend.map(pendingChip).join(""); return; }
    if (d.send) { const ok = await act("msg_send", { text: val("mText"), uploads: pend.map(({ name, mime, data }) => ({ name, mime, data })) }, { silent: true }); if (ok) { pend = []; render(); } return; }
    const a = d.a; if (!a) return;
    if (a === "bp") return act("bp", { value: val("bpIn") });
    if (a === "tele") return act("tele", {});
    if (a === "data_request") return act("data_request", { kind: val("drType") });
    if (a === "book") { keepPick(); const ok = await act("book", { time: pick.time, date: pick.day, reason: val("pReason"), service: val("pSvc") }); if (ok) { pick = { day: null, time: null, reason: null, svc: null }; tab = "inicio"; render(); } }
  });
  document.addEventListener("change", async (e) => {
    if (!S) return;
    if (e.target.id === "pSvc") { keepPick(); render(); return; }
    if (e.target.id === "mFiles") {
      try { pend = pend.concat(await readUploads(e.target.files)); } catch (err) { toast(err.message, true); }
      e.target.value = ""; $("#pendList").innerHTML = pend.map(pendingChip).join("");
    }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && e.target.id === "mText") { e.preventDefault(); const b = $("[data-send]"); if (b) b.click(); } });

  async function refresh() {
    if (!S || !$("#modal").hidden || (document.activeElement && ["TEXTAREA", "INPUT"].includes(document.activeElement.tagName) && document.activeElement.value)) return;
    const r = await Api.state(); if (r.ok) { S = r.state; if (tab === "mensajes" && S.unread) { await act("msg_read", {}, { silent: true }); return; } render(); }
  }
  setInterval(() => { if (!S) return; const d = new Date(), z = (n) => String(n).padStart(2, "0"); if (`${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}` !== S.now.date) refresh(); }, 30000);

  (async function boot() {
    try { await Api.init((m) => { const el = $("#loadMsg"); if (el) el.textContent = m; }); }
    catch (err) { $("#loadMsg").textContent = "No se pudo iniciar: " + err.message; return; }
    Api.onExternalChange(refresh);
    F5.initSync(async () => { if (!S) return showLogin(); const x = await Api.state(); if (x.ok && x.state.me.role === "paciente") { S = x.state; render(); } else showLogin(); });
    const r = await Api.state();
    if (r.ok && r.state.me.role === "paciente") { S = r.state; start(); } else showLogin();
  })();
})();
