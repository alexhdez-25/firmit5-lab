import base64
import datetime as dt
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from firmit5 import engine as eng
from firmit5.engine import Engine, ActionError, upgrade
from firmit5.seed import seed_state, DEMO_PASSWORDS

NOW = "2026-12-02T09:00:00"          # miércoles
PNG = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 200).decode()
PDF = "data:application/pdf;base64," + base64.b64encode(b"%PDF-1.4 demo").decode()


def engine():
    eng.set_clock(NOW)
    e = Engine(seed_state(dt.date(2026, 12, 2)))
    e.ensure_passwords(DEMO_PASSWORDS)
    return e


def uid(e, username):
    return e._find("users", "username", username)["id"]


class TestAcceso(unittest.TestCase):
    def test_login_y_portales(self):
        e = engine()
        self.assertEqual(e.login("admin", "admin123")["role"], "admin")
        with self.assertRaises(ActionError):
            e.login("admin", "mala")
        with self.assertRaises(ActionError):          # el paciente no entra por la consola
            e.login("paciente", "demo123", "consola")
        with self.assertRaises(ActionError):          # el personal no entra por el portal
            e.login("medico", "demo123", "paciente")
        self.assertEqual(e.login("jose.mejia", "demo123", "paciente")["role"], "paciente")

    def test_cada_paciente_ve_solo_lo_suyo(self):
        e = engine()
        st = e.public_state(uid(e, "jose.mejia"))
        self.assertEqual([p["id"] for p in st["patients"]], ["P-0553"])
        self.assertTrue(all(v["pid"] == "P-0553" for v in st["visits"]))
        self.assertTrue(all(h["pid"] == "P-0553" for h in st["history"]))
        self.assertEqual(st["audit"], [])
        self.assertTrue(all("pw" not in u for u in st["users"]))
        h = st["history"][0]
        for k in ("clinical", "risk_detail", "treatment", "plan"):
            self.assertNotIn(k, h)                    # detalle médico no llega al paciente
        self.assertIn("patient_summary", h)
        self.assertTrue(all(ev["patient_note"] for ev in h["evolution"]))
        ids = {r["id"] for r in st["reports"]}
        self.assertNotIn("IN-004", ids)               # informe no compartido
        self.assertTrue(all("findings" not in r for r in st["reports"]))
        self.assertEqual({f["id"] for f in st["files"]}, {"F-0001", "F-0002", "F-0003"})
        self.assertTrue(all(m["pid"] == "P-0553" for m in st["messages"]))

    def test_recepcion_no_ve_contenido_clinico(self):
        e = engine()
        st = e.public_state(uid(e, "recepcion"))
        self.assertEqual(st["history"], [])
        self.assertEqual(st["reports"], [])
        self.assertEqual(st["messages"], [])
        self.assertTrue(all("summary" not in r for r in st["referrals"]))
        with self.assertRaises(ActionError):
            e.file_get(uid(e, "recepcion"), "F-0001")

    def test_archivos_por_permiso(self):
        e = engine()
        self.assertEqual(e.file_get(uid(e, "medico"), "F-0001")["url"], "demo/xray_pre.jpg")
        self.assertTrue(e.file_get(uid(e, "jose.mejia"), "F-0002"))
        with self.assertRaises(ActionError):          # radiografía de otro paciente
            e.file_get(uid(e, "paciente"), "F-0001")


class TestAgenda(unittest.TestCase):
    def test_agenda_en_tiempo_real(self):
        e = engine()
        st = e.public_state(uid(e, "paciente"))
        self.assertEqual(st["now"]["date"], "2026-12-02")
        slots = st["agenda"]["2026-12-02"]["C2"]
        self.assertTrue(all(s > "09:00" for s in slots))
        self.assertNotIn("10:00", st["agenda"][st["days"][1]["date"]]["C2"])   # V5 ocupa ese horario

    def test_agendar_y_cobrar_con_iva(self):
        e = engine()
        r = e.do(uid(e, "paciente"), "book", {"date": "2026-12-02", "time": "11:00", "reason": "Control"})
        self.assertIn("$28.25", r["message"])
        with self.assertRaises(ActionError):
            e.do(uid(e, "carlos.henriquez"), "book", {"date": "2026-12-02", "time": "11:00"})
        v = e.visit("V2")
        rec, med, enf = uid(e, "recepcion"), uid(e, "medico"), uid(e, "enfermeria")
        e.do(enf, "triage", {"vid": "V2", "pa": "120/80", "fc": "70", "t": "36.5", "sat": "98", "peso": "80"})
        e.do(med, "sign", {"vid": "V2", "note": "Yeso íntegro.", "dx": "S52.5"})
        r = e.do(rec, "pay", {"vid": "V2", "method": "Tarjeta"})
        self.assertIn("$22.60", r["message"])          # $20.00 + IVA 13 %
        self.assertIn("IVA 13 %  $2.60", v["dte"])

    def test_receta_bloqueada_por_alergia(self):
        e = engine()
        with self.assertRaises(ActionError):
            e.do(uid(e, "medico"), "rx", {"vid": "V2", "drug": "D2"})       # José es alérgico a AINE


class TestHistorial(unittest.TestCase):
    def test_problema_y_evolucion(self):
        e = engine()
        med = uid(e, "medico")
        r = e.do(med, "hist_save", {"pid": "P-1310", "code": "J06.9", "title": "Faringoamigdalitis aguda", "risk": "Bajo",
                                    "patient_summary": "Tiene una infección de garganta.", "patient_treatment": "Reposo y líquidos."})
        hid = r["message"].split()[1]
        e.do(med, "hist_evo", {"id": hid, "text": "Afebril.", "trend": "Mejora", "patient_note": "Ya no tiene fiebre.", "status": "Resuelto"})
        h = e.problem(hid)
        self.assertEqual(h["status"], "Resuelto")
        self.assertEqual(h["evolution"][-1]["trend"], "Mejora")
        with self.assertRaises(ActionError):
            e.do(med, "hist_save", {"pid": "P-1310", "title": "X", "risk": "Extremo"})
        with self.assertRaises(ActionError):
            e.do(uid(e, "recepcion"), "hist_evo", {"id": hid, "text": "x"})
        e.do(uid(e, "enfermeria"), "hist_evo", {"id": "H-001", "text": "Yeso revisado.", "trend": "Estable"})

    def test_informe_con_imagen_y_compartir(self):
        e = engine()
        med = uid(e, "medico")
        e.do(med, "report_save", {"pid": "P-0553", "problem": "H-001", "type": "Radiografía", "title": "Rx semana 6",
                                  "findings": "Consolidación.", "uploads": [{"name": "rx.png", "mime": "image/png", "data": PNG}]})
        r = e.s["reports"][-1]
        self.assertEqual(len(r["files"]), 1)
        self.assertFalse(r["shared"])
        self.assertNotIn(r["id"], {x["id"] for x in e.public_state(uid(e, "jose.mejia"))["reports"]})
        e.do(med, "report_share", {"id": r["id"]})
        st = e.public_state(uid(e, "jose.mejia"))
        self.assertIn(r["id"], {x["id"] for x in st["reports"]})
        self.assertIn(r["files"][0], {f["id"] for f in st["files"]})
        self.assertNotIn("data", st["files"][-1])        # el contenido se pide aparte
        self.assertTrue(e.file_get(uid(e, "jose.mejia"), r["files"][0])["data"].startswith("data:image/png"))

    def test_adjuntos_validados(self):
        e = engine()
        med = uid(e, "medico")
        with self.assertRaises(ActionError):
            e.do(med, "report_save", {"pid": "P-0553", "title": "X", "uploads": [{"name": "a.exe", "mime": "application/x-msdownload", "data": "data:application/x-msdownload;base64,AAAA"}]})
        old = eng.MAX_FILE_BYTES
        eng.MAX_FILE_BYTES = 50
        try:
            with self.assertRaises(ActionError):
                e.do(med, "report_save", {"pid": "P-0553", "title": "X", "uploads": [{"name": "rx.png", "mime": "image/png", "data": PNG}]})
        finally:
            eng.MAX_FILE_BYTES = old


class TestDerivacion(unittest.TestCase):
    def test_flujo_completo(self):
        e = engine()
        med, rec = uid(e, "medico"), uid(e, "recepcion")
        base = {"pid": "P-0553", "problem": "H-001", "dest": "DS-1", "reason": "Retiro de yeso", "summary": "Fractura distal de radio.", "reports": ["IN-003", "IN-004"]}
        with self.assertRaises(ActionError):           # sin autorización del paciente
            e.do(med, "ref_send", base)
        with self.assertRaises(ActionError):           # informe de otro paciente
            e.do(med, "ref_send", dict(base, consent=True, reports=["IN-005"]))
        r = e.do(med, "ref_send", dict(base, consent=True))
        self.assertIn("Código de acceso", r["message"])
        ref = e.s["referrals"][-1]
        self.assertEqual(ref["status"], "Enviada")
        e.do(rec, "ref_update", {"id": ref["id"]})
        with self.assertRaises(ActionError):
            e.do(rec, "ref_update", {"id": ref["id"], "status": "Cita asignada"})      # falta la fecha
        e.do(rec, "ref_update", {"id": ref["id"], "status": "Cita asignada", "appt": "2026-12-09"})
        with self.assertRaises(ActionError):
            e.do(rec, "ref_update", {"id": ref["id"], "status": "Atendida", "reply": "x"})   # la contrarreferencia es del médico
        e.do(med, "ref_update", {"id": ref["id"], "status": "Atendida", "reply": "Retiro de yeso y fisioterapia 4 semanas."})
        self.assertEqual(ref["status"], "Atendida")
        pst = e.public_state(uid(e, "jose.mejia"))["referrals"][-1]
        self.assertEqual(pst["status"], "Atendida")
        self.assertNotIn("summary", pst)


class TestMensajes(unittest.TestCase):
    def test_canal_medico_paciente(self):
        e = engine()
        pac, med, med2 = uid(e, "paciente"), uid(e, "medico"), uid(e, "medico2")
        self.assertEqual(e.public_state(med)["unread"], 1)
        e.do(pac, "msg_send", {"text": "Adjunto mi registro.", "uploads": [{"name": "registro.pdf", "mime": "application/pdf", "data": PDF}]})
        self.assertEqual(e.public_state(med)["unread"], 2)
        e.do(med, "msg_read", {"pid": "P-1042"})
        self.assertEqual(e.public_state(med)["unread"], 0)
        e.do(med, "msg_send", {"pid": "P-1042", "text": "Puede tomarla en la noche, siempre a la misma hora."})
        self.assertEqual(e.public_state(pac)["unread"], 1)
        with self.assertRaises(ActionError):           # no es su paciente
            e.do(med2, "msg_send", {"pid": "P-1042", "text": "Hola"})
        with self.assertRaises(ActionError):
            e.do(pac, "msg_send", {"text": ""})
        with self.assertRaises(ActionError):           # enfermería no usa el canal
            e.do(uid(e, "enfermeria"), "msg_send", {"pid": "P-1042", "text": "x"})
        self.assertEqual(e.public_state(uid(e, "jose.mejia"))["unread"], 1)


class TestAdministracion(unittest.TestCase):
    def test_solo_admin(self):
        e = engine()
        with self.assertRaises(ActionError):
            e.do(uid(e, "medico"), "dest_save", {"name": "X"})
        e.do(uid(e, "admin"), "dest_save", {"name": "Centro de Imagen", "kind": "Imagenología", "specialties": "Radiología, Ecografía"})
        self.assertEqual(e.s["destinations"][-1]["specialties"], ["Radiología", "Ecografía"])

    def test_actualiza_version_anterior(self):
        s, replaced = upgrade({"version": 1, "users": []}, seed_state)
        self.assertTrue(replaced)
        self.assertEqual(s["version"], 2)
        self.assertTrue(s["history"])


if __name__ == "__main__":
    unittest.main()
