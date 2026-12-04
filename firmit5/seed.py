"""Datos iniciales de la versión lab. Todos los nombres, casos y montos son ficticios.

Las fechas se calculan a partir del día en que se crea la demostración, para que la agenda,
el historial y los mensajes estén siempre al día.
"""
import datetime as _dt

DEMO_PASSWORDS = {
    "admin": "admin123", "direccion": "demo123", "medico": "demo123", "medico2": "demo123",
    "enfermeria": "demo123", "recepcion": "demo123", "paciente": "demo123", "carlos.henriquez": "demo123",
    "jose.mejia": "demo123", "sofia.alvarenga": "demo123", "tutor.portillo": "demo123",
}


def _workday(d, step, workdays=(0, 1, 2, 3, 4, 5)):
    while True:
        d += _dt.timedelta(days=step)
        if d.weekday() in workdays:
            return d


def seed_state(today=None):
    t = today or _dt.date.today()
    D = lambda n: (t + _dt.timedelta(days=n)).isoformat()          # fecha relativa
    T = lambda n, hm: f"{D(n)}T{hm}:00"                               # fecha y hora relativa
    nxt = _workday(t, 1)
    nxt2 = _workday(_workday(nxt, 1), 1)
    work_today = t.weekday() in (0, 1, 2, 3, 4, 5)
    vday = t.isoformat() if work_today else nxt.isoformat()

    return {
        "version": 2,
        "config": {
            "center": "Centro Firmit5 · Escalón",
            "address": "Colonia Escalón, San Salvador (dirección ficticia)",
            "currency": "USD", "open": "07:00", "close": "19:00", "workdays": [0, 1, 2, 3, 4, 5],
            "slot_minutes": 15, "iva_rate": 0.13, "iva_included": False,
            "weekly_capacity": 576, "occupancy_goal": 0.70,
        },
        "users": [
            {"id": "U-ADM", "username": "admin", "name": "Administrador del sistema", "role": "admin", "active": True, "pw": None},
            {"id": "U-DIR", "username": "direccion", "name": "Dr. Ernesto Campos", "role": "direccion", "active": True, "pw": None},
            {"id": "U-MED", "username": "medico", "name": "Dra. Andrea Molina", "role": "medico", "active": True, "pw": None, "room": "C2"},
            {"id": "U-MED2", "username": "medico2", "name": "Dr. Luis Fernando Peña", "role": "medico", "active": True, "pw": None, "room": "C1"},
            {"id": "U-ENF", "username": "enfermeria", "name": "Lic. Rosa Castillo", "role": "enfermeria", "active": True, "pw": None},
            {"id": "U-REC", "username": "recepcion", "name": "Karla Ortiz", "role": "recepcion", "active": True, "pw": None},
            {"id": "U-P1", "username": "paciente", "name": "María José Rivas", "role": "paciente", "active": True, "pw": None, "patient": "P-1042"},
            {"id": "U-P2", "username": "carlos.henriquez", "name": "Carlos Henríquez", "role": "paciente", "active": True, "pw": None, "patient": "P-0877"},
            {"id": "U-P3", "username": "jose.mejia", "name": "José Antonio Mejía", "role": "paciente", "active": True, "pw": None, "patient": "P-0553"},
            {"id": "U-P4", "username": "sofia.alvarenga", "name": "Sofía Alvarenga", "role": "paciente", "active": True, "pw": None, "patient": "P-1310"},
            {"id": "U-P5", "username": "tutor.portillo", "name": "Ana Portillo (responsable de Lucía)", "role": "paciente", "active": True, "pw": None, "patient": "P-1388"},
        ],
        "rooms": [
            {"id": "C1", "name": "Consultorio 1", "doctor": "U-MED2", "active": True},
            {"id": "C2", "name": "Consultorio 2", "doctor": "U-MED", "active": True},
            {"id": "C3", "name": "Consultorio 3", "doctor": None, "active": True},
            {"id": "C4", "name": "Consultorio 4", "doctor": None, "active": True},
            {"id": "ENF", "name": "Enfermería", "doctor": None, "active": True},
        ],
        "services": [
            {"id": "S-CON", "name": "Consulta de medicina general", "price": 25.0, "procedure": False, "active": True},
            {"id": "S-CTL", "name": "Control y revisión de inmovilización", "price": 20.0, "procedure": False, "active": True},
            {"id": "S-OID", "name": "Lavado de oído", "price": 15.0, "procedure": True, "active": True},
            {"id": "S-CUR", "name": "Curación simple", "price": 10.0, "procedure": True, "active": True},
            {"id": "S-TEL", "name": "Teleconsulta", "price": 20.0, "procedure": False, "active": True},
        ],
        "cie": [
            {"code": "J06.9", "name": "Infección aguda de vías respiratorias superiores", "notifiable": False},
            {"code": "I10", "name": "Hipertensión esencial", "notifiable": False},
            {"code": "E11.9", "name": "Diabetes mellitus tipo 2 sin complicaciones", "notifiable": False},
            {"code": "S52.5", "name": "Fractura de la epífisis inferior del radio", "notifiable": False},
            {"code": "A90", "name": "Dengue sin signos de alarma", "notifiable": True},
            {"code": "K29.7", "name": "Gastritis", "notifiable": False},
            {"code": "M54.5", "name": "Lumbago", "notifiable": False},
            {"code": "H61.2", "name": "Cerumen impactado", "notifiable": False},
        ],
        "drugs": [
            {"id": "D1", "name": "Acetaminofén 500 mg, 2 tabletas cada 8 h si hay dolor (máx. 3 g/día)", "group": ""},
            {"id": "D2", "name": "Ibuprofeno 400 mg cada 8 h por 3 días", "group": "AINE"},
            {"id": "D3", "name": "Amoxicilina 500 mg cada 8 h por 7 días", "group": "Penicilina"},
            {"id": "D4", "name": "Losartán 50 mg una vez al día", "group": ""},
            {"id": "D5", "name": "Metformina 850 mg con desayuno y cena", "group": ""},
        ],
        "patients": [
            {"id": "P-1042", "name": "María José Rivas", "age": 38, "doc": "DUI 0451…-2", "allergy": "Penicilina", "chronic": ["Hipertensión"], "doctor": "U-MED",
             "consent_data": True, "consent_reminders": True, "consent_promo": False,
             "bp": [[D(-1), "07:10", "128/82"], [D(-3), "07:05", "130/84"], [D(-5), "07:15", "134/86"], [D(-8), "07:00", "138/88"], [D(-12), "07:20", "142/90"], [D(-15), "07:05", "146/92"]],
             "background": {"personal": "Hipertensión arterial desde 2023.", "surgical": "Cesárea (2016).", "family": "Madre con hipertensión; padre con infarto a los 62 años.",
                            "meds": "Losartán 50 mg cada mañana.", "habits": "No fuma. Camina 3 veces por semana."}},
            {"id": "P-0877", "name": "Carlos Henríquez", "age": 61, "doc": "DUI 0129…-7", "allergy": "", "chronic": ["Diabetes tipo 2"], "doctor": "U-MED",
             "consent_data": True, "consent_reminders": True, "consent_promo": False, "bp": [],
             "background": {"personal": "Diabetes tipo 2 desde 2019. Sobrepeso (IMC 29).", "surgical": "Ninguna.", "family": "Hermano con diabetes tipo 2.",
                            "meds": "Metformina 850 mg dos veces al día.", "habits": "Exfumador (dejó en 2015)."}},
            {"id": "P-0553", "name": "José Antonio Mejía", "age": 45, "doc": "DUI 0333…-1", "allergy": "AINE", "chronic": [], "doctor": "U-MED",
             "consent_data": True, "consent_reminders": False, "consent_promo": False, "bp": [],
             "background": {"personal": "Sin enfermedades crónicas conocidas.", "surgical": "Apendicectomía (2009).", "family": "Sin datos relevantes.",
                            "meds": "Ninguna habitual.", "habits": "Trabaja como mensajero en motocicleta. No fuma."}},
            {"id": "P-1310", "name": "Sofía Alvarenga", "age": 24, "doc": "DUI 0612…-4", "allergy": "", "chronic": [], "doctor": "U-MED2",
             "consent_data": True, "consent_reminders": True, "consent_promo": True, "bp": [],
             "background": {"personal": "Sin antecedentes relevantes.", "surgical": "Ninguna.", "family": "Sin datos relevantes.", "meds": "Ninguna.", "habits": "Actividad física regular."}},
            {"id": "P-1388", "name": "Lucía Portillo", "age": 9, "doc": "Menor (responsable: Ana Portillo)", "allergy": "", "chronic": [], "doctor": "U-MED2",
             "consent_data": True, "consent_reminders": True, "consent_promo": False, "bp": [],
             "background": {"personal": "Vacunación completa según esquema.", "surgical": "Ninguna.", "family": "Sin datos relevantes.", "meds": "Ninguna.", "habits": ""}},
        ],
        "visits": [
            {"id": "V1", "pid": "P-0877", "date": vday, "time": "07:30", "reason": "Control de diabetes", "service": "S-CON", "st": "atendido", "paid": True, "total": 28.25,
             "dte": "DTE 01 · Factura · Ambiente: pruebas\nN.º de control: DTE-01-F5SV0001-000000000000057\nReceptor: Carlos Henríquez\nConsulta de medicina general  $25.00\nIVA 13 %  $3.25\nTotal  $28.25\nForma de pago: Tarjeta",
             "vitals": {"pa": "132/84", "fc": "76", "t": "36.6", "sat": "97", "peso": "82.0"}, "dx": "E11.9",
             "note": "Glucosa capilar 148 mg/dL. Adherente a metformina. Se refuerza plan nutricional.", "consent": False, "room": "C2", "source": "recepcion"},
            {"id": "V2", "pid": "P-0553", "date": vday, "time": "08:15", "reason": "Control de fractura de muñeca (semana 3)", "service": "S-CTL", "st": "en espera", "paid": False, "dte": None,
             "vitals": None, "dx": None, "note": "", "consent": False, "room": "C2", "source": "app"},
            {"id": "V3", "pid": "P-1310", "date": vday, "time": "08:30", "reason": "Dolor de garganta", "service": "S-CON", "st": "triaje", "paid": False, "dte": None,
             "vitals": {"pa": "110/70", "fc": "88", "t": "37.9", "sat": "98", "peso": "58.4"}, "dx": None, "note": "", "consent": False, "room": "C1", "source": "recepcion"},
            {"id": "V4", "pid": "P-1388", "date": vday, "time": "09:15", "reason": "Lavado de oído", "service": "S-OID", "st": "agendado", "paid": False, "dte": None,
             "vitals": None, "dx": None, "note": "", "consent": False, "room": "C1", "source": "recepcion"},
            {"id": "V5", "pid": "P-1042", "date": (nxt if work_today else nxt2).isoformat(), "time": "10:00", "reason": "Control de presión arterial", "service": "S-CON", "st": "agendado", "paid": False, "dte": None,
             "vitals": None, "dx": None, "note": "", "consent": False, "room": "C2", "source": "app"},
            {"id": "V6", "pid": "P-0553", "date": nxt2.isoformat(), "time": "11:30", "reason": "Revisión de yeso", "service": "S-CTL", "st": "agendado", "paid": False, "dte": None,
             "vitals": None, "dx": None, "note": "", "consent": False, "room": "C2", "source": "recepcion"},
        ],
        # ---------------------------------------------------------- historial médico
        "history": [
            {"id": "H-001", "pid": "P-0553", "code": "S52.5", "title": "Fractura distal de radio izquierdo, extraarticular, desplazada (tipo Colles)",
             "plain": "Fractura de muñeca izquierda", "category": "Traumatología", "status": "En tratamiento", "onset": D(-24), "risk": "Moderado",
             "clinical": ("Mecanismo: caída de motocicleta a baja velocidad con apoyo sobre la mano izquierda extendida.\n"
                          "Exploración inicial: deformidad «en dorso de tenedor», dolor a la palpación del radio distal, edema moderado. Pulso radial presente, "
                          "relleno capilar < 2 s, sensibilidad del nervio mediano conservada.\n"
                          "Radiografía: fractura extraarticular del radio distal con angulación dorsal de 15° y acortamiento radial de 2 mm (AO 23-A2). Estiloides cubital íntegra."),
             "risk_detail": ("Riesgo de pérdida de la reducción en las primeras 3 semanas (desplazamiento inicial). "
                             "Posibles complicaciones: síndrome del túnel carpiano, síndrome doloroso regional complejo, rigidez de muñeca y dedos, consolidación viciosa. "
                             "Alergia a AINE: la analgesia se basa en acetaminofén. Riesgo laboral: conduce motocicleta (no debe conducir con el yeso)."),
             "treatment": ("Reducción cerrada bajo bloqueo del hematoma e inmovilización con férula antebraquiopalmar de yeso durante 6 semanas.\n"
                           "Analgesia: acetaminofén 1 g cada 8 h si hay dolor (máx. 3 g/día). Sin AINE.\n"
                           "Elevación del miembro, movilización activa de dedos, codo y hombro. Incapacidad laboral temporal."),
             "plan": ("Control radiográfico a la 1.ª, 3.ª y 6.ª semana. Derivación a Ortopedia y Traumatología para valorar el retiro del yeso y la fisioterapia. "
                      "Fisioterapia de muñeca tras el retiro."),
             "patient_summary": "Tiene una fractura en el hueso del antebrazo (radio), cerca de la muñeca izquierda. El hueso se colocó en su posición y está sanando bien.",
             "patient_treatment": ("Mantenga el yeso limpio y seco hasta la próxima cita. Mueva los dedos varias veces al día y mantenga el brazo en alto. "
                                   "Para el dolor tome acetaminofén según la receta. No tome ibuprofeno ni otros AINE: es alérgico. No conduzca la motocicleta con el yeso."),
             "patient_alerts": "Acuda de inmediato si los dedos se ponen fríos, morados o muy hinchados, si pierde la sensibilidad o si el dolor aumenta mucho.",
             "next_control": nxt2.isoformat(), "author": "U-MED", "created": T(-24, "09:40"), "updated": T(-3, "10:20"), "updated_by": "U-MED",
             "evolution": [
                 {"id": "E-0001", "date": T(-24, "10:05"), "author": "U-MED", "role": "medico", "trend": "Estable",
                  "text": "Reducción cerrada bajo bloqueo del hematoma. Férula antebraquiopalmar. Radiografía post-reducción: alineación aceptable, inclinación radial conservada. Neurovascular distal conservado.",
                  "patient_note": "Se colocó el hueso en su sitio y se puso el yeso."},
                 {"id": "E-0002", "date": T(-17, "09:30"), "author": "U-MED", "role": "medico", "trend": "Mejora",
                  "text": "Dolor 3/10 (EVA). Edema leve en dorso de la mano. Movilidad de dedos completa, sin parestesias. Radiografía: se mantiene la reducción.",
                  "patient_note": "Menos dolor e hinchazón. El hueso sigue en buena posición."},
                 {"id": "E-0003", "date": T(-10, "11:00"), "author": "U-ENF", "role": "enfermeria", "trend": "Estable",
                  "text": "Revisión de yeso: íntegro, sin zonas de presión. Piel periférica sin lesiones. Se refuerzan ejercicios de dedos.", "patient_note": ""},
                 {"id": "E-0004", "date": T(-3, "10:20"), "author": "U-MED", "role": "medico", "trend": "Mejora",
                  "text": "Radiografía de control (semana 3): inicio de callo óseo, sin pérdida de la reducción. Dolor 1/10. Plan: completar 6 semanas de inmovilización y derivar a Traumatología.",
                  "patient_note": "La radiografía muestra que el hueso está formando callo (está sanando)."},
             ]},
            {"id": "H-002", "pid": "P-1042", "code": "I10", "title": "Hipertensión arterial esencial, estadio 1", "plain": "Presión arterial alta",
             "category": "Cardiovascular", "status": "En control", "onset": "2023-03-14", "risk": "Moderado",
             "clinical": "Diagnóstico en 2023 con cifras repetidas de 146–150/92–95 mmHg. Sin daño de órgano blanco en la última evaluación (creatinina y examen de orina normales, ECG sin hipertrofia).",
             "risk_detail": "Riesgo cardiovascular moderado: antecedente familiar de infarto precoz (padre). Factores protectores: no fuma, actividad física. Meta < 130/80 mmHg.",
             "treatment": "Losartán 50 mg cada mañana. Dieta baja en sal (< 5 g/día). Actividad física 150 min/semana. Control domiciliario de la presión.",
             "plan": "Control cada 3 meses. Perfil lipídico y creatinina anual. Si no alcanza la meta en 3 meses, valorar subir a 100 mg.",
             "patient_summary": "Tiene la presión arterial alta. Con el tratamiento y sus hábitos, las cifras están bajando.",
             "patient_treatment": "Tome losartán 50 mg cada mañana. Coma con poca sal, camine 30 minutos al día y anote su presión 2 veces por semana en el portal.",
             "patient_alerts": "Consulte de inmediato si tiene dolor de pecho, falta de aire, dolor de cabeza muy fuerte o presión mayor de 180/110.",
             "next_control": (nxt if work_today else nxt2).isoformat(), "author": "U-MED", "created": "2023-03-14T09:00:00", "updated": T(-2, "16:30"), "updated_by": "U-MED",
             "evolution": [
                 {"id": "E-0005", "date": T(-90, "09:00"), "author": "U-MED", "role": "medico", "trend": "Estable", "text": "PA en consulta 144/90. Adherencia irregular. Se refuerza educación.", "patient_note": "La presión seguía alta."},
                 {"id": "E-0006", "date": T(-2, "16:30"), "author": "U-MED", "role": "medico", "trend": "Mejora",
                  "text": "Revisión del registro domiciliario (PDF enviado por la paciente): descenso de 146/92 a 128/82 en 2 semanas. Mantener dosis.",
                  "patient_note": "Su registro muestra que la presión está bajando. Siga igual."},
             ]},
            {"id": "H-003", "pid": "P-0877", "code": "E11.9", "title": "Diabetes mellitus tipo 2 sin complicaciones", "plain": "Diabetes tipo 2",
             "category": "Endocrinología", "status": "En control", "onset": "2019-06-02", "risk": "Moderado",
             "clinical": "HbA1c 7.4 % hace 6 meses y 7.1 % hace 2 semanas. Glucosa capilar hoy 148 mg/dL. Sin neuropatía al monofilamento.",
             "risk_detail": "Riesgo de complicaciones microvasculares: pendiente de fondo de ojo (último hace más de 2 años). Sobrepeso (IMC 29).",
             "treatment": "Metformina 850 mg con desayuno y cena. Plan nutricional y actividad física.",
             "plan": "Fondo de ojo (derivado a Oftalmología). HbA1c cada 3 meses. Examen de pies anual.",
             "patient_summary": "Tiene diabetes tipo 2 bien controlada. Falta revisar la vista, que es parte del control anual.",
             "patient_treatment": "Tome metformina con el desayuno y la cena. Evite bebidas azucaradas. Asista a la cita de oftalmología.",
             "patient_alerts": "Consulte si tiene mucha sed, orina mucho, pierde peso sin causa o nota cambios en la vista.",
             "next_control": None, "author": "U-MED", "created": "2019-06-02T09:00:00", "updated": T(-6, "08:10"), "updated_by": "U-MED",
             "evolution": [{"id": "E-0007", "date": T(-6, "08:10"), "author": "U-MED", "role": "medico", "trend": "Mejora", "text": "HbA1c 7.1 % (antes 7.4 %). Se deriva a Oftalmología para fondo de ojo.", "patient_note": "Su azúcar promedio mejoró."}]},
        ],
        "reports": [
            {"id": "IN-001", "pid": "P-0553", "problem": "H-001", "date": T(-24, "09:20"), "type": "Radiografía", "author": "U-MED",
             "title": "Radiografía de muñeca izquierda AP (ingreso)", "files": ["F-0001"], "shared": True,
             "findings": "Fractura extraarticular del radio distal con angulación dorsal de 15° y acortamiento radial de 2 mm. Estiloides cubital íntegra. Partes blandas con aumento de volumen.",
             "conclusion": "Fractura distal de radio tipo Colles (AO 23-A2), desplazada. Indicada reducción cerrada.",
             "patient_text": "La radiografía muestra la fractura del radio cerca de la muñeca, con el hueso un poco desviado."},
            {"id": "IN-002", "pid": "P-0553", "problem": "H-001", "date": T(-24, "10:00"), "type": "Radiografía", "author": "U-MED",
             "title": "Radiografía post-reducción con yeso", "files": ["F-0002"], "shared": True,
             "findings": "Reducción satisfactoria. Inclinación radial y altura radial restituidas. Férula de yeso bien colocada.",
             "conclusion": "Reducción aceptable. Control a la semana.", "patient_text": "El hueso quedó en buena posición después de acomodarlo."},
            {"id": "IN-003", "pid": "P-0553", "problem": "H-001", "date": T(-3, "10:10"), "type": "Radiografía", "author": "U-MED",
             "title": "Radiografía de control, semana 3", "files": ["F-0003"], "shared": True,
             "findings": "Inicio de callo óseo en el foco de fractura. Sin desplazamiento secundario. Alineación conservada.",
             "conclusion": "Evolución radiológica favorable.", "patient_text": "El hueso está formando callo: está sanando como se esperaba."},
            {"id": "IN-004", "pid": "P-0553", "problem": "H-001", "date": T(-3, "10:30"), "type": "Informe clínico", "author": "U-MED",
             "title": "Informe clínico para Traumatología", "files": [], "shared": False,
             "findings": ("Paciente de 45 años, alérgico a AINE, con fractura distal de radio izquierdo tipo Colles (AO 23-A2) tras caída de motocicleta hace 3 semanas. "
                          "Tratado con reducción cerrada y férula antebraquiopalmar. Evolución clínica y radiológica favorable: dolor 1/10, sin déficit neurovascular, callo óseo inicial."),
             "conclusion": "Se solicita valoración para el retiro de la inmovilización a la 6.ª semana y plan de fisioterapia. Analgesia sin AINE.", "patient_text": ""},
            {"id": "IN-005", "pid": "P-1042", "problem": "H-002", "date": T(-2, "16:30"), "type": "Gráfico de evolución", "author": "U-MED",
             "title": "Presión arterial domiciliaria (últimas 2 semanas)", "files": [], "shared": True, "chart": "bp",
             "findings": "Descenso progresivo de 146/92 a 128/82 mmHg con losartán 50 mg y medidas de estilo de vida.",
             "conclusion": "Cerca de la meta (< 130/80). Mantener tratamiento.", "patient_text": "Su presión bajó en las últimas dos semanas y ya está cerca de la meta."},
        ],
        "files": [
            {"id": "F-0001", "name": "rx_muneca_izq_ingreso.jpg", "mime": "image/jpeg", "size": 20323, "url": "demo/xray_pre.jpg", "pid": "P-0553", "by": "U-MED", "at": T(-24, "09:20")},
            {"id": "F-0002", "name": "rx_muneca_izq_post_reduccion.jpg", "mime": "image/jpeg", "size": 21434, "url": "demo/xray_post.jpg", "pid": "P-0553", "by": "U-MED", "at": T(-24, "10:00")},
            {"id": "F-0003", "name": "rx_muneca_izq_semana3.jpg", "mime": "image/jpeg", "size": 21396, "url": "demo/xray_callo.jpg", "pid": "P-0553", "by": "U-MED", "at": T(-3, "10:10")},
            {"id": "F-0004", "name": "registro_presion.pdf", "mime": "application/pdf", "size": 2070, "url": "demo/registro_presion.pdf", "pid": "P-1042", "by": "U-P1", "at": T(-3, "19:40")},
            {"id": "F-0005", "name": "ejercicio_respiracion.gif", "mime": "image/gif", "size": 20555, "url": "demo/respiracion.gif", "pid": "P-1042", "by": "U-MED", "at": T(-2, "16:35")},
        ],
        "destinations": [
            {"id": "DS-1", "name": "Hospital General Escalón · Ortopedia y Traumatología", "kind": "Hospital", "specialties": ["Traumatología", "Ortopedia"], "channel": "Correo clínico seguro", "contact": "referencias@hge.example", "active": True},
            {"id": "DS-2", "name": "Centro Oftalmológico Las Colinas", "kind": "Clínica especializada", "specialties": ["Oftalmología"], "channel": "Plataforma de referencias", "contact": "citas@colinas.example", "active": True},
            {"id": "DS-3", "name": "Fisioterapia Integral San Benito", "kind": "Rehabilitación", "specialties": ["Fisioterapia"], "channel": "Correo clínico seguro", "contact": "agenda@fisiosb.example", "active": True},
            {"id": "DS-4", "name": "Laboratorio Clínico Aliado", "kind": "Laboratorio", "specialties": ["Laboratorio clínico"], "channel": "Integración directa", "contact": "resultados@lab.example", "active": True},
            {"id": "DS-5", "name": "Hospital de la red pública (referencia institucional)", "kind": "Hospital público", "specialties": ["Medicina interna", "Cirugía", "Pediatría", "Emergencias"], "channel": "Hoja de referencia impresa", "contact": "", "active": True},
        ],
        "referrals": [
            {"id": "RF-001", "pid": "P-0877", "problem": "H-003", "reports": [], "dest": "DS-2", "specialty": "Oftalmología", "priority": "Rutina",
             "reason": "Tamizaje de retinopatía diabética (fondo de ojo).",
             "summary": "Varón de 61 años con diabetes tipo 2 desde 2019, HbA1c 7.1 %. Sin fondo de ojo en los últimos 2 años. Sin síntomas visuales.",
             "question": "Fondo de ojo y recomendación de seguimiento.", "consent": True, "status": "Cita asignada", "sent": T(-6, "08:20"), "by": "U-MED",
             "code": "F5R001-1031", "appt": D(5), "reply": "",
             "history": [[T(-6, "08:20"), "Enviada", "Dra. Andrea Molina"], [T(-5, "10:02"), "Recibida", "Centro Oftalmológico Las Colinas"], [T(-4, "14:15"), "Cita asignada", "Karla Ortiz"]]},
        ],
        "messages": [
            {"id": "M-0001", "pid": "P-1042", "from": "U-P1", "role": "paciente", "name": "María José Rivas", "text": "Buenas noches, doctora. Le envío el registro de mi presión de esta semana.",
             "files": ["F-0004"], "at": T(-3, "19:40"), "read": ["U-P1", "U-MED"]},
            {"id": "M-0002", "pid": "P-1042", "from": "U-MED", "role": "medico", "name": "Dra. Andrea Molina",
             "text": "Gracias, María José. Los valores van mejorando: siga con losartán cada mañana. Le comparto un ejercicio de respiración para hacer 5 minutos antes de medirse.",
             "files": ["F-0005"], "at": T(-2, "16:35"), "read": ["U-MED", "U-P1"]},
            {"id": "M-0003", "pid": "P-1042", "from": "U-P1", "role": "paciente", "name": "María José Rivas", "text": "¿Puedo tomar la pastilla en la noche en lugar de la mañana?",
             "files": [], "at": T(0, "07:05"), "read": ["U-P1"]},
            {"id": "M-0004", "pid": "P-0553", "from": "U-MED", "role": "medico", "name": "Dra. Andrea Molina",
             "text": "José Antonio, su radiografía de control muestra que el hueso está sanando. Ya la puede ver en «Mi salud». Siga moviendo los dedos y no conduzca con el yeso.",
             "files": [], "at": T(-3, "10:40"), "read": ["U-MED"]},
        ],
        "claims": [{"id": "Q-031", "type": "Queja", "text": "Espera de 40 minutos sin aviso", "due": "5 días hábiles", "status": "En análisis"}],
        "data_requests": [],
        "notifications": [],
        "audit": [
            [f"{t.strftime('%d/%m')} 07:24:10", "Lic. Rosa Castillo", "registró signos vitales", "V1"],
            [f"{t.strftime('%d/%m')} 07:31:02", "Dra. Andrea Molina", "abrió el expediente", "P-0877"],
            [f"{t.strftime('%d/%m')} 07:38:44", "Dra. Andrea Molina", "firmó la nota de consulta (E11.9)", "V1"],
            [f"{t.strftime('%d/%m')} 07:40:01", "Karla Ortiz", "emitió DTE", "V1"],
        ],
        "dte_count": 57,
        "week_cons": [118, 196, 254, 301, 336, 362, 381, 398],
        "network": [
            {"name": "Centro San Salvador · Escalón", "status": "Operando · 9 semanas", "tone": "ok", "match": 92, "detail": "4 consultorios + enfermería"},
            {"name": "Centro Santa Tecla", "status": "En autorización CSSP", "tone": "warn", "match": 100, "detail": "Segundo centro de la red"},
            {"name": "Franquicia 1 · San Miguel", "status": "Evaluación del franquiciado", "tone": "acc", "match": 100, "detail": "Primera franquicia: 2029"},
        ],
        "seq": {"visit": 6, "patient": 1400, "claim": 31, "datareq": 11, "user": 0, "notif": 0,
                "hist": 3, "evo": 7, "report": 5, "file": 5, "ref": 1, "msg": 4},
    }
