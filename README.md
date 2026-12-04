# Firmit5 Lab · versión 2

Versión de laboratorio del sistema Firmit5 para un centro de atención primaria en El Salvador. Usa datos ficticios.

Tiene **dos accesos** que comparten los mismos datos:

| Acceso | Para quién | Dirección local | Dirección en GitHub Pages |
|---|---|---|---|
| **Consola del centro** | Administración y personal: dirección, médicos, enfermería, recepción | `http://127.0.0.1:5000/` | `https://SU_USUARIO.github.io/firmit5-lab/` |
| **Portal del paciente** | Cada paciente, con su propio usuario | `http://127.0.0.1:5000/paciente/` | `https://SU_USUARIO.github.io/firmit5-lab/paciente/` |

Un paciente no puede entrar por la consola y el personal no puede entrar por el portal. Cada paciente ve solo sus propios datos: el motor en Python filtra la información antes de enviarla.

## Qué incluye

- **Historial médico**
  - *Vista médica detallada:* cada problema de salud con su código CIE-10, el cuadro clínico, el riesgo y sus complicaciones, el tratamiento, el plan y una línea de evolución.
  - *Vista básica del paciente:* qué tiene, su tratamiento, los signos de alarma y cómo va.
  - El caso de ejemplo es una fractura distal de radio (José Antonio Mejía).
- **Informes.** Texto, imágenes (radiografías en JPG/PNG/GIF), PDF y gráficos, como la presión arterial registrada en casa. Cada informe se comparte o no con el paciente.
- **Derivaciones.** El médico de cabecera reenvía informes a un destino sanitario. La derivación exige la autorización del paciente y tiene un código de acceso y una hoja imprimible. Su seguimiento pasa por estos estados: Enviada → Recibida → Cita asignada → Atendida, con la contrarreferencia al final.
- **Mensajes médico–paciente.** Texto y adjuntos (PDF, GIF, PNG, JPG), con marca de leído y aviso de mensajes nuevos.
- **Funciones que ya tenía la versión 1:**
  - agenda con la fecha y hora reales, en la que cada paciente agenda con su médico;
  - triaje, nota y firma, receta con control de alergias y ficha VIGEPES;
  - cobro con IVA y DTE;
  - quejas y solicitudes de datos personales;
  - indicadores de dirección;
  - administración, bitácora, copia, importación y restauración de los datos.

## Usuarios de demostración

**Consola del centro**

| Usuario | Perfil | Contraseña |
|---|---|---|
| `admin` | Administración | `admin123` |
| `direccion` | Dirección | `demo123` |
| `medico` | Dra. Andrea Molina (Consultorio 2) | `demo123` |
| `medico2` | Dr. Luis Fernando Peña (Consultorio 1) | `demo123` |
| `enfermeria` | Enfermería | `demo123` |
| `recepcion` | Recepción y caja | `demo123` |

**Portal del paciente** (todos con la contraseña `demo123`)

| Usuario | Paciente |
|---|---|
| `paciente` | María José Rivas · hipertensión, con mensajes y un gráfico de presión |
| `jose.mejia` | José Antonio Mejía · fractura de muñeca, con radiografías |
| `carlos.henriquez` | Carlos Henríquez · diabetes tipo 2, con una derivación en curso |
| `sofia.alvarenga` | Sofía Alvarenga |
| `tutor.portillo` | Responsable de Lucía Portillo (menor de edad) |

> El primer día, cambie la contraseña de `admin` en **Administración › Usuarios**. Los accesos de los pacientes se crean y bloquean en **Administración › Pacientes y accesos**.

## 1. Ejecutar en su PC

Requisito: **Python 3.10 o superior**. En Windows, marque «Add Python to PATH» al instalarlo.

- **Windows:** doble clic en `iniciar_windows.bat`.
- **macOS o Linux:** ejecute `./iniciar.sh`.
- **Manual:**
  ```
  python -m venv .venv
  .venv\Scripts\activate          (Windows)   |   source .venv/bin/activate   (macOS/Linux)
  pip install -r requirements.txt
  python app.py
  ```

Los datos se guardan en `instance/firmit5.db`. Al abrir esta versión por primera vez, el sistema guarda una copia de los datos de la versión 1 y carga la demostración nueva.

En el servidor local, cada adjunto puede pesar hasta 4 MB. En GitHub Pages el límite es de unos 900 KB por archivo, porque todo se guarda en el navegador.

## 2. Publicar en GitHub Pages, paso a paso (dos accesos)

GitHub Pages publica la carpeta `web/` y el motor Python, que corre en el navegador con Pyodide. No necesita servidor. La consola y el portal quedan publicados juntos y en el mismo navegador comparten los datos.

### A. Si ya tiene publicada la versión 1 (actualizar)

1. Descomprima este paquete **encima** de su carpeta `firmit5-lab`, reemplazando los archivos.
   - Borre `web/app.js` si todavía existe. Esta versión lo reemplaza por `console.js`, `portal.js` y `common.js`.
2. Abra una terminal en esa carpeta y ejecute:
   ```
   git add -A
   git commit -m "Firmit5 Lab v2: historial, informes, derivaciones, mensajes y portal del paciente"
   git push
   ```
3. En GitHub, abra la pestaña **Actions** y espere a que el flujo «Publicar demo en GitHub Pages» termine en verde (unos 2 minutos). Las pruebas del motor corren antes de publicar.
4. Abra los dos accesos:
   - **Consola del centro:** `https://SU_USUARIO.github.io/firmit5-lab/`
   - **Portal del paciente:** `https://SU_USUARIO.github.io/firmit5-lab/paciente/`
5. Si ve la versión anterior, recargue sin caché: `Ctrl + F5` (Windows) o `Cmd + Shift + R` (Mac).

### B. Si publica por primera vez

1. En GitHub, pulse **New repository**, póngale el nombre `firmit5-lab` y márquelo como **Public** (en el plan gratuito, Pages requiere un repositorio público). No agregue README.
2. En la carpeta del proyecto, ejecute:
   ```
   git init
   git add .
   git commit -m "Firmit5 Lab v2"
   git branch -M main
   git remote add origin https://github.com/SU_USUARIO/firmit5-lab.git
   git push -u origin main
   ```
3. En el repositorio, vaya a **Settings › Pages › Build and deployment › Source** y elija **GitHub Actions**.
4. En **Actions**, espere a que el flujo termine en verde. Si no arranca, ábralo y pulse **Run workflow**.
5. Abra los dos accesos con las direcciones del paso A.4.

### Cómo compartir los accesos

- Al **personal y a la administración**, envíeles el enlace de la consola.
- A **cada paciente**, envíele el enlace del portal (`…/paciente/`) con su usuario.
- En la consola hay un acceso directo al portal: el administrador lo encuentra en **Panel › Dos accesos** y en **Administración › Pacientes y accesos**.
- Para probar el flujo completo, abra la consola y el portal en dos pestañas del mismo navegador:
  1. Envíe un mensaje desde el portal (por ejemplo, con `jose.mejia`).
  2. El médico lo ve en **Mensajes** (usuario `medico`).
  3. Si el médico comparte un informe, el paciente lo ve en **Mi salud**.

### Importante sobre la demostración en GitHub Pages

- Los datos viven **en el navegador de cada visitante**. Dos personas en equipos distintos no ven los mismos datos.
- Para que varias personas compartan los mismos datos, use el servidor local (sección 1), o un servidor en la nube como siguiente paso.
- **No cargue datos reales de pacientes** en la demostración: es pública y sin cifrado.

## 3. Guardar los datos en GitHub (archivo JSON)

En GitHub Pages, sin esta conexión, los cambios quedan solo en el navegador donde se hicieron. Con la conexión, la app guarda los datos en un archivo JSON (`estado.json`) dentro de un **repositorio privado** de GitHub:

- Cada cambio **sobrescribe** ese archivo, y queda un commit por cada guardado.
- Los demás equipos conectados leen el archivo al abrir la app y luego cada 30 segundos.
- Si dos equipos guardan a la vez, la app toma la versión más reciente del archivo, vuelve a aplicar sus propios cambios y guarda. No se pierde ningún cambio.

1. **Cree el repositorio de datos.** En GitHub, pulse **New repository**, póngale el nombre `firmit5-datos`, márquelo como **Private** y active **Add a README file**. Pulse **Create**.
2. **Cree el token.** Vaya a su foto de perfil › **Settings › Developer settings › Personal access tokens › Fine-grained tokens › Generate new token**.
   - Nombre: `firmit5-datos`. Expiración: 90 días.
   - En **Repository access**, elija **Only select repositories** y seleccione `firmit5-datos`.
   - En **Permissions › Repository permissions › Contents**, elija **Read and write**.
   - Pulse **Generate token** y copie el token (empieza por `github_pat_`). GitHub lo muestra una sola vez.
3. **Conecte cada equipo.** Abra la app (consola o portal). En la pantalla de ingreso pulse **Guardar en GitHub…**; si ya ingresó como administrador, vaya a **Administración › Datos**. Complete estos datos y pulse **Conectar**:
   - Usuario de GitHub: su usuario.
   - Repositorio: `firmit5-datos`.
   - Rama: `main`.
   - Archivo: `estado.json`.
   - Token: el que copió.
4. **Cómo funciona la conexión.**
   - El primer equipo que se conecta crea `estado.json` con sus datos.
   - Los siguientes equipos cargan ese archivo.
   - La barra superior indica «Guardado en GitHub · hora».

Avisos:
- El token queda guardado en ese navegador. Conecte solo equipos del centro. No entregue el token a pacientes ni lo escriba en el código.
- Use datos ficticios.
- Es una emulación de base de datos para demostración. Para operar con pacientes reales se necesita un servidor con base de datos y cifrado.

En el servidor local (sección 1) no hace falta esta conexión: los datos ya se guardan en `instance/firmit5.db`.

## 4. Estructura

```
app.py                  Servidor local (Flask + SQLite); sirve la consola y el portal
firmit5/engine.py       Motor: reglas, permisos, historial, derivaciones, mensajes
firmit5/seed.py         Datos de demostración (fechas relativas al día de hoy)
web/index.html          Consola del centro
web/paciente/index.html Portal del paciente
web/console.js          Interfaz de la consola
web/portal.js           Interfaz del portal
web/common.js           Utilidades compartidas (visor de archivos, gráficos, adjuntos)
web/bridge.js           Usa el servidor si existe; si no, Python en el navegador (Pyodide)
web/styles.css          Estilo visual Firmit5
web/demo/               Radiografías ilustrativas, GIF y PDF de ejemplo
tests/test_engine.py    Pruebas del motor (python -m unittest discover -s tests -v)
.github/workflows/      Publicación automática en GitHub Pages
```

Las radiografías de la demostración son **imágenes ilustrativas generadas por computadora**, no estudios reales.
