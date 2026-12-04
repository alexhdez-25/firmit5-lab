/* Firmit5 Lab · consola del centro (administración y personal).
   Toda la lógica y los permisos viven en el motor Python (firmit5/engine.py). */
(function () {
  "use strict";
  const { $, $$, esc, cap, fmtDate, fmtDT, fmtTime, dayKey, initials, greet, ICONS, toast, modal, closeModal, viewFile, attChip, thumb, hydrateImages,
    readUploads, pendingChip, riskBadge, trendChip, statusChip, refStepper, REF_STATES, bpChart, healthCards } = window.F5;

  let S = null;                 // estado público devuelto por el motor
  let view = "inicio";
  let sel = null;               // atención seleccionada en consulta
  let recDay = null, payId = null, edit = null;
  let atab = "centro";
  let hPid = null, hTab = "resumen", hProb = null, hQuery = "";
  let chatPid = null;
  let pend = [];                // adjuntos pendientes (mensaje o informe)

  const VIEWS = {
    inicio: ["Panel", "grid"], recepcion: ["Recepción y caja", "desk"], clinica: ["Consulta", "steth"], historial: ["Historial médico", "file"],
    mensajes: ["Mensajes", "chat"], direccion: ["Dirección y red", "chart"], admin: ["Administración", "gear"],
  };
  const money = (n) => "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pt = (id) => S.patients.find((p) => p.id === id) || { name: "—", allergy: "", chronic: [], bp: [], background: {} };
  const visit = (id) => S.visits.find((v) => v.id === id);
  const svc = (id) => S.services.find((s) => s.id === id) || { name: "Servicio", price: 0, procedure: false };
  const userName = (id) => (S.users.find((u) => u.id === id) || {}).name || "—";
  const dest = (id) => S.destinations.find((d) => d.id === id) || { name: "—", specialties: [] };
  const prc = (code, title) => `<span class="prc" title="${esc(title)}">${esc(code)}</span>`;
  const ACTIVE = ["agendado", "en espera", "triaje"];
  const isToday = (v) => v.date === S.now.date;
  const dayShort = (iso) => { const x = (S.days || []).find((d) => d.date === iso); return x ? x.short : fmtDate(iso, { weekday: "short", day: "numeric", month: "short" }); };
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const futureSlot = (date, t) => date !== S.now.date || (+t.slice(0, 2) * 60 + +t.slice(3)) > nowMin();
  const roomOfDoctor = (doc) => (S.rooms.find((r) => r.doctor === doc) || { id: "C2" }).id;
  const slotsFor = (date, room) => ((S.agenda[date] || {})[room] || []).filter((t) => futureSlot(date, t));
  const priceParts = (p) => { const r = S.config.iva_rate; if (S.config.iva_included) { const b = Math.round((p / (1 + r)) * 100) / 100; return [b, Math.round((p - b) * 100) / 100, p]; } const i = Math.round(p * r * 100) / 100; return [p, i, Math.round((p + i) * 100) / 100]; };
  const stChip = (st) => ({ agendado: '<span class="chip">Agendado</span>', "en espera": '<span class="chip warn"><span class="dot"></span>En espera</span>', triaje: '<span class="chip acc"><span class="dot"></span>Triaje hecho</span>', atendido: '<span class="chip ok">Atendido</span>', cancelada: '<span class="chip bad">Cancelada</span>' }[st] || esc(st));
  const can = (...roles) => roles.includes(S.me.role);
  const val = (id) => ($("#" + id) ? $("#" + id).value : undefined);
  const chk = (id) => !!($("#" + id) && $("#" + id).checked);
  const foot = (saveId, label = "Guardar") => `<div class="mfoot"><button class="btn" type="button" data-close>Cancelar</button><button class="btn pri" type="button" id="${saveId}">${label}</button></div>`;

  async function act(action, payload, opts = {}) {
    const r = await Api.act(action, payload || {});
    if (!r.ok) { toast(r.error || "No se pudo completar la acción.", true); if (/Sesión/.test(r.error || "")) showLogin(); return false; }
    S = r.state; if (!opts.silent) toast(r.message); if (opts.close) closeModal(); render(); return true;
  }

  // ================================================================ acceso
  function showLogin(msg) {
    S = null;
    $("#app").innerHTML = `<div class="auth"><section class="art"><img src="logo.png" alt="Firmit5">
      <h1>Consola del centro</h1><p>Agenda, consulta, historial médico, derivaciones y comunicación con el paciente, en un solo sistema.</p>
      <ul><li>Historial clínico con evolución, riesgo e informes con imágenes</li><li>Derivación de informes a destinos sanitarios con seguimiento</li><li>Mensajería segura médico–paciente con adjuntos</li><li>Facturación electrónica (DTE) y bitácora inalterable</li></ul>
      <p class="small sub">Versión lab · datos ficticios · ${Api.mode === "server" ? "servidor local (Python)" : "motor Python en el navegador"}</p></section>
      <section class="form"><div class="box"><div class="eyebrow">Personal y administración</div><h2 style="margin-top:6px">Ingresar</h2>
      ${msg ? `<div class="rule" style="margin-top:12px">${esc(msg)}</div>` : ""}
      <form id="fLogin"><div><label for="lu">Usuario</label><input type="text" id="lu" autocomplete="username" value="admin"></div>
        <div><label for="lp">Contraseña</label><input type="password" id="lp" autocomplete="current-password"></div>
        <button class="btn pri" type="submit" style="width:100%;padding:10px">Ingresar</button></form>
      <details class="demo"><summary>Usuarios de demostración</summary><table><tr><th>Usuario</th><th>Perfil</th><th>Contraseña</th></tr>
        <tr><td class="mono">admin</td><td>Administración</td><td class="mono">admin123</td></tr>
        <tr><td class="mono">direccion</td><td>Dirección</td><td class="mono">demo123</td></tr>
        <tr><td class="mono">medico</td><td>Médico · Dra. Andrea Molina</td><td class="mono">demo123</td></tr>
        <tr><td class="mono">medico2</td><td>Médico · Dr. Luis F. Peña</td><td class="mono">demo123</td></tr>
        <tr><td class="mono">enfermeria</td><td>Enfermería</td><td class="mono">demo123</td></tr>
        <tr><td class="mono">recepcion</td><td>Recepción y caja</td><td class="mono">demo123</td></tr></table></details>
      ${Api.sync.available() ? '<div class="switch-portal row" style="justify-content:space-between">Datos: <span class="syncbadge chip"></span><button class="btn sm" type="button" data-sync-open>Guardar en GitHub…</button></div>' : ""}
      <div class="switch-portal">¿Es paciente? Ingrese por el <a href="paciente/">portal del paciente</a>.</div></div></section></div>`;
    if (Api.sync.available()) F5.paintSync(Api.sync.status());
    $("#lp").focus();
    $("#fLogin").addEventListener("submit", async (e) => {
      e.preventDefault();
      const r = await Api.login($("#lu").value, $("#lp").value);
      if (!r.ok) { toast(r.error, true); return; }
      S = r.state; view = S.me.views[0]; location.hash = view; start();
    });
  }

  function start() {
    const nav = S.me.views.filter((v) => VIEWS[v]);
    $("#app").innerHTML = `<div class="shell"><aside class="side"><div class="brand"><img src="logo.png" alt="Firmit5"><span class="env">LAB</span></div>
      <nav class="nav" aria-label="Secciones"><div class="grp">Operación</div>${nav.map((v) => `<a href="#${v}" data-r="${v}">${ICONS[VIEWS[v][1]]}<span>${VIEWS[v][0]}</span>${v === "mensajes" ? '<span class="badge" id="navUnread" hidden></span>' : ""}</a>`).join("")}</nav>
      <div class="foot"><label class="check small"><input type="checkbox" id="tgPrc"> Mostrar referencias normativas</label>
        <div class="me"><span class="avatar">${esc(initials(S.me.name))}</span><div class="grow"><b>${esc(S.me.name)}</b><small>${esc(S.me.role_name)}</small></div><button class="btn ghost sm" type="button" id="btnOut" title="Salir" aria-label="Salir">${ICONS.out}</button></div></div></aside>
      <div class="main">${Api.mode === "browser" ? '<div class="modebar row">Demostración en el navegador (motor Python aquí). <span class="syncbadge chip"></span><button class="link small" type="button" data-sync-open style="font-weight:500;color:var(--blue)">Configurar guardado en GitHub</button></div>' : ""}
      <div class="topbar"><span class="eyebrow">${esc(S.config.center)}</span><span class="clock" id="clock"></span></div><div class="content" id="content"></div></div></div>`;
    $("#btnOut").addEventListener("click", async () => { await Api.logout(); location.hash = ""; showLogin(); });
    $("#tgPrc").addEventListener("change", (e) => document.body.classList.toggle("showprc", e.target.checked));
    tick(); route();
  }

  function route() {
    if (!S) return;
    const h = location.hash.replace("#", "");
    view = S.me.views.includes(h) ? h : S.me.views[0];
    render();
  }
  window.addEventListener("hashchange", route);

  function render() {
    if (!S || !$("#content")) return;
    $$(".nav a").forEach((a) => a.setAttribute("aria-current", a.dataset.r === view ? "page" : "false"));
    const nb = $("#navUnread"); if (nb) { nb.textContent = S.unread || ""; nb.hidden = !S.unread; }
    const R = { inicio: vInicio, recepcion: vRecepcion, clinica: vClinica, historial: vHistorial, mensajes: vMensajes, direccion: vDireccion, admin: vAdmin };
    $("#content").innerHTML = (R[view] || vInicio)();
    if (view === "direccion") drawTrend();
    if (view === "mensajes") { const m = $(".msgs"); if (m) m.scrollTop = m.scrollHeight; }
    hydrateImages(S.files, $("#content"));
    if (Api.sync.available()) F5.paintSync(Api.sync.status());
  }
  const head = (title, sub, right = "") => `<div class="pagehead"><div><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ""}</div><div class="row">${right}</div></div>`;

  // ================================================================ panel
  function vInicio() {
    const k = S.kpis, me = S.me;
    const today = S.visits.filter((v) => isToday(v) && v.st !== "cancelada" && (me.role !== "medico" || v.room === me.room));
    const tiles = [];
    if (can("medico")) tiles.push([today.length, "Pacientes hoy", "En su consultorio"], [today.filter((v) => v.st === "en espera" || v.st === "triaje").length, "Esperando consulta", "En espera o con triaje"], [S.unread, "Mensajes sin leer", "De sus pacientes"], [S.referrals.filter((r) => r.status !== "Atendida").length, "Derivaciones abiertas", "Pendientes de contrarreferencia"]);
    if (can("enfermeria")) tiles.push([today.filter((v) => v.st === "en espera").length, "Pendientes de triaje", "Llegaron y esperan"], [today.filter((v) => v.st === "triaje").length, "Con triaje", "Listos para consulta"], [today.length, "Citas hoy", "Todos los consultorios"]);
    if (can("recepcion")) tiles.push([k.today, "Citas hoy", "Sin contar canceladas"], [today.filter((v) => v.st === "atendido" && !v.paid).length, "Por cobrar", "Atenciones cerradas"], [money(k.collected), "Cobrado hoy", "Con IVA · DTE: " + k.dte], [k.open_referrals, "Derivaciones en curso", "Logística con destinos"]);
    if (can("admin", "direccion")) tiles.push([k.week.toLocaleString("es-SV"), "Consultas esta semana", Math.round(k.occupancy * 100) + "% de ocupación"], [money(k.collected), "Cobrado hoy", "DTE emitidos: " + k.dte], [k.open_referrals, "Derivaciones abiertas", "Seguimiento hasta la contrarreferencia"], [k.patients, "Pacientes inscritos", "Con médico de cabecera"]);
    const quick = S.me.views.filter((v) => VIEWS[v] && v !== "inicio").map((v) => `<a class="card flat" href="#${v}" style="text-decoration:none;color:inherit;display:flex;gap:12px;align-items:center"><span class="qicon">${ICONS[VIEWS[v][1]]}</span><div><b>${VIEWS[v][0]}</b><div class="sub small">${{ recepcion: "Agenda, llegada, cobro y DTE", clinica: "Triaje, nota, receta y cierre", historial: "Problemas, informes y derivaciones", mensajes: "Canal con los pacientes", direccion: "Indicadores y cumplimiento", admin: "Usuarios, catálogos y datos" }[v]}</div></div></a>`).join("");
    const agenda = today.slice(0, 9).map((v) => `<div class="li"><div class="row"><span class="mono" style="width:44px">${v.time}</span><div><b>${esc(pt(v.pid).name)}</b><div class="sub small">${esc(v.reason)} · ${esc((S.rooms.find((r) => r.id === v.room) || {}).name || "")}</div></div></div>${stChip(v.st)}</div>`).join("") || '<p class="empty">Sin citas para hoy.</p>';
    const portal = can("admin") ? `<div class="card" style="margin-top:16px"><div class="hd"><div><h2>Dos accesos</h2><p class="sub small" style="margin-top:2px">La consola (esta página) es para el personal y la administración. Los pacientes usan su propio portal.</p></div>
      <a class="btn pri" href="paciente/" target="_blank" rel="noopener">${ICONS.share} Abrir portal del paciente</a></div>
      <div class="f2" style="margin-top:12px"><div class="note"><b>Consola</b> · <span class="mono">${esc(location.origin + location.pathname)}</span></div><div class="note"><b>Portal del paciente</b> · <span class="mono">${esc(location.origin + location.pathname.replace(/[^/]*$/, ""))}paciente/</span></div></div></div>` : "";
    return head(`${greet()}, ${esc(me.name.replace(/^(Dra?\.|Lic\.)\s*/, "").split(" ")[0])}`, `${esc(cap(S.now.label))} · horario ${esc(S.config.open)}–${esc(S.config.close)}`)
      + `<div class="kpis">${tiles.map((x, i) => `<div class="card kpi ${i === 0 ? "hl" : ""}"><div class="n">${x[0]}</div><div class="l">${x[1]}</div><div class="s">${x[2]}</div></div>`).join("")}</div>
      <div class="ws2" style="margin-top:16px"><div class="card"><div class="hd"><h2>Agenda de hoy</h2><span class="sub small">${today.length} citas</span></div><div class="list">${agenda}</div></div>
      <div class="grid" style="gap:10px">${quick}</div></div>${portal}`;
  }

  // ================================================================ recepción
  function vRecepcion() {
    if (!recDay) recDay = S.now.date;
    const dayList = S.visits.filter((v) => v.date === recDay);
    const recep = can("recepcion", "admin");
    const rows = dayList.map((v) => {
      const a = !recep ? "" : v.st === "cancelada" ? '<span class="sub">—</span>' : v.st === "agendado" ? (isToday(v) ? `<button class="btn sm" type="button" data-arr="${v.id}">Registrar llegada</button> ` : "") + `<button class="btn sm ghost" type="button" data-cancel="${v.id}">Cancelar</button>` : v.st === "atendido" && !v.paid ? `<button class="btn sm pri" type="button" data-pay="${v.id}">Cobrar</button>` : v.paid ? '<span class="chip ok">Pagado · DTE</span>' : '<span class="sub small">En atención</span>';
      return `<tr><td class="mono">${v.time}</td><td><b>${esc(pt(v.pid).name)}</b>${v.source === "app" ? ' <span class="chip acc">portal</span>' : ""}<div class="sub small">${esc(v.reason)}</div></td><td class="small">${esc(userName((S.rooms.find((r) => r.id === v.room) || {}).doctor))}</td><td>${stChip(v.st)}</td><td>${a}</td></tr>`;
    }).join("");
    const v = payId && visit(payId);
    let cash;
    if (v) {
      const s = svc(v.service), p = pt(v.pid), [b, i, tot] = priceParts(s.price);
      cash = `<div class="hd"><h2>Cobro · ${esc(p.name)}</h2>${prc("PRC-FAC-01", "DTE con el Ministerio de Hacienda")}</div>
        <table style="margin-top:8px"><tr><th>Concepto</th><th class="num">Monto</th></tr><tr><td>${esc(s.name)}</td><td class="num">${money(b)}</td></tr><tr><td>IVA ${Math.round(S.config.iva_rate * 100)} %</td><td class="num">${money(i)}</td></tr><tr><th>Total a cobrar</th><th class="num">${money(tot)}</th></tr></table>
        <label for="payM" style="margin-top:10px">Forma de pago</label><select id="payM"><option>Tarjeta</option><option>Efectivo</option><option>Transferencia</option></select>
        <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" type="button" data-a="pay-cancel">Cancelar</button><button class="btn pri" type="button" data-a="pay" data-vid="${v.id}">Cobrar y emitir DTE</button></div>`;
    } else {
      const last = S.visits.filter((x) => x.paid && x.dte).slice(-1)[0];
      cash = `<div class="hd"><h2>Caja</h2>${prc("PRC-FAC-01", "DTE con el Ministerio de Hacienda")}</div>${last ? `<p class="sub small" style="margin:8px 0 6px">Último DTE emitido</p><div class="dte">${esc(last.dte)}</div>` : '<p class="empty">Sin cobros pendientes.</p>'}`;
    }
    const items = [...S.claims.map((c) => ({ id: c.id, t: c.type, d: c.text, due: c.due, st: c.status })), ...(S.data_requests || []).map((r) => ({ id: r.id, t: "Datos personales", d: r.kind + " · " + pt(r.pid).name, due: r.due, st: r.status }))];
    const claims = items.map((c) => `<div class="li"><div><b>${esc(c.id)}</b> · ${esc(c.t)}<div class="sub small">${esc(c.d)} · plazo ${esc(c.due)}</div></div><div class="row"><span class="chip ${c.st === "Respondida" ? "ok" : "warn"}">${esc(c.st)}</span>${c.st !== "Respondida" && recep ? `<button class="btn sm" type="button" data-answer="${c.id}">Respondida</button>` : ""}</div></div>`).join("") || '<p class="empty">Sin registros.</p>';
    const refs = S.referrals.filter((r) => r.status !== "Atendida").map((r) => `<div class="li" style="display:block"><div class="hd"><div><b>${esc(pt(r.pid).name)}</b> <span class="mono sub">${esc(r.id)}</span><div class="sub small">${esc(dest(r.dest).name)} · ${esc(r.specialty)} · ${esc(r.priority)}</div></div>
      ${recep && r.status === "Enviada" ? `<button class="btn sm" type="button" data-refnext="${r.id}">Marcar recibida</button>` : ""}${recep && r.status === "Recibida" ? `<button class="btn sm" type="button" data-refappt="${r.id}">Registrar cita</button>` : ""}${r.appt ? `<span class="chip acc">Cita ${fmtDate(r.appt, { day: "numeric", month: "short" })}</span>` : ""}</div>${refStepper(r.status)}</div>`).join("") || '<p class="empty">Sin derivaciones en curso.</p>';
    return head("Recepción y caja", `${esc(cap(S.now.label))}`, recep ? `<button class="btn" type="button" data-a="new-open">${ICONS.plus} Paciente nuevo</button><button class="btn" type="button" data-a="book-open">${ICONS.cal} Agendar cita</button><button class="btn" type="button" data-a="claim-open">Registrar queja</button>` : "")
      + `<div class="ws2"><div class="card"><div class="hd"><h2>Agenda</h2>${prc("PRC-AGE-02", "Llegada, identificación y precio")}</div>
      <div class="row" style="margin:10px 0"><input type="date" id="recDay" value="${recDay}" aria-label="Día de la agenda" style="max-width:180px"><button class="btn sm" type="button" data-recday="${S.now.date}">Hoy</button><span class="sub small">${dayList.filter((x) => x.st !== "cancelada").length} citas</span></div>
      <div class="scroll"><table><tr><th>Hora</th><th>Paciente</th><th>Médico</th><th>Estado</th><th>Acción</th></tr>${rows || '<tr><td colspan="5" class="empty">Sin citas ese día.</td></tr>'}</table></div></div>
      <div class="grid"><div class="card">${cash}</div>
      <div class="card"><div class="hd"><h2>Derivaciones en curso</h2>${prc("PRC-REF-02", "Seguimiento logístico de la derivación")}</div><div class="list">${refs}</div></div>
      <div class="card"><div class="hd"><h2>Quejas y solicitudes</h2>${prc("PRC-QJA · PRC-DAT", "Ley de Deberes y Derechos de los Pacientes · Ley de Protección de Datos Personales")}</div><div class="list">${claims}</div></div></div></div>`;
  }

  // ================================================================ consulta
  function vClinica() {
    const room = S.me.room || null;
    const list = S.visits.filter((v) => isToday(v) && v.st !== "cancelada" && (S.me.role !== "medico" || v.room === room));
    if (!sel || !list.find((v) => v.id === sel)) sel = (list.find((v) => v.st !== "atendido") || list[0] || {}).id;
    const v = visit(sel);
    const done = list.filter((x) => x.st === "atendido").length;
    const roomObj = S.rooms.find((r) => r.id === room);
    const agenda = `<div class="card"><div class="hd"><h2>Agenda de hoy</h2><span class="chip acc">${done}/${list.length}</span></div><div class="list">
      ${list.map((x) => `<div class="li ${sel === x.id ? "sel" : ""}"><div><button class="link" type="button" data-sel="${x.id}"><span class="mono">${x.time}</span> · ${esc(pt(x.pid).name)}</button><div class="sub small">${esc(x.reason)}${svc(x.service).procedure ? " · procedimiento" : ""}</div></div>${stChip(x.st)}</div>`).join("") || '<p class="empty">Sin pacientes hoy.</p>'}</div></div>`;
    let chart = '<div class="card"><p class="empty">Seleccione un paciente.</p></div>';
    if (v) {
      const p = pt(v.pid), closed = v.st === "atendido", isProc = svc(v.service).procedure;
      const cie = S.cie.find((c) => c.code === v.dx);
      const notified = (S.notifications || []).some((n) => n.vid === v.id);
      const canMed = can("medico", "admin");
      const probs = S.history.filter((h) => h.pid === p.id && h.status !== "Resuelto");
      const vit = v.vitals ? `<div class="vitals">${[["PA", v.vitals.pa, "mmHg"], ["FC", v.vitals.fc, "lpm"], ["T°", v.vitals.t, "°C"], ["SatO₂", v.vitals.sat, "%"], ["Peso", v.vitals.peso, "kg"]].map((x) => `<div class="vital"><div class="k">${x[0]} · ${x[2]}</div><div class="v">${esc(x[1])}</div></div>`).join("")}</div>`
        : `<div class="rule">Pendiente de triaje por enfermería.</div>${can("enfermeria", "medico", "admin") ? `<button class="btn" type="button" data-a="triage-open" style="margin-top:8px" ${v.st === "agendado" ? "disabled" : ""}>Registrar triaje</button>` : ""}${v.st === "agendado" ? '<p class="sub small" style="margin-top:4px">El paciente aún no ha llegado.</p>' : ""}`;
      chart = `<div class="card"><div class="pbanner"><span class="avatar">${esc(initials(p.name))}</span><div class="grow"><h2>${esc(p.name)}</h2><div class="meta">${p.age} años · ${esc(p.doc)} · ${p.id} · ${esc(svc(v.service).name)}</div></div>
        <button class="btn sm" type="button" data-hist="${p.id}">${ICONS.file} Historial</button>${prc("EXP-ÚNICO", "Ley del SNIS art. 26 · Expediente único")}</div>
        <div class="row" style="margin:12px 0 0">${p.allergy ? `<span class="chip bad">Alergia: ${esc(p.allergy)}</span>` : '<span class="chip">Sin alergias conocidas</span>'}${(p.chronic || []).map((c) => `<span class="chip vio">${esc(c)}</span>`).join("")}</div>
        ${probs.length ? `<div class="note" style="margin-top:10px"><b>Problemas activos:</b> ${probs.map((h) => `<button class="link" type="button" data-hprob="${h.id}" style="font-weight:500">${esc(h.code)} ${esc(h.plain || h.title)}</button>`).join(" · ")}</div>` : ""}
        <div class="sec"><h3>Signos vitales ${prc("PRC-ENF-01", "Triaje")}</h3>${vit}</div>
        <div class="sec"><h3>Nota de consulta ${prc("PRC-MED-01", "Atención médica")}</h3>
        <textarea id="note" aria-label="Nota de consulta" ${closed || !canMed ? "readonly" : ""} placeholder="Subjetivo, objetivo, análisis y plan">${esc(v.note)}</textarea>
        <label for="dx" style="margin-top:10px">Diagnóstico (CIE-10)</label><select id="dx" ${closed || !canMed ? "disabled" : ""}><option value="">Seleccione…</option>${S.cie.map((c) => `<option value="${c.code}" ${v.dx === c.code ? "selected" : ""}>${c.code} · ${esc(c.name)}${c.notifiable ? " (notificable)" : ""}</option>`).join("")}</select></div>
        ${cie && cie.notifiable ? `<div class="rule" style="margin-top:10px">Diagnóstico de notificación obligatoria. ${notified ? "Ficha VIGEPES generada." : canMed ? '<button class="btn sm" type="button" data-a="vig">Generar ficha VIGEPES</button>' : ""} ${prc("PRC-VIG-01", "VIGEPES")}</div>` : ""}
        ${isProc ? `<div class="rule ${v.consent ? "ok" : ""}" style="margin-top:10px">${v.consent ? "Consentimiento informado firmado y archivado." : `Procedimiento: requiere consentimiento escrito. ${canMed ? '<button class="btn sm" type="button" data-a="consent-open">Registrar consentimiento</button>' : ""}`} ${prc("PRC-CON-01", "Consentimiento informado")}</div>` : ""}
        ${canMed ? `<div class="row" style="margin-top:14px"><button class="btn" type="button" data-a="rx-open" ${closed ? "disabled" : ""}>Receta</button><button class="btn" type="button" data-a="lab" ${closed ? "disabled" : ""}>Orden de laboratorio</button><button class="btn" type="button" data-refnew="${p.id}">${ICONS.route} Derivar</button><span class="grow"></span>
        <button class="btn pri" type="button" data-a="sign" ${closed || !v.vitals || (isProc && !v.consent) ? "disabled" : ""}>${closed ? "Nota firmada" : "Firmar y cerrar consulta"}</button></div>` : '<p class="sub small" style="margin-top:12px">Enfermería registra el triaje; la nota la firma el médico.</p>'}</div>`;
    }
    const audit = can("enfermeria") ? "" : `<div class="card audit"><div class="hd"><h2>Bitácora</h2>${prc("D.L. 307 · 42g", "Prohibido alterar el expediente: registro de solo adición")}</div>
      <p class="sub small" style="margin:4px 0 8px">Registro de solo adición: no se puede borrar.</p>${S.audit.slice(-30).reverse().map((a) => `<div class="ev"><span>${esc(a[0])}</span> · <b>${esc(a[1])}</b> ${esc(a[2])} <span>(${esc(a[3])})</span></div>`).join("")}</div>`;
    return head(roomObj ? `${esc(roomObj.name)} · ${esc(userName(roomObj.doctor))}` : "Consulta", esc(cap(S.now.label))) + `<div class="ws">${agenda}${chart}${audit}</div>`;
  }

  // ================================================================ historial médico
  function patientsFor() {
    const mine = S.me.role === "medico" ? S.patients.filter((p) => p.doctor === S.me.id) : [];
    const rest = S.patients.filter((p) => !mine.includes(p));
    return [mine, rest];
  }
  function vHistorial() {
    const [mine, rest] = patientsFor();
    if (!hPid || !S.patients.find((p) => p.id === hPid)) hPid = (mine[0] || rest[0] || {}).id;
    const q = hQuery.toLowerCase();
    const item = (p) => { const n = S.history.filter((h) => h.pid === p.id && h.status !== "Resuelto").length;
      return `<div class="li ${p.id === hPid ? "sel" : ""}" data-hpid="${p.id}" role="button" tabindex="0"><div class="row" style="flex-wrap:nowrap"><span class="avatar" style="width:32px;height:32px;font-size:11.5px">${esc(initials(p.name))}</span><div><b>${esc(p.name)}</b><div class="sub small">${p.age} años · ${p.id}</div></div></div>${n ? `<span class="chip">${n}</span>` : ""}</div>`; };
    const filt = (arr) => arr.filter((p) => !q || p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q));
    const left = `<div class="card"><input type="search" id="hSearch" placeholder="Buscar paciente" value="${esc(hQuery)}" aria-label="Buscar paciente">
      <div class="list plist" style="margin-top:10px">${mine.length ? `<div class="eyebrow" style="margin:6px 0 4px">Mis pacientes</div>${filt(mine).map(item).join("")}<div class="eyebrow" style="margin:12px 0 4px">Otros pacientes</div>` : ""}${filt(rest).map(item).join("") || '<p class="empty">Sin resultados.</p>'}</div></div>`;
    const p = pt(hPid);
    if (!hPid) return head("Historial médico", "") + '<div class="card"><p class="empty">No hay pacientes.</p></div>';
    const canMed = can("medico", "admin");
    const banner = `<div class="card"><div class="pbanner"><span class="avatar">${esc(initials(p.name))}</span><div class="grow"><h2>${esc(p.name)}</h2>
      <div class="meta">${p.age} años · ${esc(p.doc)} · ${p.id} · Médico de cabecera: ${esc(userName(p.doctor))}</div>
      <div class="row" style="margin-top:6px">${p.allergy ? `<span class="chip bad">Alergia: ${esc(p.allergy)}</span>` : '<span class="chip">Sin alergias conocidas</span>'}${(p.chronic || []).map((c) => `<span class="chip vio">${esc(c)}</span>`).join("")}</div></div>
      ${canMed ? `<div class="row"><button class="btn sm" type="button" data-hnew="${p.id}">${ICONS.plus} Problema</button><button class="btn sm" type="button" data-repnew="${p.id}">${ICONS.plus} Informe</button><button class="btn sm" type="button" data-refnew="${p.id}">${ICONS.route} Derivar</button>${(S.me.role === "admin" || p.doctor === S.me.id) && can("medico", "admin") ? `<button class="btn sm" type="button" data-chatto="${p.id}">${ICONS.chat} Mensaje</button>` : ""}</div>` : ""}</div></div>`;
    const TABS = [["resumen", "Resumen"], ["problemas", "Problemas de salud"], ["informes", "Informes"], ["derivaciones", "Derivaciones"], ["paciente", "Vista del paciente"]];
    const counts = { problemas: S.history.filter((h) => h.pid === p.id).length, informes: S.reports.filter((r) => r.pid === p.id).length, derivaciones: S.referrals.filter((r) => r.pid === p.id).length };
    const body = { resumen: hResumen, problemas: hProblemas, informes: hInformes, derivaciones: hDerivaciones, paciente: hVistaPaciente }[hTab](p);
    return head("Historial médico", "Problemas de salud, evolución, informes y derivaciones", prc("EXP-ÚNICO", "Ley del SNIS art. 26 · Expediente único"))
      + `<div class="ws3">${left}<div class="grid" style="gap:14px">${banner}<div><div class="tabs" role="tablist">${TABS.map(([k, t]) => `<button role="tab" type="button" aria-selected="${hTab === k}" data-htab="${k}">${t}${counts[k] ? ` <span class="sub">(${counts[k]})</span>` : ""}</button>`).join("")}</div>${body}</div></div></div>`;
  }
  function hResumen(p) {
    const probs = S.history.filter((h) => h.pid === p.id);
    const bg = p.background || {};
    const visits = S.visits.filter((v) => v.pid === p.id && v.st === "atendido").slice(-4).reverse();
    return `<div class="ws2"><div class="grid" style="gap:14px"><div class="card"><div class="hd"><h2>Problemas de salud</h2><span class="sub small">${probs.length}</span></div>
      <div class="grid" style="gap:8px;margin-top:10px">${probs.map((h) => `<button class="problem" type="button" data-hprob="${h.id}"><div class="hd"><span class="t">${esc(h.title)}</span>${statusChip(h.status)}</div>
        <div class="row small sub" style="margin-top:4px"><span class="mono">${esc(h.code)}</span> · ${esc(h.category)} · desde ${fmtDate(h.onset)} · ${riskBadge(h.risk)}</div></button>`).join("") || '<p class="empty">Sin problemas registrados.</p>'}</div></div>
      ${(p.bp || []).length ? `<div class="card"><div class="hd"><h2>Presión arterial en casa</h2><span class="sub small">${p.bp.length} registros del portal</span></div><div style="margin-top:8px">${bpChart(p.bp)}</div></div>` : ""}</div>
      <div class="grid" style="gap:14px"><div class="card"><div class="hd"><h2>Antecedentes</h2>${can("medico", "admin") ? `<button class="btn sm" type="button" data-bgedit="${p.id}">Editar</button>` : ""}</div>
      ${[["Personales", bg.personal], ["Quirúrgicos", bg.surgical], ["Familiares", bg.family], ["Medicación habitual", bg.meds], ["Hábitos", bg.habits]].map(([k, x]) => `<div style="margin-top:10px"><div class="eyebrow">${k}</div><p style="margin-top:3px">${esc(x || "—")}</p></div>`).join("")}</div>
      <div class="card"><h2>Últimas consultas</h2><div class="list">${visits.map((v) => `<div class="li" style="display:block"><div class="hd"><b>${fmtDate(v.date)} · ${esc(v.reason)}</b><span class="mono small">${esc(v.dx || "")}</span></div><p class="sub small" style="margin-top:2px">${esc(v.note)}</p></div>`).join("") || '<p class="empty">Sin consultas cerradas.</p>'}</div></div></div></div>`;
  }
  function hProblemas(p) {
    const probs = S.history.filter((h) => h.pid === p.id);
    if (!probs.length) return `<div class="card"><p class="empty">Sin problemas registrados.</p>${can("medico", "admin") ? `<div class="row" style="justify-content:center"><button class="btn pri" type="button" data-hnew="${p.id}">${ICONS.plus} Registrar problema de salud</button></div>` : ""}</div>`;
    if (!hProb || !probs.find((h) => h.id === hProb)) hProb = probs[0].id;
    const h = probs.find((x) => x.id === hProb);
    const canMed = can("medico", "admin"), canEvo = can("medico", "enfermeria", "admin");
    const reps = S.reports.filter((r) => r.problem === h.id);
    const refs = S.referrals.filter((r) => r.problem === h.id);
    const list = `<div class="grid" style="gap:8px">${probs.map((x) => `<button class="problem" type="button" data-hprob="${x.id}" aria-pressed="${x.id === h.id}"><div class="t">${esc(x.plain || x.title)}</div><div class="row small sub" style="margin-top:4px"><span class="mono">${esc(x.code)}</span>${statusChip(x.status)}</div><div style="margin-top:6px">${riskBadge(x.risk)}</div></button>`).join("")}</div>`;
    const detail = `<div class="card"><div class="hd"><div><div class="row"><span class="chip mono">${esc(h.code || "—")}</span><span class="eyebrow">${esc(h.category)}</span></div><h2 style="margin-top:8px;font-size:17px">${esc(h.title)}</h2>
        <div class="row small sub" style="margin-top:6px">${statusChip(h.status)} ${riskBadge(h.risk)} <span>Inicio: ${fmtDate(h.onset)}</span>${h.next_control ? `<span>· Próximo control: <b style="color:var(--ink)">${fmtDate(h.next_control)}</b></span>` : ""}</div></div>
        ${canMed ? `<div class="row"><button class="btn sm" type="button" data-hedit="${h.id}">Editar</button><button class="btn sm" type="button" data-repnew="${p.id}" data-prob="${h.id}">${ICONS.plus} Informe</button><button class="btn sm pri" type="button" data-refnew="${p.id}" data-prob="${h.id}">${ICONS.route} Derivar</button></div>` : ""}</div>
      <div class="sec"><h3>Cuadro clínico</h3><p class="pre">${esc(h.clinical || "—")}</p></div>
      <div class="sec"><h3>Riesgo ${riskBadge(h.risk)}</h3><p class="pre">${esc(h.risk_detail || "—")}</p></div>
      <div class="sec"><h3>Tratamiento</h3><p class="pre">${esc(h.treatment || "—")}</p></div>
      <div class="sec"><h3>Plan y seguimiento</h3><p class="pre">${esc(h.plan || "—")}</p></div>
      <div class="sec"><h3>Evolución</h3><div class="timeline">${(h.evolution || []).slice().reverse().map((e) => `<div class="tl ${esc(e.trend)}"><div class="h"><b style="color:var(--ink)">${fmtDT(e.date)}</b> · ${esc(userName(e.author))} ${trendChip(e.trend)}</div><div class="x">${esc(e.text)}</div>${e.patient_note ? `<div class="pn">Para el paciente: ${esc(e.patient_note)}</div>` : ""}</div>`).join("") || '<p class="sub small">Sin notas de evolución.</p>'}</div>
        ${canEvo ? `<div class="card soft" style="margin-top:6px"><label for="evoT">Nueva nota de evolución</label><textarea id="evoT" placeholder="Hallazgos, respuesta al tratamiento, cambios"></textarea>
          <div class="formgrid" style="margin-top:8px"><div><label for="evoTr">Tendencia</label><select id="evoTr"><option>Mejora</option><option selected>Estable</option><option>Empeora</option></select></div>
          <div><label for="evoSt">Estado del problema</label><select id="evoSt">${["Activo", "En tratamiento", "En control", "Resuelto"].map((s) => `<option ${s === h.status ? "selected" : ""}>${s}</option>`).join("")}</select></div></div>
          <label for="evoP" style="margin-top:8px">Nota para el paciente (opcional, lenguaje sencillo)</label><input type="text" id="evoP" placeholder="Se mostrará en su portal">
          <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn pri" type="button" data-evo="${h.id}">Registrar evolución</button></div></div>` : ""}</div>
      ${reps.length ? `<div class="sec"><h3>Informes vinculados</h3><div class="reports">${reps.map(reportCard).join("")}</div></div>` : ""}
      ${refs.length ? `<div class="sec"><h3>Derivaciones</h3>${refs.map((r) => `<div class="li"><div><b>${esc(dest(r.dest).name)}</b><div class="sub small">${esc(r.specialty)} · ${fmtDate(r.sent)}</div></div><span class="chip acc">${esc(r.status)}</span></div>`).join("")}</div>` : ""}
      <div class="sec"><h3>Lo que ve el paciente</h3><div class="note"><p><b>Qué tiene:</b> ${esc(h.patient_summary || "—")}</p><p style="margin-top:6px"><b>Tratamiento:</b> ${esc(h.patient_treatment || "—")}</p>${h.patient_alerts ? `<p style="margin-top:6px"><b>Signos de alarma:</b> ${esc(h.patient_alerts)}</p>` : ""}</div></div></div>`;
    return `<div class="ws3" style="grid-template-columns:240px minmax(0,1fr)">${list}${detail}</div>`;
  }
  function reportCard(r) {
    const p = pt(r.pid);
    return `<div class="report"><div class="hd"><div><div class="row"><span class="chip ${r.type === "Radiografía" ? "vio" : "acc"}">${esc(r.type)}</span><b>${esc(r.title)}</b></div>
      <div class="sub small" style="margin-top:3px">${fmtDT(r.date)} · ${esc(userName(r.author))} · ${esc(r.id)}</div></div>
      <div class="row">${r.shared ? '<span class="chip ok">Visible para el paciente</span>' : '<span class="chip">Solo personal clínico</span>'}${can("medico", "admin") ? `<button class="btn sm" type="button" data-share="${r.id}">${r.shared ? "Dejar de compartir" : "Compartir con el paciente"}</button>` : ""}</div></div>
      ${r.findings ? `<p class="pre small" style="margin-top:8px"><b>Hallazgos:</b> ${esc(r.findings)}</p>` : ""}${r.conclusion ? `<p class="small" style="margin-top:4px"><b>Conclusión:</b> ${esc(r.conclusion)}</p>` : ""}
      ${r.chart === "bp" ? `<div style="margin-top:8px">${bpChart(p.bp)}</div>` : ""}
      ${(r.files || []).length ? `<div class="thumbs">${r.files.map((f) => thumb(S.files, f)).join("")}</div>` : ""}</div>`;
  }
  function hInformes(p) {
    const reps = S.reports.filter((r) => r.pid === p.id).slice().reverse();
    return `<div class="hd" style="margin-bottom:10px"><p class="sub small">Texto, imágenes (radiografía, ecografía) y gráficos. Puede compartir cada informe con el paciente.</p>${can("medico", "admin") ? `<button class="btn pri sm" type="button" data-repnew="${p.id}">${ICONS.plus} Nuevo informe</button>` : ""}</div>
      <div class="reports">${reps.map(reportCard).join("") || '<div class="card"><p class="empty">Sin informes.</p></div>'}</div>`;
  }
  function hDerivaciones(p) {
    const refs = S.referrals.filter((r) => r.pid === p.id).slice().reverse();
    const card = (r) => { const d = dest(r.dest), i = REF_STATES.indexOf(r.status), next = REF_STATES[i + 1];
      return `<div class="card"><div class="hd"><div><div class="row"><span class="chip mono">${esc(r.id)}</span><span class="chip ${r.priority === "Urgente" ? "bad" : r.priority === "Preferente" ? "warn" : ""}">${esc(r.priority)}</span></div>
        <h2 style="margin-top:8px">${esc(d.name)}</h2><div class="sub small">${esc(r.specialty)} · enviada ${fmtDT(r.sent)} por ${esc(userName(r.by))} · ${esc(d.channel || "")}</div></div>
        <div class="row"><button class="btn sm" type="button" data-refprint="${r.id}">${ICONS.print} Hoja de derivación</button>${next && can("medico", "admin") ? `<button class="btn sm pri" type="button" data-refstep="${r.id}">${next === "Atendida" ? "Registrar contrarreferencia" : "Marcar: " + next.toLowerCase()}</button>` : ""}</div></div>
        ${refStepper(r.status)}${r.appt ? `<p class="small" style="margin-top:6px">Cita en el destino: <b>${fmtDate(r.appt, { weekday: "long", day: "numeric", month: "long" })}</b></p>` : ""}
        <div class="f2" style="margin-top:10px"><div><div class="eyebrow">Motivo</div><p style="margin-top:3px">${esc(r.reason)}</p></div><div><div class="eyebrow">Pregunta al especialista</div><p style="margin-top:3px">${esc(r.question || "—")}</p></div></div>
        <div style="margin-top:10px"><div class="eyebrow">Resumen clínico enviado</div><p class="pre small" style="margin-top:3px">${esc(r.summary)}</p></div>
        ${(r.reports || []).length ? `<div style="margin-top:10px"><div class="eyebrow">Informes adjuntos</div><div class="row" style="margin-top:6px">${r.reports.map((id) => { const x = S.reports.find((y) => y.id === id); return x ? `<span class="chip acc">${esc(x.id)} · ${esc(x.title)}</span>` : ""; }).join("")}</div></div>` : ""}
        ${r.reply ? `<div class="rule ok" style="margin-top:12px"><b>Contrarreferencia:</b> ${esc(r.reply)}</div>` : ""}<p class="sub small" style="margin-top:10px">Código de acceso para el destino: <span class="mono">${esc(r.code)}</span> · Autorización del paciente registrada.</p></div>`; };
    return `<div class="hd" style="margin-bottom:10px"><p class="sub small">Reenvío de informes del médico de cabecera a un destino sanitario, con seguimiento hasta la contrarreferencia.</p>${can("medico", "admin") ? `<button class="btn pri sm" type="button" data-refnew="${p.id}">${ICONS.route} Nueva derivación</button>` : ""}</div>
      <div class="grid">${refs.map(card).join("") || '<div class="card"><p class="empty">Sin derivaciones.</p></div>'}</div>`;
  }
  function hVistaPaciente(p) {
    const probs = S.history.filter((h) => h.pid === p.id);
    const reps = S.reports.filter((r) => r.pid === p.id && r.shared);
    return `<div class="rule info" style="margin-bottom:12px">Así ve el paciente su historial en el portal: lenguaje sencillo, su tratamiento, señales de alarma, la evolución que usted marcó para él y los informes compartidos.</div><div class="health" style="max-width:760px">${healthCards(probs, reps, S.files, p, userName(p.doctor))}</div>`;
  }

  // formularios del historial
  function probForm(pid, id) {
    const h = S.history.find((x) => x.id === id) || { risk: "Bajo", status: "Activo", category: "Medicina general", onset: S.now.date };
    edit = { kind: "prob", id, pid };
    modal(`<h2>${id ? "Editar problema de salud" : "Nuevo problema de salud"} · ${esc(pt(pid).name)}</h2>
      <div class="formgrid" style="margin-top:12px"><div><label for="hCode">Código CIE-10</label><input type="text" id="hCode" list="cieList" value="${esc(h.code || "")}"><datalist id="cieList">${S.cie.map((c) => `<option value="${c.code}">${esc(c.name)}</option>`).join("")}</datalist></div>
      <div><label for="hCat">Área</label><input type="text" id="hCat" value="${esc(h.category || "")}" list="catList"><datalist id="catList">${["Medicina general", "Traumatología", "Cardiovascular", "Endocrinología", "Respiratorio", "Digestivo", "Pediatría", "Salud mental"].map((x) => `<option>${x}</option>`).join("")}</datalist></div>
      <div><label for="hOn">Fecha de inicio</label><input type="date" id="hOn" value="${esc((h.onset || "").slice(0, 10))}"></div>
      <div><label for="hSt">Estado</label><select id="hSt">${["Activo", "En tratamiento", "En control", "Resuelto"].map((s) => `<option ${s === h.status ? "selected" : ""}>${s}</option>`).join("")}</select></div>
      <div><label for="hRisk">Riesgo</label><select id="hRisk">${["Bajo", "Moderado", "Alto"].map((s) => `<option ${s === h.risk ? "selected" : ""}>${s}</option>`).join("")}</select></div>
      <div><label for="hNext">Próximo control</label><input type="date" id="hNext" value="${esc(h.next_control || "")}"></div></div>
      <label for="hTitle" style="margin-top:10px">Diagnóstico (texto clínico)</label><input type="text" id="hTitle" value="${esc(h.title || "")}">
      <label for="hClin" style="margin-top:10px">Cuadro clínico (mecanismo, exploración, clasificación)</label><textarea id="hClin">${esc(h.clinical || "")}</textarea>
      <label for="hRiskD" style="margin-top:10px">Riesgo y posibles complicaciones</label><textarea id="hRiskD">${esc(h.risk_detail || "")}</textarea>
      <label for="hTx" style="margin-top:10px">Tratamiento</label><textarea id="hTx">${esc(h.treatment || "")}</textarea>
      <label for="hPlan" style="margin-top:10px">Plan y seguimiento</label><textarea id="hPlan" style="min-height:64px">${esc(h.plan || "")}</textarea>
      <div class="card soft" style="margin-top:12px"><h3>Para el paciente (lenguaje sencillo)</h3>
      <label for="hPlain" style="margin-top:8px">Nombre del problema</label><input type="text" id="hPlain" value="${esc(h.plain || "")}" placeholder="Ej. Fractura de muñeca izquierda">
      <label for="hPS" style="margin-top:8px">Qué tiene</label><textarea id="hPS" style="min-height:60px">${esc(h.patient_summary || "")}</textarea>
      <label for="hPT" style="margin-top:8px">Su tratamiento</label><textarea id="hPT" style="min-height:60px">${esc(h.patient_treatment || "")}</textarea>
      <label for="hPA" style="margin-top:8px">Signos de alarma</label><textarea id="hPA" style="min-height:50px">${esc(h.patient_alerts || "")}</textarea></div>${foot("probSave")}`, { wide: true });
  }
  function repForm(pid, prob) {
    pend = []; edit = { kind: "rep", pid };
    const p = pt(pid), probs = S.history.filter((h) => h.pid === pid);
    modal(`<h2>Nuevo informe · ${esc(p.name)}</h2><div class="formgrid" style="margin-top:12px">
      <div><label for="rType">Tipo</label><select id="rType">${["Radiografía", "Ecografía", "Laboratorio", "Informe clínico", "Gráfico de evolución", "Otro"].map((t) => `<option>${t}</option>`).join("")}</select></div>
      <div><label for="rProb">Problema de salud</label><select id="rProb"><option value="">— Ninguno —</option>${probs.map((h) => `<option value="${h.id}" ${h.id === prob ? "selected" : ""}>${esc(h.code)} · ${esc(h.plain || h.title)}</option>`).join("")}</select></div></div>
      <label for="rTitle" style="margin-top:10px">Título</label><input type="text" id="rTitle" placeholder="Ej. Radiografía de muñeca izquierda AP y lateral">
      <label for="rFind" style="margin-top:10px">Hallazgos</label><textarea id="rFind"></textarea>
      <label for="rConc" style="margin-top:10px">Conclusión</label><textarea id="rConc" style="min-height:60px"></textarea>
      <label for="rPat" style="margin-top:10px">Explicación para el paciente (si lo comparte)</label><textarea id="rPat" style="min-height:56px"></textarea>
      <div style="margin-top:10px"><label>Imágenes o documentos (radiografía, ecografía, PDF)</label><div class="row"><label class="btn sm" for="rFiles" style="margin:0">${ICONS.clip} Adjuntar</label><input type="file" id="rFiles" accept="application/pdf,image/png,image/jpeg,image/gif" multiple hidden><span class="sub small">PDF, GIF, PNG o JPG · máx. ${F5.kb(Api.maxFile())} c/u</span></div><div class="pending" id="pendList" style="margin-top:8px"></div></div>
      ${(p.bp || []).length > 1 ? '<label class="check" style="margin-top:10px"><input type="checkbox" id="rChart"> Incluir gráfico de presión arterial domiciliaria</label>' : ""}
      <label class="check" style="margin-top:8px"><input type="checkbox" id="rShare"> Compartir con el paciente en su portal</label>${foot("repSave", "Guardar informe")}`, { wide: true });
  }
  function refForm(pid, prob) {
    edit = { kind: "ref", pid };
    const p = pt(pid), probs = S.history.filter((h) => h.pid === pid), reps = S.reports.filter((r) => r.pid === pid);
    const h = probs.find((x) => x.id === prob) || probs[0];
    const dests = S.destinations.filter((d) => d.active);
    const pre = h ? `${p.name}, ${p.age} años${p.allergy ? ", alergia a " + p.allergy : ""}. ${h.title}.\n${(h.clinical || "").split("\n")[0]}\nTratamiento actual: ${(h.treatment || "").split("\n")[0]}` : `${p.name}, ${p.age} años.`;
    modal(`<h2>Derivar a un destino sanitario · ${esc(p.name)}</h2><div class="formgrid" style="margin-top:12px">
      <div><label for="fDest">Destino</label><select id="fDest">${dests.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select></div>
      <div><label for="fSpec">Especialidad</label><select id="fSpec"></select></div>
      <div><label for="fPrio">Prioridad</label><select id="fPrio"><option>Rutina</option><option>Preferente</option><option>Urgente</option></select></div>
      <div><label for="fProb">Problema de salud</label><select id="fProb"><option value="">— Ninguno —</option>${probs.map((x) => `<option value="${x.id}" ${h && x.id === h.id ? "selected" : ""}>${esc(x.code)} · ${esc(x.plain || x.title)}</option>`).join("")}</select></div></div>
      <p class="sub small" id="fChan" style="margin-top:6px"></p>
      <label for="fReason" style="margin-top:10px">Motivo de la derivación</label><input type="text" id="fReason" value="${h && h.code === "S52.5" ? "Valoración para retiro de inmovilización y plan de fisioterapia" : ""}">
      <label for="fSum" style="margin-top:10px">Resumen clínico</label><textarea id="fSum">${esc(pre)}</textarea>
      <label for="fQ" style="margin-top:10px">Pregunta al especialista</label><input type="text" id="fQ">
      <div style="margin-top:12px"><label>Informes que se reenvían</label>${reps.length ? `<div class="grid" style="gap:6px">${reps.map((r) => `<label class="check"><input type="checkbox" name="fRep" value="${r.id}" ${h && r.problem === h.id ? "checked" : ""}> ${esc(r.id)} · ${esc(r.title)} <span class="sub small">(${esc(r.type)}${(r.files || []).length ? ", " + r.files.length + " archivo(s)" : ""})</span></label>`).join("")}</div>` : '<p class="sub small">El paciente no tiene informes.</p>'}</div>
      <label class="check" style="margin-top:12px"><input type="checkbox" id="fCons"> El paciente autorizó compartir su información con el destino (Ley de Protección de Datos Personales)</label>
      ${foot("refSave", "Enviar derivación")}`, { wide: true });
    fillSpecs();
  }
  function fillSpecs() {
    const d = dest(val("fDest")), s = $("#fSpec"); if (!s) return;
    s.innerHTML = (d.specialties || []).map((x) => `<option>${esc(x)}</option>`).join("");
    $("#fChan").textContent = `Canal: ${d.channel || "—"}${d.contact ? " · " + d.contact : ""} · ${d.kind || ""}`;
  }
  function refPrint(id) {
    const r = S.referrals.find((x) => x.id === id), p = pt(r.pid), d = dest(r.dest);
    modal(`<div class="printable"><div class="hd"><img src="logo.png" alt="Firmit5" style="height:28px"><div style="text-align:right"><b>Hoja de derivación ${esc(r.id)}</b><div class="sub small">${fmtDT(r.sent)} · prioridad ${esc(r.priority.toLowerCase())}</div></div></div>
      <hr style="border:0;border-top:1px solid var(--line);margin:12px 0">
      <div class="f2"><div><div class="eyebrow">Origen</div><p><b>${esc(S.config.center)}</b><br>${esc(S.config.address)}<br>Médico de cabecera: ${esc(userName(r.by))}</p></div>
      <div><div class="eyebrow">Destino</div><p><b>${esc(d.name)}</b><br>${esc(r.specialty)}<br>${esc(d.channel || "")}${d.contact ? " · " + esc(d.contact) : ""}</p></div></div>
      <div style="margin-top:12px"><div class="eyebrow">Paciente</div><p><b>${esc(p.name)}</b> · ${p.age} años · ${esc(p.doc)}${p.allergy ? ` · <b style="color:var(--bad)">Alergia: ${esc(p.allergy)}</b>` : ""}</p></div>
      <div style="margin-top:12px"><div class="eyebrow">Motivo</div><p>${esc(r.reason)}</p></div>
      <div style="margin-top:12px"><div class="eyebrow">Resumen clínico</div><p class="pre">${esc(r.summary)}</p></div>
      ${r.question ? `<div style="margin-top:12px"><div class="eyebrow">Pregunta al especialista</div><p>${esc(r.question)}</p></div>` : ""}
      ${(r.reports || []).length ? `<div style="margin-top:12px"><div class="eyebrow">Informes adjuntos</div><ul style="margin:4px 0 0;padding-left:18px">${r.reports.map((id2) => { const x = S.reports.find((y) => y.id === id2); return x ? `<li>${esc(x.id)} · ${esc(x.title)} (${fmtDate(x.date)})${x.conclusion ? ` — ${esc(x.conclusion)}` : ""}</li>` : ""; }).join("")}</ul></div>` : ""}
      <div style="margin-top:12px" class="note">Código de acceso a los informes digitales: <span class="mono">${esc(r.code)}</span>. Autorización del paciente para compartir datos registrada. Se solicita contrarreferencia al médico de cabecera.</div>
      <div class="f2" style="margin-top:28px"><div style="border-top:1px solid var(--ink2);padding-top:4px" class="small">Firma y sello del médico</div><div style="border-top:1px solid var(--ink2);padding-top:4px" class="small">Recibido por (destino)</div></div></div>
      <div class="mfoot noprint"><button class="btn" type="button" data-close>Cerrar</button><button class="btn pri" type="button" id="doPrint">${ICONS.print} Imprimir</button></div>`, { wide: true });
  }
  function refStep(id) {
    const r = S.referrals.find((x) => x.id === id), next = REF_STATES[REF_STATES.indexOf(r.status) + 1];
    edit = { kind: "refstep", id, next };
    if (next === "Recibida") return act("ref_update", { id, status: next });
    modal(`<h2>${next === "Atendida" ? "Contrarreferencia" : "Cita asignada"} · ${esc(r.id)}</h2><p class="sub">${esc(dest(r.dest).name)} · ${esc(pt(r.pid).name)}</p>
      ${next === "Cita asignada" ? `<label for="fAppt" style="margin-top:12px">Fecha de la cita en el destino</label><input type="date" id="fAppt" value="${S.days[2] ? S.days[2].date : S.now.date}">`
        : `<label for="fReply" style="margin-top:12px">Respuesta del destino (contrarreferencia)</label><textarea id="fReply" placeholder="Diagnóstico, conducta y recomendaciones para el médico de cabecera"></textarea>`}${foot("refStepSave")}`);
  }

  // ================================================================ mensajes
  function vMensajes() {
    const mine = S.patients.filter((p) => S.me.role === "admin" || p.doctor === S.me.id);
    const last = (pid) => S.messages.filter((m) => m.pid === pid).slice(-1)[0];
    const unread = (pid) => S.messages.filter((m) => m.pid === pid && m.role === "paciente" && !(m.read || []).includes(S.me.id)).length;
    const threads = mine.slice().sort((a, b) => ((last(b.id) || {}).at || "").localeCompare((last(a.id) || {}).at || ""));
    if (!chatPid || !threads.find((p) => p.id === chatPid)) chatPid = (threads[0] || {}).id;
    const p = pt(chatPid);
    const msgs = S.messages.filter((m) => m.pid === chatPid);
    let lastDay = "";
    const body = msgs.map((m) => { const mineMsg = m.role !== "paciente"; const d = dayKey(m.at); const sep = d !== lastDay ? `<div class="daysep">${fmtDate(d, { weekday: "long", day: "numeric", month: "long" })}</div>` : ""; lastDay = d;
      const atts = (m.files || []).map((fid) => { const f = S.files.find((x) => x.id === fid); if (!f) return ""; return f.mime.startsWith("image/") ? `<button class="thumb" type="button" data-file="${f.id}" style="width:auto;height:auto;max-width:220px;background:#fff"><img class="gif" data-src-file="${f.id}" alt="${esc(f.name)}" style="max-height:200px;width:auto"></button>` : attChip(S.files, fid); }).join("");
      return `${sep}<div class="msg ${mineMsg ? "me" : ""}">${m.text ? `<div class="bub">${esc(m.text)}</div>` : ""}${atts ? `<div class="atts">${atts}</div>` : ""}<div class="meta">${esc(m.name)} · ${fmtTime(m.at)}${mineMsg && (m.read || []).length > 1 ? " · leído" : ""}</div></div>`; }).join("") || '<p class="empty">Sin mensajes. Escriba el primero.</p>';
    const list = threads.map((x) => { const l = last(x.id), n = unread(x.id);
      return `<button class="thread" type="button" data-chat="${x.id}" aria-current="${x.id === chatPid}"><span class="avatar">${esc(initials(x.name))}</span><div class="grow" style="min-width:0"><div class="hd"><b>${esc(x.name)}</b><span class="sub small">${l ? fmtDate(l.at, { day: "numeric", month: "short" }) : ""}</span></div><div class="row" style="flex-wrap:nowrap"><span class="pv grow">${l ? esc((l.role === "paciente" ? "" : "Usted: ") + (l.text || "Adjunto")) : "Sin mensajes"}</span>${n ? `<span class="badge">${n}</span>` : ""}</div></div></button>`; }).join("") || '<p class="empty">Sin pacientes asignados.</p>';
    return head("Mensajes", "Canal médico–paciente con adjuntos (PDF, GIF, imágenes)", prc("PRC-COM-01", "Comunicación asíncrona no urgente, registrada en el expediente"))
      + `<div class="chat"><div class="threads">${list}</div><div class="conv">${chatPid ? `<div class="head"><span class="avatar">${esc(initials(p.name))}</span><div class="grow"><b>${esc(p.name)}</b><div class="sub small">${p.id} · ${p.age} años${p.allergy ? " · alergia: " + esc(p.allergy) : ""}</div></div><button class="btn sm" type="button" data-hist="${p.id}">${ICONS.file} Historial</button></div>
      <div class="msgs">${body}</div><div class="compose"><div class="pending" id="pendList">${pend.map(pendingChip).join("")}</div>
      <div class="row" style="flex-wrap:nowrap"><label class="btn" for="mFiles" title="Adjuntar" style="margin:0" aria-label="Adjuntar">${ICONS.clip}</label><input type="file" id="mFiles" accept="application/pdf,image/png,image/jpeg,image/gif" multiple hidden>
      <textarea id="mText" placeholder="Escriba un mensaje" aria-label="Mensaje"></textarea><button class="btn pri" type="button" data-send="${chatPid}">${ICONS.send} Enviar</button></div>
      <p class="sub small">Canal para consultas no urgentes. Ante una emergencia, el paciente debe acudir a urgencias o llamar al 911.</p></div>` : '<p class="empty">Seleccione una conversación.</p>'}</div></div>`;
  }

  // ================================================================ dirección
  function vDireccion() {
    const k = S.kpis;
    const tiles = [[k.week.toLocaleString("es-SV"), "Consultas esta semana", Math.round(k.occupancy * 100) + "% de ocupación"], [money(k.collected), "Cobrado hoy (con IVA)", "DTE emitidos: " + k.dte],
      [String(k.patients), "Pacientes inscritos", "Médicos activos: " + S.users.filter((u) => u.role === "medico" && u.active).length], [String(k.open_referrals), "Derivaciones abiertas", "Hasta la contrarreferencia"],
      [String(k.pending_notif), "Fichas VIGEPES pendientes", "Plazo 24 h"], [String(k.open_claims + k.open_requests), "Quejas y solicitudes abiertas", "Con plazo legal"]];
    const C = [["Reporte epidemiológico semanal (VIGEPES)", "Viernes", "Médico referente", k.pending_notif ? "warn" : "ok", k.pending_notif ? k.pending_notif + " ficha(s) por enviar" : "Al día"],
      ["Solicitudes sobre datos personales", "20 días hábiles", "Delegado de datos", k.open_requests ? "warn" : "ok", k.open_requests ? k.open_requests + " abierta(s)" : "Sin solicitudes"],
      ["Quejas con respuesta escrita", "5 días hábiles", "Dirección médica", k.open_claims ? "warn" : "ok", k.open_claims + " abierta(s)"],
      ["Derivaciones sin contrarreferencia", "Seguimiento semanal", "Médicos de cabecera", k.open_referrals ? "warn" : "ok", k.open_referrals + " abierta(s)"],
      ["Reporte de desechos bioinfecciosos", "Trimestral", "Coord. de enfermería", "ok", "Entregas documentadas: 100%"], ["Auditoría de expedientes", "Trimestral", "Comité de expediente", "ok", "Último trimestre: 96% conformes"],
      ["Programa de prevención de riesgos", "Anual", "Responsable de SSO", "ok", "Vigente"], ["Licencia y anualidad del CSSP", "Anual", "Dirección médica", "ok", "Vigente"]];
    return head("Dirección del centro y red", esc(S.config.center), '<span class="chip ok"><span class="dot"></span>Autorización CSSP vigente</span>')
      + `<div class="kpis">${tiles.map((x, i) => `<div class="card kpi ${i === 0 ? "hl" : ""}"><div class="n">${x[0]}</div><div class="l">${x[1]}</div><div class="s">${x[2]}</div></div>`).join("")}</div>
      <div class="ws2" style="margin-top:16px"><div class="card"><div class="hd"><h2>Calendario de cumplimiento</h2>${prc("04.01 · 04.04", "Calendario de obligaciones y plazos normativos")}</div><div class="scroll"><table><tr><th>Obligación</th><th>Plazo</th><th>Responsable</th><th>Estado</th></tr>${C.map((c) => `<tr><td>${c[0]}</td><td>${c[1]}</td><td>${c[2]}</td><td><span class="chip ${c[3]}">${c[4]}</span></td></tr>`).join("")}</table></div></div>
      <div class="card"><h2>Consultas por semana</h2><p class="sub small" style="margin:2px 0 8px">Meta: ${Math.round(S.config.occupancy_goal * 100)}% de ${S.config.weekly_capacity.toLocaleString("es-SV")} consultas por semana.</p><svg class="spark" id="trend" viewBox="0 0 400 150" role="img" aria-label="Consultas semanales" style="height:170px"></svg></div></div>
      <div class="card" style="margin-top:16px"><div class="hd"><h2>Red de centros</h2><span class="sub small">Coincidencia 1:1 = procesos del Playbook digitalizados</span></div><div class="netmap" style="margin-top:10px">
      ${S.network.map((n) => `<div class="center"><span class="stripe" style="background:${n.tone === "ok" ? "var(--ok)" : n.tone === "warn" ? "var(--warn)" : "var(--grad)"}"></span><h3>${esc(n.name)}</h3><div class="sub small" style="margin:2px 0 8px">${esc(n.status)} · ${esc(n.detail)}</div><div class="hd small"><span>Coincidencia 1:1</span><b>${n.match}%</b></div><div class="bar-h"><span style="width:${n.match}%"></span></div></div>`).join("")}</div></div>`;
  }
  function drawTrend() {
    const svg = $("#trend"); if (!svg) return;
    const wk = S.kpis.week, data = S.week_cons.concat([wk]), W = 400, H = 150, P = 26, max = Math.max(S.config.weekly_capacity * 0.85, ...data);
    const x = (i) => P + (i * (W - 2 * P)) / (data.length - 1), y = (v) => H - 20 - (v / max) * (H - 38), goalV = S.config.weekly_capacity * S.config.occupancy_goal, goal = y(goalV);
    const pts = data.map((v, i) => x(i) + "," + y(v)).join(" ");
    svg.innerHTML = `<defs><linearGradient id="g1" x1="0" x2="1"><stop offset="0" stop-color="#096ff8"/><stop offset="1" stop-color="#b620d7"/></linearGradient></defs>
      <line x1="${P}" x2="${W - P}" y1="${goal}" y2="${goal}" stroke="#98a1b8" stroke-dasharray="4 4"/><text x="${W - P}" y="${goal - 5}" text-anchor="end" font-size="11" fill="#6a7591">Meta ${Math.round(goalV).toLocaleString("es-SV")}</text>
      <line x1="${P}" x2="${W - P}" y1="${H - 20}" y2="${H - 20}" stroke="#e6e9f1"/><polygon points="${x(0)},${H - 20} ${pts} ${x(data.length - 1)},${H - 20}" fill="url(#g1)" opacity=".1"/>
      <polyline points="${pts}" fill="none" stroke="url(#g1)" stroke-width="2.5"/><circle cx="${x(data.length - 1)}" cy="${y(wk)}" r="4.5" fill="#b620d7"/>
      <text x="${x(data.length - 1) - 8}" y="${y(wk) - 9}" text-anchor="end" font-size="12" font-weight="600" fill="#0c1a37">${wk}</text>
      ${data.map((v, i) => `<text x="${x(i)}" y="${H - 4}" text-anchor="middle" font-size="10" fill="#98a1b8">S${i + 1}</text>`).join("")}`;
  }

  // ================================================================ administración
  const ATABS = [["centro", "Centro"], ["usuarios", "Usuarios"], ["pacientes", "Pacientes y accesos"], ["consultorios", "Consultorios"], ["servicios", "Servicios y precios"], ["cie", "Diagnósticos"], ["medicamentos", "Medicamentos"], ["destinos", "Destinos sanitarios"], ["bitacora", "Bitácora"], ["datos", "Datos"]];
  const yes = (b) => (b ? '<span class="chip ok">Sí</span>' : '<span class="chip">No</span>');
  const accessOf = (pid) => S.users.find((x) => x.role === "paciente" && x.patient === pid);
  function vAdmin() {
    const c = S.config;
    let h = "";
    if (atab === "centro") {
      h = `<form class="card" id="fCfg"><h2>Datos del centro</h2><div class="formgrid" style="margin-top:12px">
        <div><label for="cCenter">Nombre del centro</label><input type="text" id="cCenter" value="${esc(c.center)}"></div>
        <div><label for="cAddr">Dirección</label><input type="text" id="cAddr" value="${esc(c.address)}"></div>
        <div><label for="cOpen">Hora de apertura</label><input type="time" id="cOpen" value="${esc(c.open)}"></div>
        <div><label for="cClose">Hora de cierre</label><input type="time" id="cClose" value="${esc(c.close)}"></div>
        <div><label for="cSlot">Duración de la consulta (min)</label><input type="number" id="cSlot" min="5" value="${c.slot_minutes}"></div>
        <div><label for="cCap">Capacidad semanal (consultas)</label><input type="number" id="cCap" min="1" value="${c.weekly_capacity}"></div>
        <div><label for="cGoal">Meta de ocupación (%)</label><input type="number" id="cGoal" min="1" max="100" value="${Math.round(c.occupancy_goal * 100)}"></div>
        <div><label for="cIva">Tasa de IVA (%)</label><input type="number" id="cIva" min="0" max="30" step="0.5" value="${Math.round(c.iva_rate * 1000) / 10}"></div>
        <label class="check"><input type="checkbox" id="cSat" ${(c.workdays || []).includes(5) ? "checked" : ""}> Atiende los sábados</label>
        <label class="check"><input type="checkbox" id="cIvaInc" ${c.iva_included ? "checked" : ""}> Los precios incluyen IVA</label></div>
        <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn pri" type="submit">Guardar configuración</button></div></form>`;
    } else if (atab === "usuarios") {
      h = `<div class="card"><div class="hd"><h2>Usuarios del personal</h2><button class="btn pri sm" type="button" data-adm="user-new">${ICONS.plus} Nuevo usuario</button></div><div class="scroll"><table style="margin-top:8px"><tr><th>Usuario</th><th>Nombre</th><th>Perfil</th><th>Consultorio</th><th>Estado</th><th></th></tr>
        ${S.users.filter((u) => u.role !== "paciente").map((u) => `<tr><td class="mono">${esc(u.username)}</td><td>${esc(u.name)}</td><td>${esc(S.roles[u.role])}</td><td>${u.room ? esc((S.rooms.find((r) => r.id === u.room) || {}).name || "") : ""}</td><td>${u.active ? '<span class="chip ok">Activo</span>' : '<span class="chip bad">Inactivo</span>'}</td>
        <td class="row"><button class="btn sm" type="button" data-adm="user-edit" data-id="${u.id}">Editar</button><button class="btn sm" type="button" data-adm="user-pw" data-id="${u.id}">Contraseña</button>${u.id !== S.me.id ? `<button class="btn sm ghost" type="button" data-adm="user-toggle" data-id="${u.id}">${u.active ? "Desactivar" : "Activar"}</button>` : ""}</td></tr>`).join("")}</table></div>
        <p class="sub small" style="margin-top:8px">Las cuentas de pacientes se gestionan en «Pacientes y accesos».</p></div>`;
    } else if (atab === "pacientes") {
      h = `<div class="card"><div class="hd"><h2>Pacientes y acceso al portal</h2><a class="btn sm" href="paciente/" target="_blank" rel="noopener">${ICONS.share} Abrir portal del paciente</a></div><div class="scroll"><table style="margin-top:8px"><tr><th>Código</th><th>Nombre</th><th>Edad</th><th>Alergia</th><th>Médico</th><th>Acceso al portal</th><th></th></tr>
        ${S.patients.map((p) => { const a = accessOf(p.id); return `<tr><td class="mono">${p.id}</td><td>${esc(p.name)}</td><td>${p.age}</td><td>${esc(p.allergy || "—")}</td><td>${esc(userName(p.doctor))}</td><td>${a ? `<span class="mono">${esc(a.username)}</span> ${a.active ? '<span class="chip ok">Activo</span>' : '<span class="chip bad">Inactivo</span>'}` : '<span class="sub">Sin acceso</span>'}</td>
        <td class="row"><button class="btn sm" type="button" data-adm="pat-edit" data-id="${p.id}">Editar</button>${a ? `<button class="btn sm" type="button" data-adm="user-pw" data-id="${a.id}">Contraseña</button><button class="btn sm ghost" type="button" data-adm="user-toggle" data-id="${a.id}">${a.active ? "Bloquear acceso" : "Activar acceso"}</button>` : `<button class="btn sm" type="button" data-adm="pat-access" data-id="${p.id}">Crear acceso</button>`}</td></tr>`; }).join("")}</table></div>
        <p class="sub small" style="margin-top:8px">Cada paciente entra al portal con su propio usuario y solo ve sus datos. Los pacientes nuevos se inscriben en Recepción, con su consentimiento.</p></div>`;
    } else if (atab === "consultorios") {
      h = `<div class="card"><div class="hd"><h2>Consultorios</h2><button class="btn pri sm" type="button" data-adm="room-new">${ICONS.plus} Nuevo consultorio</button></div><table style="margin-top:8px"><tr><th>Código</th><th>Nombre</th><th>Médico responsable</th><th>Activo</th><th></th></tr>
        ${S.rooms.map((r) => `<tr><td class="mono">${r.id}</td><td>${esc(r.name)}</td><td>${esc(r.doctor ? userName(r.doctor) : "—")}</td><td>${yes(r.active)}</td><td><button class="btn sm" type="button" data-adm="room-edit" data-id="${r.id}">Editar</button></td></tr>`).join("")}</table></div>`;
    } else if (atab === "servicios") {
      h = `<div class="card"><div class="hd"><h2>Servicios y precios</h2><button class="btn pri sm" type="button" data-adm="svc-new">${ICONS.plus} Nuevo servicio</button></div><table style="margin-top:8px"><tr><th>Servicio</th><th class="num">Precio</th><th class="num">Con IVA</th><th>Procedimiento</th><th>Activo</th><th></th></tr>
        ${S.services.map((s) => `<tr><td>${esc(s.name)}</td><td class="num">${money(s.price)}</td><td class="num">${money(priceParts(s.price)[2])}</td><td>${yes(s.procedure)}</td><td>${yes(s.active)}</td><td><button class="btn sm" type="button" data-adm="svc-edit" data-id="${s.id}">Editar</button></td></tr>`).join("")}</table>
        <p class="note" style="margin-top:10px">El precio se informa al paciente antes de confirmar la cita. ${c.iva_included ? "Los precios incluyen IVA." : "El IVA se agrega al cobrar."} Un procedimiento exige consentimiento escrito antes de cerrar la consulta.</p></div>`;
    } else if (atab === "cie") {
      h = `<div class="card"><div class="hd"><h2>Diagnósticos CIE-10</h2><button class="btn pri sm" type="button" data-adm="cie-new">${ICONS.plus} Nuevo diagnóstico</button></div><table style="margin-top:8px"><tr><th>Código</th><th>Descripción</th><th>Notificación obligatoria</th><th></th></tr>
        ${S.cie.map((x) => `<tr><td class="mono">${esc(x.code)}</td><td>${esc(x.name)}</td><td>${yes(x.notifiable)}</td><td><button class="btn sm" type="button" data-adm="cie-edit" data-id="${esc(x.code)}">Editar</button></td></tr>`).join("")}</table></div>`;
    } else if (atab === "medicamentos") {
      h = `<div class="card"><div class="hd"><h2>Medicamentos</h2><button class="btn pri sm" type="button" data-adm="drug-new">${ICONS.plus} Nuevo medicamento</button></div><table style="margin-top:8px"><tr><th>Indicación</th><th>Grupo de alergia</th><th></th></tr>
        ${S.drugs.map((d) => `<tr><td>${esc(d.name)}</td><td>${esc(d.group || "—")}</td><td><button class="btn sm" type="button" data-adm="drug-edit" data-id="${d.id}">Editar</button></td></tr>`).join("")}</table>
        <p class="note" style="margin-top:10px">Si el grupo coincide con la alergia registrada del paciente, la receta se bloquea.</p></div>`;
    } else if (atab === "destinos") {
      h = `<div class="card"><div class="hd"><h2>Destinos sanitarios</h2><button class="btn pri sm" type="button" data-adm="dest-new">${ICONS.plus} Nuevo destino</button></div><div class="scroll"><table style="margin-top:8px"><tr><th>Destino</th><th>Tipo</th><th>Especialidades</th><th>Canal</th><th>Activo</th><th></th></tr>
        ${S.destinations.map((d) => `<tr><td><b>${esc(d.name)}</b><div class="sub small">${esc(d.contact || "")}</div></td><td>${esc(d.kind)}</td><td class="small">${esc((d.specialties || []).join(", "))}</td><td class="small">${esc(d.channel)}</td><td>${yes(d.active)}</td><td><button class="btn sm" type="button" data-adm="dest-edit" data-id="${d.id}">Editar</button></td></tr>`).join("")}</table></div>
        <p class="note" style="margin-top:10px">Destinos de demostración (ficticios). Son los lugares a los que el médico de cabecera puede reenviar informes desde el historial.</p></div>`;
    } else if (atab === "bitacora") {
      h = `<div class="card"><div class="hd"><h2>Bitácora completa</h2><input type="search" id="aFilter" placeholder="Filtrar por persona, acción o código" style="max-width:320px"></div>
        <div class="scroll"><table style="margin-top:8px" id="aTable"><tr><th>Fecha y hora</th><th>Quién</th><th>Acción</th><th>Referencia</th></tr>${S.audit.slice().reverse().map((a) => `<tr><td class="mono">${esc(a[0])}</td><td>${esc(a[1])}</td><td>${esc(a[2])}</td><td class="mono">${esc(a[3])}</td></tr>`).join("")}</table></div></div>`;
    } else {
      h = `<div class="card"><h2>Datos</h2><p class="sub" style="margin-top:6px">${Api.mode === "server" ? "Los datos se guardan en instance/firmit5.db en su PC. Antes de importar o restaurar se guarda una copia de seguridad automática." : (Api.sync.config() ? `Demostración en el navegador conectada a GitHub: cada cambio se guarda en ${esc(Api.sync.config().owner)}/${esc(Api.sync.config().repo)}/${esc(Api.sync.config().path)}.` : "Demostración en el navegador: sin conexión a GitHub, los datos se guardan solo en este navegador.") + " Máximo ~900 KB por adjunto."}</p>
        <div class="row" style="margin-top:12px"><button class="btn" type="button" data-adm="export">${ICONS.dl} Descargar copia (JSON)</button>
        <label class="btn" for="impFile" style="margin:0">Importar copia…</label><input type="file" id="impFile" accept="application/json,.json" hidden>
        <button class="btn danger" type="button" data-adm="reset">Restaurar datos de demostración</button></div></div>
        ${Api.sync.available() ? `<div class="card" style="margin-top:14px"><div class="hd"><h2>Guardar en GitHub (archivo JSON)</h2></div><p class="sub" style="margin:4px 0 12px">Para que los cambios se conserven y se compartan entre equipos, conecte la app a un archivo JSON en un repositorio privado de GitHub. Cada cambio sobrescribe ese archivo.</p>${F5.syncForm()}</div>` : ""}`;
    }
    return head("Administración", "Configuración, personal, accesos y catálogos", `<span class="chip acc">${Api.mode === "server" ? "Servidor local (Python)" : "Python en el navegador"}</span>`)
      + `<div class="tabs" role="tablist">${ATABS.map(([k, t]) => `<button role="tab" type="button" aria-selected="${atab === k}" data-atab="${k}">${t}</button>`).join("")}</div>${h}`;
  }
  function adminForm(kind, id, pre) {
    edit = { kind, id };
    const roleOpts = (sl, staff) => Object.entries(S.roles).filter(([k]) => !staff || k !== "paciente").map(([k, v]) => `<option value="${k}" ${sl === k ? "selected" : ""}>${v}</option>`).join("");
    const medOpts = (sl) => '<option value="">— Sin asignar —</option>' + S.users.filter((u) => u.role === "medico").map((u) => `<option value="${u.id}" ${sl === u.id ? "selected" : ""}>${esc(u.name)}</option>`).join("");
    const btns = `<div class="mfoot"><button class="btn" type="button" data-close>Cancelar</button><button class="btn pri" type="button" data-save="${kind}">Guardar</button></div>`;
    if (kind === "user") {
      const u = S.users.find((x) => x.id === id) || pre || { role: "recepcion", active: true };
      const isPat = u.role === "paciente";
      modal(`<h2>${id ? "Editar usuario" : isPat ? "Crear acceso al portal" : "Nuevo usuario"}</h2><div class="f2" style="margin-top:12px">
        <div><label for="fU">Usuario</label><input type="text" id="fU" value="${esc(u.username || "")}"></div>
        <div><label for="fN">Nombre completo</label><input type="text" id="fN" value="${esc(u.name || "")}"></div>
        ${isPat ? `<input type="hidden" id="fR" value="paciente"><input type="hidden" id="fPat" value="${esc(u.patient)}"><div><label>Paciente vinculado</label><input type="text" value="${esc(pt(u.patient).name)}" readonly></div>`
          : `<div><label for="fR">Perfil</label><select id="fR">${roleOpts(u.role, true)}</select></div><div><label for="fRoom">Consultorio (médicos)</label><select id="fRoom"><option value="">—</option>${S.rooms.map((r) => `<option value="${r.id}" ${u.room === r.id ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</select></div>`}
        ${id ? "" : '<div><label for="fP">Contraseña inicial (mínimo 6)</label><input type="password" id="fP" autocomplete="new-password"></div>'}</div>${btns}`);
    } else if (kind === "pw") {
      const u = S.users.find((x) => x.id === id);
      modal(`<h2>Contraseña de ${esc(u.username)}</h2><label for="fP" style="margin-top:12px">Nueva contraseña (mínimo 6)</label><input type="password" id="fP" autocomplete="new-password">${btns}`);
    } else if (kind === "room") {
      const r = S.rooms.find((x) => x.id === id) || { active: true };
      modal(`<h2>${id ? "Editar consultorio" : "Nuevo consultorio"}</h2><label for="fN" style="margin-top:12px">Nombre</label><input type="text" id="fN" value="${esc(r.name || "")}">
        <label for="fD" style="margin-top:10px">Médico responsable</label><select id="fD">${medOpts(r.doctor)}</select>
        <label class="check" style="margin-top:12px"><input type="checkbox" id="fA" ${r.active ? "checked" : ""}> Activo</label>${btns}`);
    } else if (kind === "svc") {
      const s = S.services.find((x) => x.id === id) || { active: true, price: 0 };
      modal(`<h2>${id ? "Editar servicio" : "Nuevo servicio"}</h2><label for="fN" style="margin-top:12px">Nombre</label><input type="text" id="fN" value="${esc(s.name || "")}">
        <label for="fPr" style="margin-top:10px">Precio (US$, ${S.config.iva_included ? "con" : "sin"} IVA)</label><input type="number" id="fPr" min="0" step="0.01" value="${s.price}">
        <label class="check" style="margin-top:12px"><input type="checkbox" id="fProc" ${s.procedure ? "checked" : ""}> Es un procedimiento (exige consentimiento escrito)</label>
        <label class="check" style="margin-top:6px"><input type="checkbox" id="fA" ${s.active ? "checked" : ""}> Activo</label>${btns}`);
    } else if (kind === "cie") {
      const x = S.cie.find((c) => c.code === id) || {};
      modal(`<h2>${id ? "Editar diagnóstico" : "Nuevo diagnóstico"}</h2><label for="fC" style="margin-top:12px">Código CIE-10</label><input type="text" id="fC" value="${esc(x.code || "")}" ${id ? "readonly" : ""}>
        <label for="fN" style="margin-top:10px">Descripción</label><input type="text" id="fN" value="${esc(x.name || "")}">
        <label class="check" style="margin-top:12px"><input type="checkbox" id="fNot" ${x.notifiable ? "checked" : ""}> Notificación obligatoria</label>${btns}`);
    } else if (kind === "drug") {
      const d = S.drugs.find((x) => x.id === id) || {};
      modal(`<h2>${id ? "Editar medicamento" : "Nuevo medicamento"}</h2><label for="fN" style="margin-top:12px">Indicación</label><input type="text" id="fN" value="${esc(d.name || "")}">
        <label for="fG" style="margin-top:10px">Grupo de alergia (por ejemplo, Penicilina, AINE)</label><input type="text" id="fG" value="${esc(d.group || "")}">${btns}`);
    } else if (kind === "dest") {
      const d = S.destinations.find((x) => x.id === id) || { active: true, kind: "Hospital", channel: "Correo clínico seguro", specialties: [] };
      modal(`<h2>${id ? "Editar destino sanitario" : "Nuevo destino sanitario"}</h2><label for="fN" style="margin-top:12px">Nombre</label><input type="text" id="fN" value="${esc(d.name || "")}">
        <div class="f2" style="margin-top:10px"><div><label for="fK">Tipo</label><input type="text" id="fK" value="${esc(d.kind || "")}" list="kList"><datalist id="kList"><option>Hospital</option><option>Hospital público</option><option>Clínica especializada</option><option>Rehabilitación</option><option>Laboratorio</option><option>Imagenología</option></datalist></div>
        <div><label for="fCh">Canal de envío</label><input type="text" id="fCh" value="${esc(d.channel || "")}" list="cList"><datalist id="cList"><option>Correo clínico seguro</option><option>Plataforma de referencias</option><option>Integración directa</option><option>Hoja de referencia impresa</option></datalist></div></div>
        <label for="fSp" style="margin-top:10px">Especialidades (separadas por coma)</label><input type="text" id="fSp" value="${esc((d.specialties || []).join(", "))}">
        <label for="fCo" style="margin-top:10px">Contacto</label><input type="text" id="fCo" value="${esc(d.contact || "")}">
        <label class="check" style="margin-top:12px"><input type="checkbox" id="fA" ${d.active ? "checked" : ""}> Activo</label>${btns}`);
    } else if (kind === "pat") {
      const p = S.patients.find((x) => x.id === id);
      modal(`<h2>Paciente ${p.id}</h2><div class="f2" style="margin-top:12px">
        <div><label for="fN">Nombre</label><input type="text" id="fN" value="${esc(p.name)}"></div><div><label for="fAge">Edad</label><input type="number" id="fAge" value="${p.age}"></div>
        <div><label for="fAl">Alergia</label><input type="text" id="fAl" value="${esc(p.allergy || "")}"></div><div><label for="fCh">Condiciones (separadas por coma)</label><input type="text" id="fCh" value="${esc((p.chronic || []).join(", "))}"></div>
        <div><label for="fD">Médico de cabecera</label><select id="fD">${medOpts(p.doctor)}</select></div><div><label for="fDoc">Documento (DUI)</label><input type="text" id="fDoc" value="${esc(p.doc || "")}"></div>
        <label class="check"><input type="checkbox" id="fRem" ${p.consent_reminders ? "checked" : ""}> Acepta recordatorios</label><label class="check"><input type="checkbox" id="fPro" ${p.consent_promo ? "checked" : ""}> Acepta promoción</label></div>${btns}`);
    }
  }
  async function adminSave(kind) {
    const id = edit && edit.id, o = { close: true };
    if (kind === "user") return act("user_save", { id, username: val("fU"), name: val("fN"), role: val("fR"), room: val("fRoom"), patient: val("fPat"), password: val("fP") }, o);
    if (kind === "pw") return act("user_pw", { id, password: val("fP") }, o);
    if (kind === "room") return act("room_save", { id, name: val("fN"), doctor: val("fD"), active: chk("fA") }, o);
    if (kind === "svc") return act("service_save", { id, name: val("fN"), price: val("fPr"), procedure: chk("fProc"), active: chk("fA") }, o);
    if (kind === "cie") return act("cie_save", { code: val("fC"), name: val("fN"), notifiable: chk("fNot") }, o);
    if (kind === "drug") return act("drug_save", { id, name: val("fN"), group: val("fG") }, o);
    if (kind === "dest") return act("dest_save", { id, name: val("fN"), kind: val("fK"), channel: val("fCh"), specialties: val("fSp"), contact: val("fCo"), active: chk("fA") }, o);
    if (kind === "pat") return act("patient_save", { id, name: val("fN"), doc: val("fDoc"), age: val("fAge"), allergy: val("fAl"), chronic: val("fCh"), doctor: val("fD"), consent_reminders: chk("fRem"), consent_promo: chk("fPro") }, o);
  }
  function fillBookTimes() {
    const s = $("#bT"); if (!s) return;
    const p = pt(val("bP")), times = slotsFor(val("bD"), roomOfDoctor(p.doctor));
    s.innerHTML = times.map((t) => `<option>${t}</option>`).join("") || '<option value="">Sin horas libres</option>';
  }
  function fillNewTimes() {
    const s = $("#nTime"); if (!s) return;
    const times = S.days[0] && S.days[0].date === S.now.date ? slotsFor(S.now.date, roomOfDoctor(val("nDoc"))) : [];
    s.innerHTML = '<option value="">Sin cita hoy</option>' + times.map((t) => `<option>${t}</option>`).join("");
  }
  const goHist = (pid, tab = "resumen", prob = null) => { hPid = pid; hTab = tab; hProb = prob; location.hash = "historial"; if (view === "historial") render(); };

  // ================================================================ eventos
  document.addEventListener("click", async (e) => {
    if (!S) return;
    const fbtn = e.target.closest("[data-file]");
    if (fbtn) { const f = S.files.find((x) => x.id === fbtn.dataset.file); if (f) viewFile(f); return; }
    const t = e.target.closest("button,[data-hpid]");
    if (!t) return;
    const d = t.dataset;
    if (t.closest("#mBody")) return modalClick(t);
    if (!t.closest("#content")) return;
    if (d.hpid) { hPid = d.hpid; hProb = null; render(); return; }
    if (d.htab) { hTab = d.htab; render(); return; }
    if (d.hprob) { const h = S.history.find((x) => x.id === d.hprob); if (view !== "historial") return goHist(h.pid, "problemas", h.id); hProb = d.hprob; hTab = "problemas"; render(); return; }
    if (d.hist) return goHist(d.hist);
    if (d.hnew) return probForm(d.hnew);
    if (d.hedit) { const h = S.history.find((x) => x.id === d.hedit); return probForm(h.pid, h.id); }
    if (d.bgedit) { const p = pt(d.bgedit), b = p.background || {}; edit = { kind: "bg", pid: p.id };
      return modal(`<h2>Antecedentes · ${esc(p.name)}</h2><label for="bgAl" style="margin-top:12px">Alergia</label><input type="text" id="bgAl" value="${esc(p.allergy || "")}">
        ${[["bgP", "Personales", b.personal], ["bgS", "Quirúrgicos", b.surgical], ["bgF", "Familiares", b.family], ["bgM", "Medicación habitual", b.meds], ["bgH", "Hábitos", b.habits]].map(([k, l, x]) => `<label for="${k}" style="margin-top:10px">${l}</label><textarea id="${k}" style="min-height:52px">${esc(x || "")}</textarea>`).join("")}${foot("bgSave")}`); }
    if (d.evo) return act("hist_evo", { id: d.evo, text: val("evoT"), trend: val("evoTr"), status: val("evoSt"), patient_note: val("evoP") });
    if (d.repnew) return repForm(d.repnew, d.prob);
    if (d.refnew) return refForm(d.refnew, d.prob);
    if (d.refprint) return refPrint(d.refprint);
    if (d.refstep) return refStep(d.refstep);
    if (d.refnext) return act("ref_update", { id: d.refnext, status: "Recibida" });
    if (d.refappt) { edit = { kind: "refstep", id: d.refappt, next: "Cita asignada" }; return modal(`<h2>Registrar cita en el destino</h2><label for="fAppt" style="margin-top:12px">Fecha</label><input type="date" id="fAppt" value="${S.days[2] ? S.days[2].date : S.now.date}">${foot("refStepSave")}`); }
    if (d.share) return act("report_share", { id: d.share });
    if (d.chatto) { chatPid = d.chatto; pend = []; location.hash = "mensajes"; return; }
    if (d.chat) { chatPid = d.chat; pend = []; const unread = S.messages.some((m) => m.pid === chatPid && m.role === "paciente" && !(m.read || []).includes(S.me.id)); if (unread) await act("msg_read", { pid: chatPid }, { silent: true }); else render(); return; }
    if (d.unpend !== undefined) { pend.splice(+d.unpend, 1); $("#pendList").innerHTML = pend.map(pendingChip).join(""); return; }
    if (d.send) { const ok = await act("msg_send", { pid: d.send, text: val("mText"), uploads: pend.map(({ name, mime, data }) => ({ name, mime, data })) }, { silent: true }); if (ok) { pend = []; render(); } return; }
    if (d.cancel) return act("cancel", { vid: d.cancel });
    if (d.recday) { recDay = d.recday; render(); return; }
    if (d.sel) { sel = d.sel; await act("open", { vid: sel }, { silent: true }); return; }
    if (d.atab) { atab = d.atab; render(); return; }
    if (d.arr) return act("arrive", { vid: d.arr });
    if (d.pay) { payId = d.pay; render(); return; }
    if (d.answer) return act("claim_status", { id: d.answer, status: "Respondida" });
    if (d.adm) {
      const map = { "user-new": ["user"], "user-edit": ["user", d.id], "user-pw": ["pw", d.id], "room-new": ["room"], "room-edit": ["room", d.id], "svc-new": ["svc"], "svc-edit": ["svc", d.id], "cie-new": ["cie"], "cie-edit": ["cie", d.id], "drug-new": ["drug"], "drug-edit": ["drug", d.id], "pat-edit": ["pat", d.id], "dest-new": ["dest"], "dest-edit": ["dest", d.id] };
      if (map[d.adm]) return adminForm(...map[d.adm]);
      if (d.adm === "pat-access") { const p = pt(d.id); const w = p.name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(" ");
        return adminForm("user", null, { role: "paciente", active: true, patient: p.id, name: p.name, username: w[0] + "." + (w[w.length - 1] || "") }); }
      if (d.adm === "user-toggle") return act("user_toggle", { id: d.id });
      if (d.adm === "export") { const r = await Api.exportData(); toast(r.ok ? r.message : r.error, !r.ok); return; }
      if (d.adm === "reset") return modal(`<h2>Restaurar datos de demostración</h2><p style="margin-top:8px">Se reemplazan todos los datos por los de demostración y se cierra la sesión.${Api.mode === "server" ? " Antes se guarda una copia de seguridad en la base de datos." : ""}</p><div class="mfoot"><button class="btn" type="button" data-close>Cancelar</button><button class="btn danger" type="button" id="doReset">Restaurar</button></div>`);
    }
    const a = d.a; if (!a) return;
    const v = visit(sel);
    if (a === "lab") return act("lab", { vid: sel });
    if (a === "vig") return act("vig", { vid: sel });
    if (a === "sign") return act("sign", { vid: sel, note: val("note"), dx: val("dx") });
    if (a === "pay-cancel") { payId = null; render(); return; }
    if (a === "pay") { const ok = await act("pay", { vid: d.vid, method: val("payM") }); if (ok) { payId = null; render(); } return; }
    if (a === "triage-open") return modal(`<h2>Triaje · ${esc(pt(v.pid).name)}</h2><div class="f2" style="margin-top:12px">
      <div><label for="tPa">Presión (mmHg)</label><input type="text" id="tPa" value="128/82"></div><div><label for="tFc">Frecuencia cardiaca</label><input type="number" id="tFc" value="78"></div>
      <div><label for="tT">Temperatura (°C)</label><input type="text" id="tT" value="36.8"></div><div><label for="tSat">Saturación (%)</label><input type="number" id="tSat" value="98"></div>
      <div><label for="tPeso">Peso (kg)</label><input type="text" id="tPeso" value="74.0"></div></div>${foot("triSave", "Guardar triaje")}`);
    if (a === "consent-open") return modal(`<h2>Consentimiento informado</h2><p class="sub">${esc(svc(v.service).name)} · ${esc(pt(v.pid).name)}</p><div class="note" style="margin-top:10px">Se explicó el procedimiento, sus riesgos y alternativas. La persona puede retirar su consentimiento en cualquier momento.</div>
      <label class="check" style="margin-top:12px"><input type="checkbox" id="cOk"> La persona confirma que entendió y acepta</label>${foot("consSave", "Registrar firma")}`);
    if (a === "rx-open") return modal(`<h2>Receta · ${esc(pt(v.pid).name)}</h2><label for="rxD" style="margin-top:12px">Medicamento</label><select id="rxD">${S.drugs.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select>
      ${pt(v.pid).allergy ? `<div class="rule" style="margin-top:10px">Alergia registrada: <b>${esc(pt(v.pid).allergy)}</b>. El sistema bloquea medicamentos de ese grupo.</div>` : ""}${foot("rxSave", "Emitir receta")}`);
    if (a === "new-open") { modal(`<h2>Paciente nuevo</h2><div class="f2" style="margin-top:12px"><div><label for="nName">Nombre completo</label><input type="text" id="nName"></div>
      <div><label for="nAge">Edad</label><input type="number" id="nAge" value="30"></div><div><label for="nDocId">DUI</label><input type="text" id="nDocId" placeholder="00000000-0"></div><div><label for="nAl">Alergia</label><input type="text" id="nAl"></div>
      <div><label for="nDoc">Médico de cabecera</label><select id="nDoc">${S.users.filter((u) => u.role === "medico" && u.active).map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join("")}</select></div>
      <div><label for="nTime">Atender hoy a las</label><select id="nTime"></select></div>
      <div><label for="nUser">Usuario del portal (opcional)</label><input type="text" id="nUser" placeholder="nombre.apellido" autocomplete="off"></div>
      <div><label for="nPass">Contraseña inicial del portal</label><input type="password" id="nPass" autocomplete="new-password"></div></div>
      <label class="check" style="margin-top:12px"><input type="checkbox" id="nCons"> Firmó el consentimiento para tratar sus datos de salud</label><label class="check" style="margin-top:6px"><input type="checkbox" id="nRem" checked> Acepta recordatorios</label>${foot("newSave", "Inscribir")}`); fillNewTimes(); return; }
    if (a === "book-open") {
      modal(`<h2>Agendar cita</h2><label for="bP" style="margin-top:12px">Paciente</label><select id="bP">${S.patients.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select>
      <label for="bS" style="margin-top:10px">Servicio</label><select id="bS">${S.services.filter((s) => s.active).map((s) => `<option value="${s.id}">${esc(s.name)} · ${money(priceParts(s.price)[2])}</option>`).join("")}</select>
      <div class="f2" style="margin-top:10px"><div><label for="bD">Día</label><select id="bD">${S.days.map((x) => `<option value="${x.date}">${x.date === S.now.date ? "Hoy" : esc(x.short)}</option>`).join("")}</select></div><div><label for="bT">Hora libre</label><select id="bT"></select></div></div>
      <label for="bR" style="margin-top:10px">Motivo</label><input type="text" id="bR" value="Consulta">${foot("bookSave", "Agendar")}`);
      fillBookTimes(); return;
    }
    if (a === "claim-open") return modal(`<h2>Registrar queja o sugerencia</h2><label for="qType" style="margin-top:12px">Tipo</label><select id="qType"><option>Queja</option><option>Sugerencia</option><option>Reclamo de cobro</option></select>
      <label for="qTxt" style="margin-top:10px">Descripción</label><textarea id="qTxt"></textarea>${foot("qSave", "Registrar")}`);
  });

  async function modalClick(t) {
    if (t.dataset.save) return adminSave(t.dataset.save);
    if (t.dataset.unpend !== undefined) { pend.splice(+t.dataset.unpend, 1); $("#pendList").innerHTML = pend.map(pendingChip).join(""); return; }
    const o = { close: true };
    switch (t.id) {
      case "triSave": return act("triage", { vid: sel, pa: val("tPa"), fc: val("tFc"), t: val("tT"), sat: val("tSat"), peso: val("tPeso") }, o);
      case "consSave": return act("consent", { vid: sel, confirmed: chk("cOk") }, o);
      case "rxSave": return act("rx", { vid: sel, drug: val("rxD") }, o);
      case "newSave": return act("new_patient", { username: val("nUser"), password: val("nPass"), name: val("nName"), age: val("nAge"), doc: val("nDocId"), allergy: val("nAl"), doctor: val("nDoc"), time: val("nTime"), consent_data: chk("nCons"), consent_reminders: chk("nRem") }, o);
      case "bookSave": recDay = val("bD"); return act("book", { pid: val("bP"), service: val("bS"), date: val("bD"), time: val("bT"), reason: val("bR") }, o);
      case "qSave": return act("claim", { type: val("qType"), text: val("qTxt") }, o);
      case "probSave": return act("hist_save", { id: edit.id, pid: edit.pid, code: val("hCode"), category: val("hCat"), onset: val("hOn"), status: val("hSt"), risk: val("hRisk"), next_control: val("hNext"), title: val("hTitle"), clinical: val("hClin"), risk_detail: val("hRiskD"), treatment: val("hTx"), plan: val("hPlan"), plain: val("hPlain"), patient_summary: val("hPS"), patient_treatment: val("hPT"), patient_alerts: val("hPA") }, o);
      case "bgSave": return act("bg_save", { pid: edit.pid, allergy: val("bgAl"), personal: val("bgP"), surgical: val("bgS"), family: val("bgF"), meds: val("bgM"), habits: val("bgH") }, o);
      case "repSave": { const ok = await act("report_save", { pid: edit.pid, type: val("rType"), problem: val("rProb"), title: val("rTitle"), findings: val("rFind"), conclusion: val("rConc"), patient_text: val("rPat"), shared: chk("rShare"), chart: chk("rChart") ? "bp" : null, uploads: pend.map(({ name, mime, data }) => ({ name, mime, data })) }, o); if (ok) { pend = []; hTab = "informes"; render(); } return; }
      case "refSave": { const ok = await act("ref_send", { pid: edit.pid, dest: val("fDest"), specialty: val("fSpec"), priority: val("fPrio"), problem: val("fProb"), reason: val("fReason"), summary: val("fSum"), question: val("fQ"), consent: chk("fCons"), reports: $$("input[name=fRep]:checked").map((x) => x.value) }, o); if (ok) { hPid = edit.pid; hTab = "derivaciones"; if (view !== "historial") location.hash = "historial"; else render(); } return; }
      case "refStepSave": return act("ref_update", { id: edit.id, status: edit.next, appt: val("fAppt"), reply: val("fReply") }, o);
      case "doPrint": return window.print();
      case "doReset": { const r = await Api.reset(); closeModal(); toast(r.ok ? r.message : r.error, !r.ok); if (r.ok) showLogin(); return; }
    }
  }

  document.addEventListener("change", async (e) => {
    if (!S) return;
    const id = e.target.id;
    if (id === "bP" || id === "bD") return fillBookTimes();
    if (id === "nDoc") return fillNewTimes();
    if (id === "fDest") return fillSpecs();
    if (id === "recDay") { recDay = e.target.value || S.now.date; render(); return; }
    if (id === "mFiles" || id === "rFiles") {
      try { pend = pend.concat(await readUploads(e.target.files)); } catch (err) { toast(err.message, true); }
      e.target.value = ""; const pl = $("#pendList"); if (pl) pl.innerHTML = pend.map(pendingChip).join(""); return;
    }
    if (id !== "impFile" || !e.target.files[0]) return;
    try { const obj = JSON.parse(await e.target.files[0].text()); const r = await Api.importData(obj); toast(r.ok ? r.message : r.error, !r.ok); if (r.ok) showLogin(); }
    catch (err) { toast("El archivo no es un JSON válido.", true); }
  });
  document.addEventListener("submit", (e) => {
    if (e.target.id !== "fCfg") return; e.preventDefault();
    act("cfg", { center: val("cCenter"), address: val("cAddr"), open: val("cOpen"), close: val("cClose"), saturday: chk("cSat"), slot_minutes: val("cSlot"), weekly_capacity: val("cCap"), occupancy_goal: Number(val("cGoal")) / 100, iva_rate: Number(val("cIva")) / 100, iva_included: chk("cIvaInc") });
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "aFilter") { const q = e.target.value.toLowerCase(); $$("#aTable tr").forEach((tr, i) => { if (i) tr.hidden = !tr.textContent.toLowerCase().includes(q); }); }
    if (e.target.id === "hSearch") { hQuery = e.target.value; const pos = e.target.selectionStart; render(); const s = $("#hSearch"); s.focus(); s.setSelectionRange(pos, pos); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.closest("[data-hpid]")) e.target.click(); if (e.key === "Enter" && !e.shiftKey && e.target.id === "mText") { e.preventDefault(); const b = $("[data-send]"); if (b) b.click(); } });

  // ================================================================ reloj y sincronización
  function tick() {
    const el = $("#clock"), d = new Date();
    if (el) el.textContent = d.toLocaleDateString("es-SV", { weekday: "short", day: "numeric", month: "short" }) + " · " + d.toLocaleTimeString("es-SV", { hour: "2-digit", minute: "2-digit" });
    if (!S) return;
    const z = (n) => String(n).padStart(2, "0"), today = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
    if (today !== S.now.date && $("#modal").hidden) refresh();
  }
  async function refresh() {
    if (!S || !$("#modal").hidden || (document.activeElement && ["TEXTAREA", "INPUT"].includes(document.activeElement.tagName) && document.activeElement.value)) return;
    const r = await Api.state(); if (r.ok) { S = r.state; render(); }
  }
  setInterval(tick, 30000);

  (async function boot() {
    try { await Api.init((m) => { const el = $("#loadMsg"); if (el) el.textContent = m; }); }
    catch (err) { $("#loadMsg").textContent = "No se pudo iniciar: " + err.message; return; }
    Api.onExternalChange(refresh);
    F5.initSync(async () => { if (!S) return showLogin(); const x = await Api.state(); if (x.ok && x.state.me.role !== "paciente") { S = x.state; render(); } else showLogin("Los datos cambiaron. Vuelva a ingresar."); });
    const r = await Api.state();
    if (r.ok && r.state.me.role !== "paciente") { S = r.state; start(); } else showLogin();
  })();
})();
