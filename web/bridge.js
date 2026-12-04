/* Puente de datos: usa el servidor Python (Flask) si está disponible;
   si no (GitHub Pages), ejecuta el mismo motor Python en el navegador con Pyodide.
   Lo comparten la consola del centro (index.html) y el portal del paciente (paciente/index.html). */
(function () {
  "use strict";
  const BASE = window.F5_BASE || "";                 // "../" desde el portal del paciente
  const PORTAL = window.F5_PORTAL || "consola";      // "consola" | "paciente"
  const PYODIDE = window.FIRMIT5_PYODIDE || "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
  const KEY = "firmit5.lab.state.v2";
  const SKEY = "firmit5.lab.uid." + PORTAL;
  const BROWSER_MAX_FILE = 900 * 1024;               // el navegador guarda todo en su almacenamiento local

  const Api = { mode: null, portal: PORTAL, base: BASE };

  async function json(r) {
    let body = {};
    try { body = await r.json(); } catch (e) { body = { ok: false, error: r.status === 413 ? "El archivo es demasiado grande." : "Respuesta no válida del servidor." }; }
    if (!r.ok && body.ok !== false) body = { ok: false, error: "Error " + r.status };
    return body;
  }
  const post = (url, obj) => fetch(BASE + url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(obj) }).then(json);

  // ---------------------------------------------------------- servidor
  const Server = {
    login: (u, p) => post("api/login", { username: u, password: p, portal: PORTAL }),
    logout: () => post("api/logout", { portal: PORTAL }),
    state: () => fetch(BASE + "api/state?portal=" + PORTAL, { cache: "no-store" }).then(json),
    act: (action, payload) => post("api/do", { action, payload, portal: PORTAL }),
    file: (id) => fetch(BASE + "api/file/" + encodeURIComponent(id) + "?portal=" + PORTAL).then(json),
    exportData: async () => {
      const r = await fetch(BASE + "api/admin/export");
      if (!r.ok) return json(r);
      download(await r.blob(), "firmit5_lab_copia.json");
      return { ok: true, message: "Copia descargada." };
    },
    importData: (obj) => post("api/admin/import", obj),
    reset: () => post("api/admin/reset", {}),
  };

  // ---------------------------------------------------------- navegador (Pyodide)
  let py = null;
  const store = {
    get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del: (k) => { try { localStorage.removeItem(k); } catch (e) { /* nada */ } },
    sget: (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    sset: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* nada */ } },
    sdel: (k) => { try { sessionStorage.removeItem(k); } catch (e) { /* nada */ } },
  };
  // Hora local del visitante (Pyodide trabaja en UTC)
  const localIso = () => { const d = new Date(), z = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; };
  let memState = null;
  let storageFull = false;
  const keep = (r) => { memState = r; storageFull = !store.set(KEY, r); };

  const GLUE = `
import json
from firmit5 import engine as _eng
from firmit5.engine import Engine, ActionError
from firmit5.seed import seed_state, DEMO_PASSWORDS
_eng.MAX_FILE_BYTES = ${BROWSER_MAX_FILE}

def boot(raw, now_iso):
    _eng.set_clock(now_iso)
    s, _ = _eng.upgrade(json.loads(raw) if raw else None, seed_state)
    e = Engine(s)
    e.ensure_passwords(DEMO_PASSWORDS)
    return json.dumps(e.s)

def call(raw, uid, op, payload, now_iso, portal):
    _eng.set_clock(now_iso)
    e = Engine(json.loads(raw))
    p = json.loads(payload or "{}")
    try:
        if op == "login":
            u = e.login(p.get("username"), p.get("password"), portal)
            e.log(u["name"], "inició sesión" + (" en el portal del paciente" if portal == "paciente" else ""), u["id"])
            return json.dumps({"ok": True, "uid": u["id"], "raw": json.dumps(e.s), "state": e.public_state(u["id"])})
        u = e.user(uid)
        if not u or not u.get("active"):
            return json.dumps({"ok": False, "error": "Sesión no iniciada."})
        if (portal == "paciente") != (u["role"] == "paciente"):
            return json.dumps({"ok": False, "error": "Sesión no iniciada."})
        if op == "state":
            return json.dumps({"ok": True, "state": e.public_state(uid)})
        if op == "file":
            return json.dumps({"ok": True, "file": e.file_get(uid, p.get("id"))})
        if op == "export":
            if u["role"] != "admin":
                return json.dumps({"ok": False, "error": "Solo el administrador puede exportar."})
            return json.dumps({"ok": True, "data": e.s})
        r = e.do(uid, op, p)
        return json.dumps({"ok": True, "message": r["message"], "raw": json.dumps(e.s), "state": e.public_state(uid)})
    except ActionError as ex:
        return json.dumps({"ok": False, "error": str(ex)})

def replay(raw, uid, op, payload, now_iso):
    """Vuelve a aplicar un cambio sobre los datos más recientes de GitHub (conflicto entre equipos)."""
    _eng.set_clock(now_iso)
    e = Engine(json.loads(raw))
    try:
        e.do(uid, op, json.loads(payload or "{}"))
    except ActionError:
        pass
    return json.dumps(e.s)
`;

  async function loadPy(progress) {
    progress("Cargando el motor Python en el navegador…");
    await new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = PYODIDE + "pyodide.js"; s.onload = res; s.onerror = () => rej(new Error("No se pudo cargar Pyodide."));
      document.head.appendChild(s);
    });
    py = await window.loadPyodide({ indexURL: PYODIDE });
    py.FS.mkdirTree("/home/pyodide/firmit5");
    for (const f of ["__init__.py", "engine.py", "seed.py"]) {
      const r = await fetch(BASE + "py/" + f, { cache: "no-cache" });
      if (!r.ok) throw new Error("Falta py/" + f);
      py.FS.writeFile("/home/pyodide/firmit5/" + f, await r.text());
    }
    py.runPython("import sys; sys.path.insert(0, '/home/pyodide')");
    py.runPython(GLUE);
    progress("Preparando los datos de demostración…");
    keep(py.globals.get("boot")(store.get(KEY, null), localIso()));
    if (GH.cfg) { progress("Leyendo los datos guardados en GitHub…"); await GH.pull(true); }
  }
  function pcall(op, payload) {
    const out = JSON.parse(py.globals.get("call")(memState, store.sget(SKEY) || "", op, JSON.stringify(payload || {}), localIso(), PORTAL));
    if (out.raw) {
      keep(out.raw);
      GH.queue(op === "login" ? out.uid : store.sget(SKEY) || "", op, op === "login" ? {} : payload);
      if (storageFull) out.message = (out.message || "") + " Aviso: el almacenamiento del navegador está lleno; este cambio se perderá al cerrar la página.";
    }
    return out;
  }

  // ---------------------------------------------------------- guardado en GitHub (modo navegador)
  // Emula la persistencia: los datos viven en un archivo JSON de un repositorio de GitHub.
  // Cada cambio se escribe (sobrescribe) en ese archivo mediante la API de contenidos de GitHub.
  // Todos los equipos conectados al mismo archivo leen y escriben la misma copia.
  const GKEY = "firmit5.lab.github";
  const GH_API = window.FIRMIT5_GITHUB_API || "https://api.github.com";
  const b64enc = (str) => { const b = new TextEncoder().encode(str); let bin = ""; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(bin); };
  const b64dec = (b64) => { const bin = atob(String(b64).replace(/\s/g, "")); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return new TextDecoder().decode(b); };
  const GH = {
    cfg: (() => { try { return JSON.parse(store.get(GKEY, "null")); } catch (e) { return null; } })(),
    sha: null, pending: [], timer: null, busy: false, status: { state: "off" }, listeners: [], changed: [],
    url() { const c = this.cfg; return `${GH_API}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${c.path.split("/").map(encodeURIComponent).join("/")}`; },
    headers(accept) { return { Authorization: "Bearer " + this.cfg.token, Accept: accept || "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }; },
    set(state, message) { this.status = { state, message: message || "", at: new Date(), pending: this.pending.length, target: this.cfg ? `${this.cfg.owner}/${this.cfg.repo}/${this.cfg.path}` : "" }; this.listeners.forEach((f) => f(this.status)); },
    err(r, j) {
      if (r.status === 401) return "El token no es válido o venció.";
      if (r.status === 403) return (j && /rate limit/i.test(j.message || "")) ? "GitHub limitó las solicitudes; reintente en unos minutos." : "El token no tiene permiso de escritura (Contents: Read and write) sobre ese repositorio.";
      if (r.status === 404) return "No se encontró el repositorio o la rama, o el token no tiene acceso a ese repositorio.";
      return `GitHub respondió ${r.status}${j && j.message ? ": " + j.message : ""}.`;
    },
    async read() {        // {raw, sha} o null si el archivo aún no existe
      const q = "?ref=" + encodeURIComponent(this.cfg.branch);
      const r = await fetch(this.url() + q, { headers: this.headers(), cache: "no-store" });
      if (r.status === 404) {   // ¿no existe el archivo o no existe el repositorio?
        const rr = await fetch(`${GH_API}/repos/${encodeURIComponent(this.cfg.owner)}/${encodeURIComponent(this.cfg.repo)}`, { headers: this.headers(), cache: "no-store" });
        if (!rr.ok) throw new Error(this.err(rr));
        return null;
      }
      const j = await r.json().catch(() => null);
      if (!r.ok) throw new Error(this.err(r, j));
      let raw = j.content && j.encoding === "base64" ? b64dec(j.content) : null;
      if (raw === null || raw === "") {     // archivos de más de 1 MB: se piden en crudo
        const r2 = await fetch(this.url() + q, { headers: this.headers("application/vnd.github.raw+json"), cache: "no-store" });
        if (!r2.ok) throw new Error(this.err(r2));
        raw = await r2.text();
      }
      return { raw, sha: j.sha };
    },
    async write(raw, message) {
      const body = { message, content: b64enc(raw), branch: this.cfg.branch };
      if (this.sha) body.sha = this.sha;
      const r = await fetch(this.url(), { method: "PUT", headers: Object.assign(this.headers(), { "Content-Type": "application/json" }), body: JSON.stringify(body) });
      const j = await r.json().catch(() => null);
      if (r.status === 409 || (r.status === 422 && /sha/i.test((j && j.message) || ""))) { const e = new Error("conflicto"); e.conflict = true; throw e; }
      if (!r.ok) throw new Error(this.err(r, j));
      this.sha = j.content.sha;
    },
    // Trae la copia de GitHub. first=true al abrir la página: si el archivo no existe, sube la copia local.
    async pull(first) {
      if (!this.cfg || this.busy || this.pending.length) return false;
      this.busy = true;
      try {
        if (first) this.set("connecting");
        const remote = await this.read();
        if (!remote) {
          await this.write(memState, "Firmit5 Lab: datos iniciales");
          this.set("saved", "Archivo creado en GitHub con los datos actuales.");
          return false;
        }
        const changed = remote.sha !== this.sha;
        this.sha = remote.sha;
        if (changed) { keep(py.globals.get("boot")(remote.raw, localIso())); }
        this.set("saved", first ? "Datos leídos desde GitHub." : "");
        return changed && !first;
      } catch (e) { this.set("error", e.message); return false; }
      finally { this.busy = false; }
    },
    queue(uid, op, payload) {
      if (!this.cfg) return;
      this.pending.push({ uid, op, payload: JSON.stringify(payload || {}), at: localIso() });
      this.set("pending");
      clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 1200);
    },
    async flush() {
      if (!this.cfg || !this.pending.length) return;
      if (this.busy) { clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 800); return; }
      this.busy = true; this.set("saving");
      const batch = this.pending.slice();
      const ops = [...new Set(batch.map((x) => x.op))].join(", ");
      try {
        try { await this.write(memState, `Firmit5 Lab: ${ops}`); }
        catch (e) {
          if (!e.conflict) throw e;
          // Otro equipo guardó antes: se toman sus datos y se vuelven a aplicar los cambios de este equipo.
          const remote = await this.read();
          this.sha = remote ? remote.sha : null;
          const overwrite = batch.some((x) => x.op === "import" || x.op === "reset");
          if (remote && !overwrite) {
            let raw = py.globals.get("boot")(remote.raw, localIso());
            for (const it of batch) if (it.op !== "login") raw = py.globals.get("replay")(raw, it.uid, it.op, it.payload, it.at);
            keep(raw);
          }
          await this.write(memState, `Firmit5 Lab: ${ops} (combinado con cambios de otro equipo)`);
          this.changed.forEach((f) => f());
        }
        this.pending.splice(0, batch.length);
        this.set(this.pending.length ? "pending" : "saved");
      } catch (e) { this.set("error", e.message); }
      finally { this.busy = false; if (this.pending.length && this.status.state !== "error") { clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 1200); } }
    },
  };
  window.addEventListener("beforeunload", (e) => { if (GH.cfg && (GH.pending.length || GH.busy)) { GH.flush(); e.preventDefault(); e.returnValue = ""; } });
  setInterval(async () => { if (GH.cfg && py && document.visibilityState === "visible" && await GH.pull(false)) GH.changed.forEach((f) => f()); }, 30000);

  // Funciones que usa la interfaz
  Api.sync = {
    available: () => Api.mode === "browser",
    config: () => (GH.cfg ? Object.assign({}, GH.cfg, { token: GH.cfg.token ? "•".repeat(8) + GH.cfg.token.slice(-4) : "" }) : null),
    status: () => GH.status,
    onStatus: (fn) => { GH.listeners.push(fn); fn(GH.status); },
    async connect(c) {
      const cfg = { owner: (c.owner || "").trim(), repo: (c.repo || "").trim(), branch: (c.branch || "main").trim(), path: (c.path || "estado.json").trim().replace(/^\/+/, ""), token: (c.token || "").trim() || (GH.cfg && GH.cfg.token) };
      if (!cfg.owner || !cfg.repo || !cfg.token) return { ok: false, error: "Complete usuario, repositorio y token." };
      if (GH.pending.length) await GH.flush();
      const prev = GH.cfg; GH.cfg = cfg; GH.sha = null;
      try {
        const remote = await GH.read();
        if (remote) { GH.sha = remote.sha; keep(py.globals.get("boot")(remote.raw, localIso())); GH.set("saved", "Conectado. Se cargaron los datos guardados en GitHub."); }
        else { await GH.write(memState, "Firmit5 Lab: datos iniciales"); GH.set("saved", "Conectado. Se creó el archivo con los datos de este navegador."); }
      } catch (e) { GH.cfg = prev; GH.set(prev ? "error" : "off", e.message); return { ok: false, error: e.message }; }
      store.set(GKEY, JSON.stringify(cfg));
      GH.changed.forEach((f) => f());
      return { ok: true, message: GH.status.message };
    },
    disconnect() { GH.cfg = null; GH.sha = null; GH.pending = []; store.del(GKEY); GH.set("off"); return { ok: true, message: "Este equipo ya no guarda en GitHub. Los datos quedan solo en este navegador." }; },
    async saveNow() { if (!GH.cfg) return { ok: false, error: "No hay conexión con GitHub." }; if (!GH.pending.length) GH.pending.push({ uid: "", op: "guardado manual", payload: "{}", at: localIso() }); await GH.flush(); return GH.status.state === "error" ? { ok: false, error: GH.status.message } : { ok: true, message: "Datos guardados en GitHub." }; },
    async reload() { if (!GH.cfg) return { ok: false, error: "No hay conexión con GitHub." }; GH.sha = null; await GH.pull(false); GH.changed.forEach((f) => f()); return GH.status.state === "error" ? { ok: false, error: GH.status.message } : { ok: true, message: "Datos actualizados desde GitHub." }; },
  };

  const Browser = {
    login: async (u, p) => { const r = pcall("login", { username: u, password: p }); if (r.ok) store.sset(SKEY, r.uid); return r; },
    logout: async () => { store.sdel(SKEY); return { ok: true }; },
    state: async () => (store.sget(SKEY) ? pcall("state") : { ok: false, error: "Sesión no iniciada." }),
    act: async (a, p) => pcall(a, p),
    file: async (id) => pcall("file", { id }),
    exportData: async () => {
      const r = pcall("export");
      if (!r.ok) return r;
      download(new Blob([JSON.stringify(r.data, null, 2)], { type: "application/json" }), "firmit5_lab_copia.json");
      return { ok: true, message: "Copia descargada." };
    },
    importData: async (obj) => {
      if (!obj || !obj.config || !obj.users || !obj.patients || !obj.visits) return { ok: false, error: "El archivo no es una copia válida de Firmit5 Lab." };
      if (!obj.users.some((x) => x.role === "admin" && x.active)) return { ok: false, error: "La copia debe incluir al menos un administrador activo." };
      keep(py.globals.get("boot")(JSON.stringify(obj), localIso())); store.sdel(SKEY); GH.queue("", "import", {});
      return { ok: true, message: "Datos importados. Vuelva a ingresar." };
    },
    reset: async () => { store.del(KEY); keep(py.globals.get("boot")(null, localIso())); store.sdel(SKEY); GH.queue("", "reset", {}); return { ok: true, message: "Datos de demostración restaurados. Vuelva a ingresar." }; },
  };

  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // Contenido de un archivo como URL utilizable en <img>, <iframe> o descarga
  Api.fileUrl = async function (f) {
    if (f.url) return BASE + f.url;
    const r = await Api.file(f.id);
    if (!r.ok) throw new Error(r.error || "No se pudo abrir el archivo.");
    return r.file.url ? BASE + r.file.url : r.file.data;
  };
  Api.maxFile = () => (Api.mode === "browser" ? BROWSER_MAX_FILE : 4 * 1024 * 1024);
  // Avisar cuando otra pestaña (consola o portal) cambia los datos
  Api.onExternalChange = function (fn) {
    GH.changed.push(fn);
    if (Api.mode === "browser") {
      window.addEventListener("storage", (e) => { if (e.key === KEY && e.newValue) { memState = e.newValue; fn(); } });
    } else {
      setInterval(() => { if (document.visibilityState === "visible") fn(); }, 20000);
    }
  };

  Api.init = async function (progress) {
    try {
      const r = await fetch(BASE + "api/ping", { cache: "no-store" });
      if (r.ok && (await r.json()).mode === "server") { Object.assign(Api, Server); Api.mode = "server"; return; }
    } catch (e) { /* sin servidor: modo navegador */ }
    await loadPy(progress);
    Object.assign(Api, Browser); Api.mode = "browser";
  };
  window.Api = Api;
})();
