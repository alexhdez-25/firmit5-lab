"""Motor de Firmit5 Lab: toda la lógica de negocio y las reglas de operación.

Es Python puro (solo biblioteca estándar). Lo usa el servidor Flask en el PC local
y Pyodide en el navegador para la demostración en GitHub Pages.
"""
import copy
import datetime as _dt
import hashlib
import hmac
import os
import re

SCHEMA = 2          # versión del formato de datos; una versión menor se reemplaza por la demo nueva
ACTIVE = ("agendado", "en espera", "triaje")

# ------------------------------------------------------------ reloj
# En el servidor local se usa la hora del PC. En el navegador (Pyodide) la interfaz envía
# la fecha y hora local del visitante en cada llamada, porque Pyodide trabaja en UTC.
CLOCK = None
# Tamaño máximo de un archivo adjunto. El servidor local admite más que el navegador,
# donde todo se guarda en el almacenamiento local.
MAX_FILE_BYTES = 4 * 1024 * 1024
ALLOWED_MIME = {"application/pdf": "PDF", "image/gif": "GIF", "image/png": "PNG", "image/jpeg": "JPG"}


def set_clock(iso):
    global CLOCK
    CLOCK = _dt.datetime.fromisoformat(iso) if iso else None


def now():
    return CLOCK or _dt.datetime.now()


DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]


def d_label(d):
    return f"{DIAS[d.weekday()]} {d.day} de {MESES[d.month - 1]} de {d.year}"


def d_short(d):
    return f"{DIAS[d.weekday()][:3].capitalize()} {d.day} {MESES[d.month - 1][:3]}"


def d_parse(x):
    if not isinstance(x, str) or not re.match(r"^\d{4}-\d{2}-\d{2}$", x):
        raise ActionError("Fecha no válida.")
    return _dt.date.fromisoformat(x)


def add_business_days(d, n):
    while n > 0:
        d += _dt.timedelta(days=1)
        if d.weekday() < 5:
            n -= 1
    return d


def mins(t):
    if not isinstance(t, str) or not re.match(r"^\d{2}:\d{2}$", t):
        raise ActionError("Hora no válida (use HH:MM).")
    h, m = int(t[:2]), int(t[3:])
    if h > 23 or m > 59:
        raise ActionError("Hora no válida (use HH:MM).")
    return h * 60 + m


def hhmm(n):
    return "%02d:%02d" % (n // 60, n % 60)


def upgrade(state, seed_fn):
    """Devuelve (estado, reemplazado). Un estado de una versión anterior se reemplaza por la demo nueva."""
    if not state or state.get("version", 1) < SCHEMA:
        return seed_fn(now().date()), True
    return state, False


ROLES = {
    "admin": "Administración",
    "direccion": "Dirección",
    "medico": "Médico",
    "enfermeria": "Enfermería",
    "recepcion": "Recepción y caja",
    "paciente": "Paciente",
}

# Vistas de la consola del centro que puede abrir cada rol. El paciente usa su propio portal.
VIEWS = {
    "admin": ["inicio", "recepcion", "clinica", "historial", "mensajes", "direccion", "admin"],
    "direccion": ["inicio", "recepcion", "direccion"],
    "medico": ["inicio", "clinica", "historial", "mensajes"],
    "enfermeria": ["inicio", "clinica", "historial"],
    "recepcion": ["inicio", "recepcion"],
    "paciente": ["portal"],
}
CLINICAL = {"medico", "enfermeria", "admin"}

# Acciones permitidas por rol
PERMS = {
    "book": {"paciente", "recepcion", "admin"},
    "cancel": {"paciente", "recepcion", "admin"},
    "bp": {"paciente", "admin"},
    "tele": {"paciente", "admin"},
    "data_request": {"paciente", "recepcion", "admin"},
    "arrive": {"recepcion", "admin"},
    "pay": {"recepcion", "admin"},
    "new_patient": {"recepcion", "admin"},
    "claim": {"recepcion", "admin"},
    "claim_status": {"recepcion", "direccion", "admin"},
    "triage": {"enfermeria", "medico", "admin"},
    "open": {"medico", "enfermeria", "admin"},
    "save_note": {"medico", "admin"},
    "consent": {"medico", "admin"},
    "rx": {"medico", "admin"},
    "lab": {"medico", "admin"},
    "vig": {"medico", "admin"},
    "sign": {"medico", "admin"},
    # historial médico
    "hist_save": {"medico", "admin"},
    "hist_evo": {"medico", "enfermeria", "admin"},
    "bg_save": {"medico", "admin"},
    "report_save": {"medico", "admin"},
    "report_share": {"medico", "admin"},
    "ref_send": {"medico", "admin"},
    "ref_update": {"medico", "recepcion", "admin"},
    # comunicación médico-paciente
    "msg_send": {"paciente", "medico", "admin"},
    "msg_read": {"paciente", "medico", "admin"},
}
ADMIN_ACTIONS = {"cfg", "user_save", "user_pw", "user_toggle", "room_save", "service_save", "cie_save",
                 "drug_save", "patient_save", "reset_week", "dest_save"}
REF_STATES = ["Enviada", "Recibida", "Cita asignada", "Atendida"]
RISKS = ("Bajo", "Moderado", "Alto")
TRENDS = ("Mejora", "Estable", "Empeora")


class ActionError(Exception):
    """Error que se muestra al usuario tal cual."""


NATIVE_PBKDF2 = hasattr(hashlib, "pbkdf2_hmac")
# En el servidor (CPython) se usan 120 000 iteraciones. En el navegador (Pyodide no trae
# pbkdf2_hmac nativo) se usa una implementación en Python puro con menos iteraciones,
# suficiente para una demostración con datos ficticios.
ITERATIONS = 120_000 if NATIVE_PBKDF2 else 3_000


def _pbkdf2(password, salt, iterations):
    if NATIVE_PBKDF2:
        return hashlib.pbkdf2_hmac("sha256", password, salt, iterations)
    inner, outer = hashlib.sha256(), hashlib.sha256()
    key = password if len(password) <= 64 else hashlib.sha256(password).digest()
    key = key.ljust(64, b"\0")
    inner.update(bytes(x ^ 0x36 for x in key))
    outer.update(bytes(x ^ 0x5C for x in key))

    def prf(msg):
        i, o = inner.copy(), outer.copy()
        i.update(msg)
        o.update(i.digest())
        return o.digest()

    u = prf(salt + b"\x00\x00\x00\x01")
    acc = int.from_bytes(u, "big")
    for _ in range(iterations - 1):
        u = prf(u)
        acc ^= int.from_bytes(u, "big")
    return acc.to_bytes(32, "big")


def hash_pw(password, salt=None, iterations=None):
    """Devuelve 'iteraciones$sal$hash'."""
    salt = salt or os.urandom(16).hex()
    iterations = iterations or ITERATIONS
    dk = _pbkdf2(password.encode(), bytes.fromhex(salt), iterations)
    return f"{iterations}${salt}${dk.hex()}"


def check_pw(password, stored):
    parts = (stored or "").split("$")
    if len(parts) == 2:          # formato anterior sal$hash
        parts = ["120000"] + parts
    if len(parts) != 3:
        return False
    try:
        iterations = int(parts[0])
    except ValueError:
        return False
    return hmac.compare_digest(hash_pw(password, parts[1], iterations), "$".join(parts))


def now_hms():
    return now().strftime("%d/%m %H:%M:%S")


def now_iso():
    return now().replace(microsecond=0).isoformat()


class Engine:
    def __init__(self, state):
        self.s = state
        for k in ("history", "reports", "files", "referrals", "messages", "destinations"):
            self.s.setdefault(k, [])

    # ------------------------------------------------------------ ayuda
    def _find(self, coll, key, val):
        for x in self.s[coll]:
            if x.get(key) == val:
                return x
        return None

    def user(self, uid):
        return self._find("users", "id", uid)

    def patient(self, pid):
        p = self._find("patients", "id", pid)
        if not p:
            raise ActionError("Paciente no encontrado.")
        return p

    def visit(self, vid):
        v = self._find("visits", "id", vid)
        if not v:
            raise ActionError("Atención no encontrada.")
        return v

    def problem(self, hid):
        h = self._find("history", "id", hid)
        if not h:
            raise ActionError("Problema de salud no encontrado.")
        return h

    def service(self, sid):
        return self._find("services", "id", sid) or {"name": "Servicio", "price": 0.0, "procedure": False}

    def log(self, who, what, ref):
        self.s["audit"].append([now_hms(), who, what, ref])

    def next_id(self, kind, prefix, width=0):
        self.s["seq"][kind] = self.s["seq"].get(kind, 0) + 1
        n = self.s["seq"][kind]
        return f"{prefix}{str(n).zfill(width) if width else n}"

    def _pid_for(self, u, p):
        """Paciente sobre el que actúa el usuario: el propio si es paciente."""
        return u.get("patient") if u["role"] == "paciente" else p.get("pid")

    def _txt(self, p, key, maxlen=4000):
        return str(p.get(key) or "").strip()[:maxlen]

    # ------------------------------------------------------------ agenda
    def today(self):
        return now().date()

    def workdays(self):
        return self.s["config"].get("workdays", [0, 1, 2, 3, 4, 5])

    def open_days(self, n=6):
        """Próximos n días de atención, empezando hoy si aún queda horario."""
        c = self.s["config"]
        d, out = self.today(), []
        if d.weekday() not in self.workdays() or now().hour * 60 + now().minute >= mins(c.get("close", "19:00")) - int(c["slot_minutes"]):
            d += _dt.timedelta(days=1)
        while len(out) < n:
            if d.weekday() in self.workdays():
                out.append(d)
            d += _dt.timedelta(days=1)
        return out

    def busy(self, date, room):
        return {v["time"] for v in self.s["visits"] if v.get("date") == date and v.get("room") == room and v["st"] != "cancelada"}

    def free_slots(self, date, room):
        c = self.s["config"]
        step = int(c["slot_minutes"])
        start, end = mins(c.get("open", "07:00")), mins(c.get("close", "19:00"))
        taken = self.busy(date, room)
        limit = now().hour * 60 + now().minute if date == self.today().isoformat() else -1
        return [hhmm(t) for t in range(start, end - step + 1, step) if hhmm(t) not in taken and t > limit]

    def check_slot(self, date_s, time_, room, pid=None):
        d = d_parse(date_s)
        c = self.s["config"]
        t = mins(time_)
        if d < self.today():
            raise ActionError("No se puede agendar en una fecha pasada.")
        if d.weekday() not in self.workdays():
            raise ActionError("El centro no atiende ese día.")
        if not mins(c.get("open", "07:00")) <= t <= mins(c.get("close", "19:00")) - int(c["slot_minutes"]):
            raise ActionError(f"Fuera del horario de atención ({c.get('open', '07:00')}–{c.get('close', '19:00')}).")
        if d == self.today() and t <= now().hour * 60 + now().minute:
            raise ActionError("Esa hora ya pasó. Elija una hora posterior.")
        if time_ in self.busy(date_s, room):
            raise ActionError("Ese horario ya está ocupado. Elija otro.")
        if pid and any(v["pid"] == pid and v.get("date") == date_s and v["st"] in ACTIVE for v in self.s["visits"]):
            raise ActionError("El paciente ya tiene una cita ese día.")
        return d

    def sort_visits(self):
        self.s["visits"].sort(key=lambda v: (v.get("date", ""), v["time"]))

    def ensure_passwords(self, defaults):
        """Asigna contraseñas iniciales a usuarios sin contraseña."""
        for u in self.s["users"]:
            if not u.get("pw"):
                u["pw"] = hash_pw(defaults.get(u["username"], "demo123"))

    # ------------------------------------------------------------ acceso
    def login(self, username, password, portal="consola"):
        u = self._find("users", "username", (username or "").strip().lower())
        if not u or not u.get("active") or not check_pw(password or "", u.get("pw")):
            raise ActionError("Usuario o contraseña incorrectos.")
        if portal == "paciente" and u["role"] != "paciente":
            raise ActionError("Este acceso es solo para pacientes. El personal ingresa por la consola del centro.")
        if portal != "paciente" and u["role"] == "paciente":
            raise ActionError("Los pacientes ingresan por el portal del paciente.")
        return self.public_user(u)

    def public_user(self, u):
        return {"id": u["id"], "username": u["username"], "name": u["name"], "role": u["role"],
                "role_name": ROLES[u["role"]], "views": VIEWS[u["role"]], "patient": u.get("patient"), "room": u.get("room")}

    def _strip_files(self, files):
        return [{k: v for k, v in f.items() if k != "data"} for f in files]

    def public_state(self, uid):
        u = self.user(uid)
        st = copy.deepcopy(self.s)
        for x in st["users"]:
            x.pop("pw", None)
        st["files"] = self._strip_files(st["files"])
        role = u["role"] if u else None
        if role == "paciente":
            pid = u.get("patient")
            pat = self._find("patients", "id", pid)
            st["patients"] = [p for p in st["patients"] if p["id"] == pid]
            st["visits"] = [v for v in st["visits"] if v["pid"] == pid]
            st["audit"], st["claims"], st["notifications"] = [], [], []
            st["data_requests"] = [r for r in st["data_requests"] if r["pid"] == pid]
            st["users"] = [{"id": x["id"], "name": x["name"], "role": x["role"]} for x in st["users"] if x["role"] == "medico"]
            st["history"] = [self._patient_problem(h) for h in st["history"] if h["pid"] == pid]
            shared = [r for r in st["reports"] if r["pid"] == pid and r.get("shared")]
            st["reports"] = [{k: r.get(k) for k in ("id", "pid", "problem", "date", "type", "title", "patient_text", "files", "chart", "author")} for r in shared]
            st["referrals"] = [{k: r.get(k) for k in ("id", "pid", "dest", "specialty", "priority", "status", "sent", "appt", "problem")} for r in st["referrals"] if r["pid"] == pid]
            st["messages"] = [m for m in st["messages"] if m["pid"] == pid]
            allowed = self._patient_file_ids(pid)
            st["files"] = [f for f in st["files"] if f["id"] in allowed]
            st["destinations"] = [{"id": d["id"], "name": d["name"], "kind": d.get("kind")} for d in st["destinations"]]
            st["unread"] = sum(1 for m in st["messages"] if uid not in m.get("read", []))
            st["my_doctor"] = pat.get("doctor") if pat else None
        else:
            if role not in CLINICAL:
                st["history"], st["reports"], st["messages"] = [], [], []
                st["files"] = []
                if role != "recepcion":
                    st["referrals"] = []
                else:  # recepción gestiona la logística de las derivaciones, sin el contenido clínico
                    st["referrals"] = [{k: r.get(k) for k in ("id", "pid", "dest", "specialty", "priority", "status", "sent", "appt", "history")} for r in st["referrals"]]
            if role == "enfermeria":
                st["messages"] = []
            st["unread"] = self.unread_for(u) if u else 0
        days = self.open_days(6)
        rooms = [r["id"] for r in self.s["rooms"] if r.get("doctor") and r.get("active")]
        if role == "paciente":
            pat = self._find("patients", "id", u.get("patient"))
            rooms = [self._doctor_room(pat.get("doctor"))] if pat else []
        st["now"] = {"date": self.today().isoformat(), "time": now().strftime("%H:%M"), "label": d_label(self.today()), "iso": now_iso()}
        st["days"] = [{"date": d.isoformat(), "short": d_short(d), "label": d_label(d)} for d in days]
        st["agenda"] = {d.isoformat(): {r: self.free_slots(d.isoformat(), r) for r in rooms} for d in days}
        st["me"] = self.public_user(u) if u else None
        st["roles"] = ROLES
        st["limits"] = {"max_file": MAX_FILE_BYTES, "mime": list(ALLOWED_MIME)}
        if u and role != "paciente":
            st["kpis"] = self.kpis(u)
        return st

    def _patient_problem(self, h):
        return {"id": h["id"], "pid": h["pid"], "code": h.get("code"), "plain": h.get("plain") or h.get("title"), "category": h.get("category"),
                "status": h.get("status"), "onset": h.get("onset"), "patient_summary": h.get("patient_summary", ""),
                "patient_treatment": h.get("patient_treatment", ""), "patient_alerts": h.get("patient_alerts", ""), "next_control": h.get("next_control"),
                "evolution": [{"date": e["date"], "trend": e.get("trend"), "patient_note": e["patient_note"]} for e in h.get("evolution", []) if e.get("patient_note")]}

    def _patient_file_ids(self, pid):
        ids = set()
        for r in self.s["reports"]:
            if r["pid"] == pid and r.get("shared"):
                ids.update(r.get("files", []))
        for m in self.s["messages"]:
            if m["pid"] == pid:
                ids.update(m.get("files", []))
        return ids

    def unread_for(self, u):
        if not u or u["role"] not in ("medico", "admin"):
            return 0
        mine = {p["id"] for p in self.s["patients"] if u["role"] == "admin" or p.get("doctor") == u["id"]}
        return sum(1 for m in self.s["messages"] if m["pid"] in mine and m.get("role") == "paciente" and u["id"] not in m.get("read", []))

    def file_get(self, uid, fid):
        """Devuelve el archivo completo (con su contenido) si el usuario puede verlo."""
        u = self.user(uid)
        if not u or not u.get("active"):
            raise ActionError("Sesión no válida. Vuelva a ingresar.")
        f = self._find("files", "id", fid)
        if not f:
            raise ActionError("Archivo no encontrado.")
        if u["role"] == "paciente":
            if fid not in self._patient_file_ids(u.get("patient")):
                raise ActionError("No tiene acceso a este archivo.")
        elif u["role"] not in CLINICAL:
            raise ActionError("Su perfil no tiene acceso a documentos clínicos.")
        return dict(f)

    # ------------------------------------------------------------ acciones
    def do(self, uid, action, p=None):
        p = p or {}
        u = self.user(uid)
        if not u or not u.get("active"):
            raise ActionError("Sesión no válida. Vuelva a ingresar.")
        role = u["role"]
        if action in ADMIN_ACTIONS:
            if role != "admin":
                raise ActionError("Solo el administrador puede hacer este cambio.")
        elif role not in PERMS.get(action, set()):
            raise ActionError("Su perfil no tiene permiso para esta acción.")
        fn = getattr(self, "a_" + action, None)
        if not fn:
            raise ActionError("Acción desconocida.")
        msg = fn(u, p)
        return {"ok": True, "message": msg or "Listo."}

    # ---- paciente
    def a_book(self, u, p):
        pid = self._pid_for(u, p)
        pat = self.patient(pid)
        time_ = p.get("time")
        if not time_:
            raise ActionError("Elija una hora.")
        date_s = p.get("date") or self.today().isoformat()
        room = self._doctor_room(pat.get("doctor"))
        d = self.check_slot(date_s, time_, room, pid)
        svc = p.get("service") or "S-CON"
        if not self.service(svc).get("active", True):
            raise ActionError("Ese servicio no está disponible.")
        vid = self.next_id("visit", "V")
        self.s["visits"].append({"id": vid, "pid": pid, "date": date_s, "time": time_, "reason": (p.get("reason") or "Consulta").strip()[:120],
                                 "service": svc, "st": "agendado", "paid": False, "dte": None, "vitals": None, "dx": None,
                                 "note": "", "consent": False, "room": room, "source": "app" if u["role"] == "paciente" else "recepcion"})
        self.sort_visits()
        self.log(u["name"], f"agendó cita para el {d_short(d)} a las {time_}", pid)
        rem = " Recordatorios programados 24 h y 2 h antes." if pat.get("consent_reminders") else ""
        cuando = "hoy" if d == self.today() else f"el {d_label(d)}"
        return f"Cita confirmada {cuando} a las {time_}. Precio: {self.price_text(self.service(svc)['price'])}.{rem}"

    def a_cancel(self, u, p):
        v = self.visit(p.get("vid"))
        if u["role"] == "paciente" and v["pid"] != u.get("patient"):
            raise ActionError("Esa cita no es suya.")
        if v["st"] != "agendado":
            raise ActionError("Solo se cancela una cita que aún no ha llegado.")
        v["st"] = "cancelada"
        self.log(u["name"], f"canceló la cita del {v.get('date')} {v['time']}", v["id"])
        return "Cita cancelada. El horario quedó libre."

    def _doctor_room(self, doctor):
        for r in self.s["rooms"]:
            if r.get("doctor") == doctor:
                return r["id"]
        return "C2"

    def a_bp(self, u, p):
        val = (p.get("value") or "").strip()
        parts = val.split("/")
        if len(parts) != 2 or not all(x.isdigit() and 2 <= len(x) <= 3 for x in parts):
            raise ActionError("Escriba la presión como 128/82.")
        pat = self.patient(self._pid_for(u, p))
        pat.setdefault("bp", []).insert(0, [self.today().isoformat(), now().strftime("%H:%M"), val])
        self.log(u["name"], "registró presión arterial en casa", pat["id"])
        return "Presión guardada. Su médico la verá en su historial."

    def a_tele(self, u, p):
        self.log(u["name"], "solicitó teleconsulta", u.get("patient") or "")
        return "Solicitud enviada. Su médico responderá hoy y decidirá si debe venir en persona."

    def a_data_request(self, u, p):
        pid = self._pid_for(u, p)
        self.patient(pid)
        rid = self.next_id("datareq", "SD-", 3)
        kind = p.get("kind") or "Acceso a mis datos"
        due = add_business_days(self.today(), 20)
        self.s["data_requests"].append({"id": rid, "pid": pid, "kind": kind, "due": due.strftime("%d/%m/%Y") + " (20 días hábiles)", "status": "Recibida"})
        self.log(u["name"], "solicitud de " + kind.lower(), pid)
        return f"Solicitud {rid} registrada. Respuesta a más tardar el {due.strftime('%d/%m/%Y')}."

    # ---- recepción
    def a_arrive(self, u, p):
        v = self.visit(p.get("vid"))
        if v["st"] != "agendado":
            raise ActionError("La llegada ya fue registrada.")
        if v.get("date") != self.today().isoformat():
            raise ActionError("La llegada solo se registra el día de la cita.")
        v["st"] = "en espera"
        self.log(u["name"], "registró la llegada, verificó el DUI e informó el precio", v["id"])
        return "Llegada registrada. Enfermería ve al paciente en espera."

    def price_parts(self, price):
        """(subtotal, IVA, total) según la configuración de IVA."""
        cfg = self.s["config"]
        rate = float(cfg.get("iva_rate", 0.13))
        if cfg.get("iva_included"):
            base = round(price / (1 + rate), 2)
            return base, round(price - base, 2), round(price, 2)
        iva = round(price * rate, 2)
        return round(price, 2), iva, round(price + iva, 2)

    def price_text(self, price):
        b, i, t = self.price_parts(price)
        return f"{self.money(t)} (IVA incluido)" if i else self.money(t)

    def a_pay(self, u, p):
        v = self.visit(p.get("vid"))
        if v["st"] != "atendido":
            raise ActionError("Solo se cobra una atención cerrada por el médico.")
        if v["paid"]:
            raise ActionError("Esta atención ya fue cobrada.")
        pat = self.patient(v["pid"])
        svc = self.service(v["service"])
        base, iva, total = self.price_parts(svc["price"])
        self.s["dte_count"] += 1
        n = self.s["dte_count"]
        v["paid"] = True
        v["total"] = total
        v["dte"] = (f"DTE 01 · Factura · Ambiente: pruebas\nN.º de control: DTE-01-F5SV0001-{str(n).zfill(15)}\n"
                    f"Código de generación: 7F3A9C21-4B0E-4D2A-9E61-{100000000000 + n}\nFecha y hora: {now().strftime('%d/%m/%Y %H:%M')}\n"
                    f"Sello de recepción: (respuesta del Ministerio de Hacienda)\nReceptor: {pat['name']}\n"
                    f"{svc['name']}  {self.money(base)}\nIVA {round(float(self.s['config'].get('iva_rate', 0.13)) * 100)} %  {self.money(iva)}\nTotal  {self.money(total)}\n"
                    f"Forma de pago: {p.get('method') or 'Tarjeta'}")
        self.log(u["name"], "emitió DTE", v["id"])
        return f"Cobro registrado: {self.money(total)}. DTE transmitido al Ministerio de Hacienda (ambiente de pruebas)."

    def a_new_patient(self, u, p):
        name = (p.get("name") or "").strip()
        if not name:
            raise ActionError("Indique el nombre completo.")
        if not p.get("consent_data"):
            raise ActionError("Sin consentimiento para tratar datos de salud no se puede abrir el expediente.")
        doctor = p.get("doctor") or "U-MED"
        username = (p.get("username") or "").strip().lower()
        if username:
            if not username.replace(".", "").replace("_", "").isalnum():
                raise ActionError("Usuario no válido: use letras, números, punto o guion bajo.")
            if self._find("users", "username", username):
                raise ActionError("Ese nombre de usuario ya existe.")
            if len(p.get("password") or "") < 6:
                raise ActionError("La contraseña del portal debe tener al menos 6 caracteres.")
        room = self._doctor_room(doctor)
        today = self.today().isoformat()
        if p.get("time"):
            self.check_slot(today, p["time"], room)
        pid = self.next_id("patient", "P-")
        self.s["patients"].append({"id": pid, "name": name, "age": int(p.get("age") or 0), "doc": p.get("doc") or "Ficticio",
                                   "allergy": p.get("allergy") or "", "chronic": [], "doctor": doctor,
                                   "consent_data": True, "consent_reminders": bool(p.get("consent_reminders")),
                                   "consent_promo": bool(p.get("consent_promo")), "bp": [],
                                   "background": {"personal": "", "surgical": "", "family": "", "meds": "", "habits": ""}})
        self.log(u["name"], "abrió expediente nuevo y registró consentimiento", pid)
        extra = ""
        if username:
            uid = self.next_id("user", "U-", 3)
            self.s["users"].append({"id": uid, "username": username, "name": name, "role": "paciente", "active": True, "pw": hash_pw(p["password"]), "patient": pid})
            self.log(u["name"], f"creó acceso al portal para {username}", pid)
            extra = f" Acceso al portal: usuario «{username}»."
        if p.get("time"):
            vid = self.next_id("visit", "V")
            self.s["visits"].append({"id": vid, "pid": pid, "date": today, "time": p["time"], "reason": "Primera consulta", "service": "S-CON",
                                     "st": "en espera", "paid": False, "dte": None, "vitals": None, "dx": None, "note": "",
                                     "consent": False, "room": room, "source": "recepcion"})
            self.sort_visits()
        return f"Paciente {pid} inscrito y asignado a su médico de cabecera.{extra}"

    def a_claim(self, u, p):
        text = (p.get("text") or "").strip()
        if not text:
            raise ActionError("Describa la queja.")
        cid = self.next_id("claim", "Q-", 3)
        self.s["claims"].append({"id": cid, "type": p.get("type") or "Queja", "text": text[:500],
                                 "due": add_business_days(self.today(), 5).strftime("%d/%m/%Y") + " (5 días hábiles)", "status": "Recibida"})
        self.log(u["name"], "registró queja", cid)
        return f"Queja {cid} registrada. Respuesta escrita en 5 días hábiles."

    def a_claim_status(self, u, p):
        c = self._find("claims", "id", p.get("id")) or self._find("data_requests", "id", p.get("id"))
        if not c:
            raise ActionError("Registro no encontrado.")
        c["status"] = p.get("status") or "Respondida"
        self.log(u["name"], "cambió estado a " + c["status"], c["id"])
        return "Estado actualizado."

    # ---- clínica
    def a_open(self, u, p):
        v = self.visit(p.get("vid"))
        self.log(u["name"], "abrió el expediente", v["pid"])
        return "Expediente abierto."

    def a_triage(self, u, p):
        v = self.visit(p.get("vid"))
        if v["st"] == "agendado":
            raise ActionError("El paciente aún no ha llegado: recepción debe registrar la llegada.")
        if v["st"] == "atendido":
            raise ActionError("La atención ya está cerrada.")
        v["vitals"] = {k: str(p.get(k, ""))[:12] for k in ("pa", "fc", "t", "sat", "peso")}
        v["st"] = "triaje"
        self.log(u["name"], "registró signos vitales", v["id"])
        return "Triaje registrado. El paciente queda listo para consulta."

    def a_save_note(self, u, p):
        v = self.visit(p.get("vid"))
        if v["st"] == "atendido":
            raise ActionError("La nota está firmada; solo se corrige por adenda.")
        v["note"] = p.get("note", v["note"])
        v["dx"] = p.get("dx") or v["dx"]
        return "Borrador guardado."

    def a_consent(self, u, p):
        v = self.visit(p.get("vid"))
        if not p.get("confirmed"):
            raise ActionError("Marque la confirmación de la persona.")
        v["consent"] = True
        self.log(u["name"], "archivó consentimiento firmado", v["id"])
        return "Consentimiento registrado y archivado en el expediente."

    def a_rx(self, u, p):
        v = self.visit(p.get("vid"))
        pat = self.patient(v["pid"])
        d = self._find("drugs", "id", p.get("drug"))
        if not d:
            raise ActionError("Elija un medicamento.")
        if d.get("group") and pat.get("allergy") and d["group"].lower() == pat["allergy"].lower():
            raise ActionError(f"Contraindicado: el paciente tiene alergia registrada a {pat['allergy']}.")
        self.log(u["name"], "emitió receta: " + d["name"], v["id"])
        return "Receta emitida y visible en el portal del paciente."

    def a_lab(self, u, p):
        v = self.visit(p.get("vid"))
        self.log(u["name"], "emitió orden de laboratorio (" + (p.get("test") or "hemograma") + ")", v["id"])
        return "Orden enviada al laboratorio aliado."

    def a_vig(self, u, p):
        v = self.visit(p.get("vid"))
        if not v.get("dx") or not self._is_notifiable(v["dx"]):
            raise ActionError("El diagnóstico no es de notificación obligatoria.")
        if any(n["vid"] == v["id"] for n in self.s["notifications"]):
            raise ActionError("La ficha ya fue generada.")
        nid = self.next_id("notif", "VG-", 3)
        self.s["notifications"].append({"id": nid, "vid": v["id"], "dx": v["dx"], "status": "Pendiente de envío"})
        self.log(u["name"], f"generó ficha VIGEPES ({v['dx']})", v["pid"])
        return "Ficha VIGEPES prellenada, con plazo de 24 h para el médico referente."

    def _is_notifiable(self, code):
        c = self._find("cie", "code", code)
        return bool(c and c.get("notifiable"))

    def a_sign(self, u, p):
        v = self.visit(p.get("vid"))
        if v["st"] == "atendido":
            raise ActionError("La nota ya está firmada.")
        if not v.get("vitals"):
            raise ActionError("Falta el triaje de enfermería.")
        note = (p.get("note") or v.get("note") or "").strip()
        dx = p.get("dx") or v.get("dx")
        if not note or not dx:
            raise ActionError("Para firmar, escriba la nota y elija un diagnóstico CIE-10.")
        if self.service(v["service"]).get("procedure") and not v.get("consent"):
            raise ActionError("Procedimiento sin consentimiento escrito: el cierre está bloqueado.")
        v["note"], v["dx"], v["st"] = note, dx, "atendido"
        v["signed_by"], v["signed_at"] = u["id"], now_iso()
        self.log(u["name"], f"firmó la nota de consulta ({dx})", v["id"])
        extra = " Diagnóstico de notificación obligatoria: genere la ficha." if self._is_notifiable(dx) else ""
        return "Consulta cerrada. El paciente pasa a caja." + extra

    # ---- historial médico
    def _files_from(self, u, pid, items):
        """Guarda adjuntos nuevos ({name, mime, data}) y devuelve sus códigos."""
        ids = []
        for it in (items or [])[:6]:
            mime = (it.get("mime") or "").lower()
            data = it.get("data") or ""
            name = (it.get("name") or "archivo").strip()[:80]
            if mime not in ALLOWED_MIME:
                raise ActionError(f"Formato no admitido ({name}). Use PDF, GIF, PNG o JPG.")
            prefix = f"data:{mime};base64,"
            if not data.startswith(prefix):
                raise ActionError(f"El archivo {name} no se pudo leer.")
            size = (len(data) - len(prefix)) * 3 // 4
            if size > MAX_FILE_BYTES:
                raise ActionError(f"El archivo {name} supera el máximo de {MAX_FILE_BYTES // 1024:,} KB.".replace(",", "."))
            fid = self.next_id("file", "F-", 4)
            self.s["files"].append({"id": fid, "name": name, "mime": mime, "size": size, "data": data, "pid": pid, "by": u["id"], "at": now_iso()})
            ids.append(fid)
        return ids

    def a_hist_save(self, u, p):
        pid = p.get("pid")
        self.patient(pid)
        title = self._txt(p, "title", 160)
        if not title:
            raise ActionError("Indique el diagnóstico o problema de salud.")
        risk = p.get("risk") or "Bajo"
        if risk not in RISKS:
            raise ActionError("Nivel de riesgo no válido.")
        fields = {"code": self._txt(p, "code", 12).upper(), "title": title, "plain": self._txt(p, "plain", 160) or title,
                  "category": self._txt(p, "category", 60) or "Medicina general", "status": self._txt(p, "status", 30) or "Activo",
                  "risk": risk, "risk_detail": self._txt(p, "risk_detail"), "clinical": self._txt(p, "clinical"),
                  "treatment": self._txt(p, "treatment"), "plan": self._txt(p, "plan"),
                  "patient_summary": self._txt(p, "patient_summary", 1200), "patient_treatment": self._txt(p, "patient_treatment", 1200),
                  "patient_alerts": self._txt(p, "patient_alerts", 800), "next_control": p.get("next_control") or None}
        if fields["next_control"]:
            d_parse(fields["next_control"])
        if p.get("onset"):
            d_parse(p["onset"])
            fields["onset"] = p["onset"]
        if p.get("id"):
            h = self.problem(p["id"])
            if h["pid"] != pid:
                raise ActionError("El problema no corresponde a ese paciente.")
            h.update(fields)
            h["updated"], h["updated_by"] = now_iso(), u["id"]
            self.log(u["name"], f"actualizó el problema de salud {h['code'] or h['title']}", h["id"])
            return "Historial actualizado."
        hid = self.next_id("hist", "H-", 3)
        fields.setdefault("onset", self.today().isoformat())
        self.s["history"].append(dict(fields, id=hid, pid=pid, author=u["id"], created=now_iso(), updated=now_iso(), updated_by=u["id"], evolution=[]))
        self.log(u["name"], f"registró el problema de salud {fields['code'] or title}", hid)
        return f"Problema {hid} agregado al historial."

    def a_hist_evo(self, u, p):
        h = self.problem(p.get("id"))
        text = self._txt(p, "text")
        if not text:
            raise ActionError("Escriba la nota de evolución.")
        trend = p.get("trend") or "Estable"
        if trend not in TRENDS:
            raise ActionError("Tendencia no válida.")
        h.setdefault("evolution", []).append({"id": self.next_id("evo", "E-", 4), "date": now_iso(), "author": u["id"], "role": u["role"],
                                              "text": text, "trend": trend, "patient_note": self._txt(p, "patient_note", 600)})
        if p.get("status"):
            h["status"] = self._txt(p, "status", 30)
        h["updated"], h["updated_by"] = now_iso(), u["id"]
        self.log(u["name"], f"registró evolución ({trend.lower()})", h["id"])
        return "Evolución registrada."

    def a_bg_save(self, u, p):
        pat = self.patient(p.get("pid"))
        bg = pat.setdefault("background", {})
        for k in ("personal", "surgical", "family", "meds", "habits"):
            if k in p:
                bg[k] = self._txt(p, k, 800)
        if "allergy" in p:
            pat["allergy"] = self._txt(p, "allergy", 80)
        self.log(u["name"], "actualizó los antecedentes", pat["id"])
        return "Antecedentes actualizados."

    def a_report_save(self, u, p):
        pid = p.get("pid")
        self.patient(pid)
        title = self._txt(p, "title", 160)
        if not title:
            raise ActionError("Indique el título del informe.")
        prob = p.get("problem") or None
        if prob and self.problem(prob)["pid"] != pid:
            raise ActionError("El problema no corresponde a ese paciente.")
        new_files = self._files_from(u, pid, p.get("uploads"))
        if p.get("id"):
            r = self._find("reports", "id", p["id"])
            if not r or r["pid"] != pid:
                raise ActionError("Informe no encontrado.")
        else:
            r = {"id": self.next_id("report", "IN-", 3), "pid": pid, "date": now_iso(), "author": u["id"], "files": []}
            self.s["reports"].append(r)
        keep = [f for f in (p.get("files") if "files" in p else r.get("files", [])) if self._find("files", "id", f)]
        r.update({"problem": prob, "type": self._txt(p, "type", 40) or "Informe clínico", "title": title,
                  "findings": self._txt(p, "findings"), "conclusion": self._txt(p, "conclusion", 1500),
                  "patient_text": self._txt(p, "patient_text", 1200), "shared": bool(p.get("shared")), "files": keep + new_files})
        if p.get("chart") in ("bp",):
            r["chart"] = p["chart"]
        self.log(u["name"], f"guardó el informe «{title}»" + (f" con {len(new_files)} adjunto(s)" if new_files else ""), r["id"])
        return f"Informe {r['id']} guardado." + (" Visible para el paciente." if r["shared"] else "")

    def a_report_share(self, u, p):
        r = self._find("reports", "id", p.get("id"))
        if not r:
            raise ActionError("Informe no encontrado.")
        r["shared"] = not r.get("shared")
        self.log(u["name"], ("compartió con el paciente" if r["shared"] else "dejó de compartir") + " el informe", r["id"])
        return "El paciente ya puede ver el informe en su portal." if r["shared"] else "El informe ya no es visible para el paciente."

    def a_ref_send(self, u, p):
        pid = p.get("pid")
        pat = self.patient(pid)
        dest = self._find("destinations", "id", p.get("dest"))
        if not dest or not dest.get("active", True):
            raise ActionError("Elija un destino sanitario activo.")
        reason = self._txt(p, "reason", 300)
        summary = self._txt(p, "summary")
        if not reason or not summary:
            raise ActionError("Indique el motivo y el resumen clínico.")
        if not p.get("consent"):
            raise ActionError("Falta la autorización del paciente para compartir sus datos con el destino.")
        prio = p.get("priority") or "Rutina"
        if prio not in ("Rutina", "Preferente", "Urgente"):
            raise ActionError("Prioridad no válida.")
        reps = []
        for rid in p.get("reports") or []:
            r = self._find("reports", "id", rid)
            if not r or r["pid"] != pid:
                raise ActionError("Uno de los informes no corresponde al paciente.")
            reps.append(rid)
        prob = p.get("problem") or None
        if prob and self.problem(prob)["pid"] != pid:
            raise ActionError("El problema no corresponde a ese paciente.")
        fid = self.next_id("ref", "RF-", 3)
        code = "%s-%04d" % (fid.replace("RF-", "F5R"), (len(self.s["referrals"]) * 7919 + 1031) % 10000)
        self.s["referrals"].append({"id": fid, "pid": pid, "problem": prob, "reports": reps, "dest": dest["id"], "specialty": self._txt(p, "specialty", 60) or (dest.get("specialties") or ["Consulta especializada"])[0],
                                    "priority": prio, "reason": reason, "summary": summary, "question": self._txt(p, "question", 800),
                                    "consent": True, "status": "Enviada", "sent": now_iso(), "by": u["id"], "code": code, "appt": None, "reply": "",
                                    "history": [[now_iso(), "Enviada", u["name"]]]})
        self.log(u["name"], f"derivó a {dest['name']} con {len(reps)} informe(s)", fid)
        return f"Derivación {fid} enviada a {dest['name']} por {dest.get('channel', 'canal seguro')}. Código de acceso: {code}."

    def a_ref_update(self, u, p):
        r = self._find("referrals", "id", p.get("id"))
        if not r:
            raise ActionError("Derivación no encontrada.")
        st = p.get("status") or REF_STATES[min(REF_STATES.index(r["status"]) + 1, len(REF_STATES) - 1)]
        if st not in REF_STATES:
            raise ActionError("Estado no válido.")
        if st == "Cita asignada":
            if not p.get("appt"):
                raise ActionError("Indique la fecha de la cita en el destino.")
            d_parse(p["appt"])
            r["appt"] = p["appt"]
        if st == "Atendida":
            if u["role"] == "recepcion":
                raise ActionError("La contrarreferencia la registra el médico.")
            reply = self._txt(p, "reply")
            if not reply:
                raise ActionError("Registre la contrarreferencia (respuesta del destino).")
            r["reply"] = reply
        r["status"] = st
        r.setdefault("history", []).append([now_iso(), st, u["name"]])
        self.log(u["name"], f"actualizó la derivación a «{st}»", r["id"])
        return f"Derivación {r['id']}: {st}."

    # ---- comunicación médico-paciente
    def a_msg_send(self, u, p):
        pid = self._pid_for(u, p)
        pat = self.patient(pid)
        if u["role"] == "medico" and pat.get("doctor") != u["id"]:
            raise ActionError("Solo el médico de cabecera escribe a este paciente.")
        text = self._txt(p, "text", 2000)
        if not text and not p.get("uploads"):
            raise ActionError("Escriba un mensaje o adjunte un archivo.")
        files = self._files_from(u, pid, p.get("uploads"))
        mid = self.next_id("msg", "M-", 4)
        self.s["messages"].append({"id": mid, "pid": pid, "from": u["id"], "role": u["role"], "name": u["name"], "text": text,
                                   "files": files, "at": now_iso(), "read": [u["id"]]})
        self.log(u["name"], "envió un mensaje" + (f" con {len(files)} adjunto(s)" if files else ""), pid)
        return "Mensaje enviado."

    def a_msg_read(self, u, p):
        pid = self._pid_for(u, p)
        n = 0
        for m in self.s["messages"]:
            if m["pid"] == pid and u["id"] not in m.get("read", []):
                m.setdefault("read", []).append(u["id"])
                n += 1
        return f"{n} mensaje(s) marcados como leídos."

    # ---- administración
    def a_cfg(self, u, p):
        c = self.s["config"]
        for k in ("center", "address", "currency"):
            if k in p:
                c[k] = str(p[k]).strip() or c[k]
        if "open" in p or "close" in p:
            o, cl = p.get("open", c.get("open", "07:00")), p.get("close", c.get("close", "19:00"))
            if mins(o) >= mins(cl):
                raise ActionError("La hora de apertura debe ser anterior a la de cierre.")
            c["open"], c["close"] = o, cl
        if "saturday" in p:
            c["workdays"] = [0, 1, 2, 3, 4] + ([5] if p["saturday"] else [])
        for k in ("slot_minutes", "weekly_capacity"):
            if k in p:
                c[k] = max(1, int(p[k]))
        for k in ("iva_rate", "occupancy_goal"):
            if k in p:
                c[k] = float(p[k])
        if "iva_included" in p:
            c["iva_included"] = bool(p["iva_included"])
        self.log(u["name"], "actualizó la configuración del centro", "config")
        return "Configuración guardada."

    def a_user_save(self, u, p):
        role = p.get("role")
        if role not in ROLES:
            raise ActionError("Rol no válido.")
        username = (p.get("username") or "").strip().lower()
        if not username or not username.replace(".", "").replace("_", "").isalnum():
            raise ActionError("Usuario no válido: use letras, números, punto o guion bajo.")
        name = (p.get("name") or "").strip()
        if not name:
            raise ActionError("Indique el nombre.")
        if p.get("id"):
            x = self.user(p["id"])
            if not x:
                raise ActionError("Usuario no encontrado.")
            other = self._find("users", "username", username)
            if other and other["id"] != x["id"]:
                raise ActionError("Ese nombre de usuario ya existe.")
            if x["id"] == u["id"] and role != "admin":
                raise ActionError("No puede quitarse a sí mismo el rol de administrador.")
            x.update({"username": username, "name": name, "role": role})
        else:
            if self._find("users", "username", username):
                raise ActionError("Ese nombre de usuario ya existe.")
            pw = p.get("password") or ""
            if len(pw) < 6:
                raise ActionError("La contraseña inicial debe tener al menos 6 caracteres.")
            x = {"id": self.next_id("user", "U-", 3), "username": username, "name": name, "role": role, "active": True, "pw": hash_pw(pw)}
            self.s["users"].append(x)
        if role == "paciente":
            pid = p.get("patient")
            self.patient(pid)
            x["patient"] = pid
        if role == "medico" and p.get("room"):
            x["room"] = p["room"]
        self.log(u["name"], f"guardó el usuario {username} ({ROLES[role]})", x["id"])
        return "Usuario guardado."

    def a_user_pw(self, u, p):
        x = self.user(p.get("id"))
        if not x:
            raise ActionError("Usuario no encontrado.")
        pw = p.get("password") or ""
        if len(pw) < 6:
            raise ActionError("La contraseña debe tener al menos 6 caracteres.")
        x["pw"] = hash_pw(pw)
        self.log(u["name"], "cambió la contraseña de " + x["username"], x["id"])
        return "Contraseña actualizada."

    def a_user_toggle(self, u, p):
        x = self.user(p.get("id"))
        if not x:
            raise ActionError("Usuario no encontrado.")
        if x["id"] == u["id"]:
            raise ActionError("No puede desactivar su propio usuario.")
        x["active"] = not x.get("active")
        self.log(u["name"], ("activó" if x["active"] else "desactivó") + " el usuario " + x["username"], x["id"])
        return "Usuario " + ("activado." if x["active"] else "desactivado.")

    def a_room_save(self, u, p):
        name = (p.get("name") or "").strip()
        if not name:
            raise ActionError("Indique el nombre del consultorio.")
        doctor = p.get("doctor") or None
        if doctor:
            d = self.user(doctor)
            if not d or d["role"] != "medico":
                raise ActionError("El responsable debe ser un usuario con rol de médico.")
            for r in self.s["rooms"]:
                if r.get("doctor") == doctor and r["id"] != p.get("id"):
                    r["doctor"] = None
        if p.get("id"):
            r = self._find("rooms", "id", p["id"])
            if not r:
                raise ActionError("Consultorio no encontrado.")
            r.update({"name": name, "doctor": doctor, "active": bool(p.get("active", True))})
        else:
            r = {"id": "C" + str(len(self.s["rooms"]) + 1), "name": name, "doctor": doctor, "active": True}
            self.s["rooms"].append(r)
        self.log(u["name"], "guardó " + name, r["id"])
        return "Consultorio guardado."

    def a_service_save(self, u, p):
        name = (p.get("name") or "").strip()
        try:
            price = round(float(p.get("price")), 2)
        except (TypeError, ValueError):
            raise ActionError("Indique un precio válido.")
        if not name or price < 0:
            raise ActionError("Indique nombre y precio válidos.")
        if p.get("id"):
            s = self._find("services", "id", p["id"])
            if not s:
                raise ActionError("Servicio no encontrado.")
            s.update({"name": name, "price": price, "procedure": bool(p.get("procedure")), "active": bool(p.get("active", True))})
        else:
            s = {"id": "S-" + str(len(self.s["services"]) + 1).zfill(3), "name": name, "price": price, "procedure": bool(p.get("procedure")), "active": True}
            self.s["services"].append(s)
        self.log(u["name"], f"guardó el servicio {name} a {self.money(price)}", s["id"])
        return "Servicio guardado."

    def a_cie_save(self, u, p):
        code = (p.get("code") or "").strip().upper()
        name = (p.get("name") or "").strip()
        if not code or not name:
            raise ActionError("Indique código y descripción.")
        c = self._find("cie", "code", code)
        if c:
            c.update({"name": name, "notifiable": bool(p.get("notifiable"))})
        else:
            self.s["cie"].append({"code": code, "name": name, "notifiable": bool(p.get("notifiable"))})
        self.log(u["name"], f"guardó el diagnóstico {code}", code)
        return "Diagnóstico guardado."

    def a_drug_save(self, u, p):
        name = (p.get("name") or "").strip()
        if not name:
            raise ActionError("Indique el medicamento.")
        if p.get("id"):
            d = self._find("drugs", "id", p["id"])
            if not d:
                raise ActionError("Medicamento no encontrado.")
            d.update({"name": name, "group": (p.get("group") or "").strip()})
        else:
            d = {"id": "D" + str(len(self.s["drugs"]) + 1), "name": name, "group": (p.get("group") or "").strip()}
            self.s["drugs"].append(d)
        self.log(u["name"], "guardó el medicamento " + name, d["id"])
        return "Medicamento guardado."

    def a_patient_save(self, u, p):
        x = self.patient(p.get("id"))
        for k in ("name", "doc", "allergy"):
            if k in p:
                x[k] = str(p[k]).strip()
        if "age" in p:
            x["age"] = int(p["age"] or 0)
        if "chronic" in p:
            x["chronic"] = [c.strip() for c in str(p["chronic"]).split(",") if c.strip()]
        for k in ("consent_reminders", "consent_promo"):
            if k in p:
                x[k] = bool(p[k])
        if p.get("doctor"):
            x["doctor"] = p["doctor"]
        self.log(u["name"], "actualizó datos del paciente", x["id"])
        return "Paciente actualizado."

    def a_dest_save(self, u, p):
        name = self._txt(p, "name", 120)
        if not name:
            raise ActionError("Indique el nombre del destino.")
        specs = [x.strip() for x in str(p.get("specialties") or "").split(",") if x.strip()]
        fields = {"name": name, "kind": self._txt(p, "kind", 60) or "Hospital", "specialties": specs or ["Consulta especializada"],
                  "channel": self._txt(p, "channel", 60) or "Correo seguro", "contact": self._txt(p, "contact", 120), "active": bool(p.get("active", True))}
        if p.get("id"):
            d = self._find("destinations", "id", p["id"])
            if not d:
                raise ActionError("Destino no encontrado.")
            d.update(fields)
        else:
            d = dict(fields, id="DS-" + str(len(self.s["destinations"]) + 1))
            self.s["destinations"].append(d)
        self.log(u["name"], "guardó el destino sanitario " + name, d["id"])
        return "Destino guardado."

    def a_reset_week(self, u, p):
        self.s["week_cons"] = [int(x) for x in p.get("values", self.s["week_cons"])]
        return "Serie actualizada."

    # ------------------------------------------------------------ indicadores
    def money(self, n):
        return ("$" if self.s["config"].get("currency") == "USD" else self.s["config"].get("currency", "") + " ") + f"{n:,.2f}"

    def kpis(self, u=None):
        cfg = self.s["config"]
        today = self.today().isoformat()
        attended = sum(1 for v in self.s["visits"] if v["st"] == "atendido" and v.get("date") == today)
        paid = [v for v in self.s["visits"] if v["paid"] and v.get("date") == today]
        week = self.s["week_cons"][-1] + attended
        return {
            "week": week, "occupancy": week / cfg["weekly_capacity"],
            "today": sum(1 for v in self.s["visits"] if v.get("date") == today and v["st"] != "cancelada"),
            "attended": attended,
            "collected": sum(v.get("total") or self.price_parts(self.service(v["service"])["price"])[2] for v in paid),
            "dte": self.s["dte_count"], "patients": len(self.s["patients"]),
            "pending_notif": sum(1 for n in self.s["notifications"] if n["status"] != "Enviada"),
            "open_claims": sum(1 for c in self.s["claims"] if c["status"] != "Respondida"),
            "open_requests": sum(1 for r in self.s["data_requests"] if r["status"] != "Respondida"),
            "open_referrals": sum(1 for r in self.s["referrals"] if r["status"] != "Atendida"),
            "unread": self.unread_for(u) if u else 0,
        }
