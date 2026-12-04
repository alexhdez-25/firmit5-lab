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
  }
  function pcall(op, payload) {
    const out = JSON.parse(py.globals.get("call")(memState, store.sget(SKEY) || "", op, JSON.stringify(payload || {}), localIso(), PORTAL));
    if (out.raw) {
      keep(out.raw);
      if (storageFull) out.message = (out.message || "") + " Aviso: el almacenamiento del navegador está lleno; este cambio se perderá al cerrar la página.";
    }
    return out;
  }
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
      keep(py.globals.get("boot")(JSON.stringify(obj), localIso())); store.sdel(SKEY);
      return { ok: true, message: "Datos importados. Vuelva a ingresar." };
    },
    reset: async () => { store.del(KEY); keep(py.globals.get("boot")(null, localIso())); store.sdel(SKEY); return { ok: true, message: "Datos de demostración restaurados. Vuelva a ingresar." }; },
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
