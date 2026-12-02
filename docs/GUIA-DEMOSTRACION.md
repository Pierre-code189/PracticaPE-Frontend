# Guía de demostración — PrácticaPE (diseño Stitch en React)

**Sitio oficial:** https://practicape.apioai.online
**Demo Docker local:** http://localhost:8080

La web pública ya no es HTML estático ni la app React anterior: es el **diseño Stitch migrado a
React**, servido por el mismo backend FastAPI. Las pantallas de administración, panel, perfiles,
postulaciones, notificaciones, acceso y publicación se eliminaron. El backend y el scraping siguen
activos en segundo plano.

---

## 1. Clonación del repositorio

```bash
mkdir -p /root/demo-practicape-stitch && cd /root/demo-practicape-stitch
git clone https://github.com/Pierre-code189/PracticaPE.git repo
```

Commit verificado: `c41a917 feat(web): diseño Stitch migrado a React como sitio oficial`.

Es el repo original. Contiene el backend, la app React y las fuentes de diseño en `.stitch/`.

---

## 2. Levantar Docker

```bash
cd /root/demo-practicape-stitch
docker compose up -d --build
docker ps --filter name=practicape-stitch
```

Salida verificada:

```
practicape-stitch-web     Up (healthy)  0.0.0.0:8080->8000/tcp
```

El `Dockerfile` del repo compila React con Node y empaqueta API + build en un solo contenedor.
El volumen `practicape_data` guarda la base SQLite en `/app/data`.

---

## 3. Mostrar la página

Abrir **https://practicape.apioai.online**. Rutas verificadas en navegador (1280 px, 0 errores,
sin desbordamiento):

| Ruta | Encabezado visto |
|---|---|
| `/` | Tu primer empleo o práctica empieza en Piura |
| `/ofertas` | Ofertas de prácticas y empleo en Piura |
| `/oferta/:id` | Detalle de la oferta |
| `/mapa` | Ofertas en el mapa |
| `/empresas` | Directorio de empresas |
| `/guias` | Cómo funciona PrácticaPE |
| `/contacto` | Hablemos |

También están `/terminos`, `/privacidad` y `/reclamaciones`. Captura: `oficial-react-stitch.png`.

---

## 4. Explicar el backend

FastAPI + SQLAlchemy + SQLite en `repo/backend/app/`:

| Capa | Archivo | Función |
|---|---|---|
| HTTP | `main.py` | routers, CORS, estáticos y fallback SPA |
| Configuración | `core/config.py` | variables de entorno |
| Datos | `core/database.py` | SQLite WAL, `init_db()`, índice único de procedencia |
| Modelos | `models.py` | `Job`, `Company`, `User`, `Otp`, `Application`… |
| Rutas | `routers/` | `jobs`, `companies`, `auth`, `me`, `business`, `admin`, `intake` |
| Servicios | `services/` | `web_collector`, `social_importer`, `mailer` |

Endpoints de la demo: `GET /health`, `GET /jobs`, `GET /jobs/sources`, `GET /admin/queue` y
`PATCH /admin/queue/{id}?action=approve`.

La base queda en `/app/data/practicape.db`, dentro del volumen de Docker.

---

## 5. Dónde y cómo funciona el scraping

```bash
docker exec practicape-stitch-web ls -l \
  /app/backend/app/services/web_collector.py \
  /app/scripts/run_collector.py
```

- `web_collector.py`: cuatro fuentes (Computrabajo, practicas.pe, DuckDuckGo y gob.pe) y
  normalización de URL con `canonical_url`.
- `run_collector.py`: intercala fuentes, filtra Piura, deduplica por URL y guarda como `pending`.
  Nunca publica automáticamente.

---

## 6. Scraping en vivo

```bash
docker exec practicape-stitch-web python scripts/run_collector.py \
  --limit 10 "practicante piura"
```

Salida verificada:

```
  practicante piura: 10 halladas
Collector: found=10 en_revision=10
```

Estado de la base en la demo:

```
[('seed', 'published', 10), ('web', 'pending', 10)]
```

---

## 7. Fuentes reales

```bash
docker exec practicape-stitch-web python -c \
 "import sqlite3,urllib.parse,collections; d=sqlite3.connect('/app/data/practicape.db'); \
  print(collections.Counter(urllib.parse.urlparse(u[0]).netloc \
  for u in d.execute(\"select source_url from jobs where source_url!=''\")))"
```

Salida verificada:

```
pe.computrabajo.com: 4   practicas.pe: 3   pe.indeed.com: 1
pe.jooble.org: 1         pe.linkedin.com: 1
```

Los resultados que son portadas de búsqueda (Indeed, LinkedIn, Jooble) quedan en revisión: no son
avisos individuales.

---

## 8. Cómo se despliega el proyecto

### Opción A — Docker (demo local, lo que pide el profesor)

Todo el proyecto corre dentro del contenedor: backend FastAPI, build de React y base SQLite.

```bash
git clone https://github.com/Pierre-code189/PracticaPE.git repo
cd repo
docker compose up -d --build
docker ps --filter name=practicape-stitch
```

Qué hace `docker compose up --build`:
1. Compila el frontend React con Node (stage `builder`).
2. Instala `backend/requirements.txt` en un venv.
3. Copia backend, `frontend-dist` y `scripts` a la imagen final `python:3.12-slim` (stage `runner`).
4. Expone `0.0.0.0:8080→8000/tcp` y monta el volumen `practicape_data` en `/app/data`.
5. Arranca `uvicorn app.main:app` vía `scripts/entrypoint.sh`, que ejecuta `init_db()`.

En `http://localhost:8080/health` responde `{"status":"ok"}`. La base queda dentro del volumen;
nada se escribe fuera del contenedor.

### Opción B — Despliegue en VPS (producción real del sitio)

Esto es lo que sirve `https://practicape.apioai.online`. Requiere un servidor Ubuntu 24.04 con
Docker si se quiere la opción A; la opción B no usa Docker porque el proyecto ya está en el host.

**Variables de entorno** (archivo `/etc/systemd/system/practicape.service`):
`PRACTICAPE_DATA_DIR`, `PRACTICAPE_DB`, `PRACTICAPE_FRONTEND_DIR`, `CORS_ORIGINS`,
`PUBLIC_BASE_URL`, `MAIL_BACKEND=gmail`, `GMAIL_TOKEN_PATH`, `GMAIL_FROM`.

**Servicio systemd:**
```ini
[Service]
WorkingDirectory=/root/proyectos/practicape/backend
ExecStart=/root/proyectos/practicape/backend/.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8002
Restart=always
RestartSec=3
```

**Nginx como proxy inverso** (`/etc/nginx/sites-available/practicape`):
```nginx
location / {
    proxy_pass              http://127.0.0.1:8002;
    proxy_set_header        Host $host;
    proxy_set_header        X-Forwarded-Proto $scheme;
    proxy_set_header        X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

Con TLS por Let's Encrypt para `practicape.apioai.online` (válido hasta 2027-02-03).

**Pasos de despliegue en producción:**
```bash
# 1. Clonar y preparar el repo
git clone https://github.com/Pierre-code189/PracticaPE.git /root/proyectos/practicape
cd /root/proyectos/practicape

# 2. Entorno virtual y dependencias
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt

# 3. Build de React
cd frontend-react && npm ci --no-audit --no-fund && npm run build
# → genera ../frontend-dist/

# 4. Arrancar el servicio
systemctl enable --now practicape
```

**Actualizar una versión desplegada:**
```bash
cd /root/proyectos/practicape
git pull --ff-only origin main
(cd frontend-react && npm run build)
cp -a frontend-react/../frontend-dist/. /root/proyectos/practicape/frontend-dist/
systemctl restart practicape
```

**Verificación post-despliegue:**
```bash
systemctl is-active practicape nginx
curl -s https://practicape.apioai.online/health
curl -s https://practicape.apioai.online/ | grep -oE 'assets/index-[^.]*\.js'
```

`systemctl` debe devolver `active` en ambos casos; `/health` debe responder `{"status":"ok"}`; el
bundle JS servido debe coincidir con `frontend_dist/index.html` (el commit de producción es
`7e38257`, y se comprobó que `index-CgSxugql.js` estaba desplegado y en el repo).

### Opción C — Repos separados (Backend / Frontend)

El mismo repo está dividido en dos:
- `https://github.com/Pierre-code189/PracticaPE-Backend` — solo API y scraping.
- `https://github.com/Pierre-code189/PracticaPE-Frontend` — solo app React.

Ambos se despliegan exactamente igual que la opción B, solo que apuntando a un clon distinto.

### Copia de seguridad

```bash
mkdir -p /root/backups/hermes
cp /root/proyectos/practicape/data/practicape.db \
   /root/backups/hermes/practicape-$(date +%Y%m%d-%H%M%S).db
```

Con respaldo previo siempre antes de cambios destructivos (borrar ofertas, migrar esquema, etc.).

---

## 9. Panel de scraping en la web (`/scraping`)

Página exclusiva para demostrar el scraping sin abrir la consola:

- **URL:** `https://practicape.apioai.online/scraping` (en la demo Docker: `http://localhost:8080/scraping`).
- **Botón "Ejecutar scraping"**: lanza el recolector real (`scripts/run_collector.py`) como
  subproceso del backend, con la búsqueda y el límite que se escriban.
- **Logs en vivo**: terminal oscura con cada línea del proceso, sondeada cada 600 ms
  (`GET /scraping/jobs/:id`). Al terminar muestra "Terminó en Xs".
- **Resultados en cuadros**: una tarjeta por oferta nueva con título, empresa, distrito, fecha,
  chip de estado (`publicada`/`pendiente`) y enlace al **anuncio original** (dominio sin `www.`).
- **Enlace retomable**: `/scraping?job=<id>` vuelve a mostrar un trabajo anterior.
- Si el dedupe descarta todo aparece "Sin ofertas nuevas en esta corrida".

**Token:** el botón pide `SCRAPER_TOKEN` la primera vez y lo guarda en `localStorage`.
En producción el valor está en `/etc/systemd/system/practicape.service`
(`Environment=SCRAPER_TOKEN=…`, ver con `systemctl cat practicape`) y en una copia con permiso 600
en `/root/proyectos/practicape/data/.scraper-token`. En la demo Docker se define en el compose.

Backend: `backend/app/routers/scraping.py`. Endpoints: `POST /scraping/run`,
`GET /scraping/jobs/:id`, `GET /scraping/status`. 5 tests nuevos; 120 en total.
Commit `ba6fc9c`. Las ofertas entran como `pendiente`: la moderación sigue siendo manual por API.

---

## 10. Base de datos incluida

El repositorio trae `demo/practicape-demo.db`, una copia de la base real con **99 ofertas**
(83 publicadas), 2 empresas y los usuarios con sus roles, para que el proyecto arranque con
datos sin tener que ejecutar el recolector delante del profesor.

Antes de subirla se eliminaron credenciales y datos personales: contraseñas, códigos OTP,
leads, postulaciones, correos y teléfonos de empresas y perfiles de candidatos. Los usuarios
existen solo para mantener las relaciones de la base; no sirven para iniciar sesión.

- **Docker:** `docker compose up -d --build` carga la BD automáticamente en el volumen la
  primera vez. Si el volumen ya tiene datos, no la toca.
- **Local o VPS:** `bash scripts/usar_bd_demo.sh` respalda la BD actual y copia la de demo.
- **Comprobar:** `curl -s localhost:8080/jobs | python3 -c "import sys,json; print(json.load(sys.stdin)['total'], 'ofertas')"`.

## Cómo se hizo la migración

El convertidor `scripts/convertir_stitch.py` traduce cada HTML de `.stitch/designs/` a un componente
React:

1. Extrae el `<body>` y retira los `<script>` de demostración.
2. Pasa los atributos HTML a JSX (`class` → `className`, `for` → `htmlFor`, estilos a objetos).
3. Envuelve el resultado en un componente funcional.

El `tailwind.config.js` del frontend incorpora los **66 tokens de color**, las 8 familias de fuente,
las 8 escalas tipográficas y los espaciados del config embebido en los diseños de Stitch.

Resultado: build Vite OK (717 KB JS, 64 KB CSS) y 101 tests del frontend en verde.

### Iconos

Los diseños usan `material-symbols-outlined` (338 veces). El convertidor solo copiaba el `<body>`,
así que los iconos aparecían como texto (`search`, `person`, `light_mode`). Se añadieron los
`<link>` de Google Fonts al `index.html` del frontend: Inter, Plus Jakarta Sans y Material Symbols
Outlined.

Verificado en las 10 rutas: 47/47 iconos con la fuente en `/`, 41/41 en `/ofertas`, 48/48 en
`/oferta/:id`, y así sucesivamente. `document.fonts.check()` devuelve `true` y el ancho de cada
glifo es 17–20 px (antes, como texto, medía ~70 px). Commit `5dc7872`.

### Botones, filtros y formularios

Los `<script>` de Stitch que daban vida a los controles no sobrevivieron a la conversión a JSX.
`scripts/neutralizar_botones.py` convierte en `<span>` los 24 botones sin destino (cambio de tema,
"Postular"). `src/components/StitchInteractions.jsx` cablea por delegación los filtros, la
búsqueda de la home (`/?q=…` → `/ofertas?q=…`) y la confirmación visible en contacto y
reclamaciones. El botón de reclamaciones pasó a `type="submit"`.

Verificado con clics reales: filtro Presencial 6 → 3 tarjetas, búsqueda a
`/ofertas?q=practicante`, y "Gracias…" en ambos formularios. Seis tests E2E nuevos; total 107.
Commit `7e38257`.

### Navegación

La conversión eliminó los `<script>` que resolvían los `href="#"` de Stitch. Se repararon los 10
componentes con `scripts/reparar_enlaces.py` y `reparar_enlaces2.py`: rutas reales de
`BrowserRouter` según texto o `data-path`, y enlaces a pantallas eliminadas convertidos en `<span>`.

Verificado: **0** enlaces `href="#"` en `/`, `/ofertas`, `/mapa`, `/empresas`, `/guias`,
`/contacto` y `/terminos`. Clics reales: Ofertas → `/ofertas`, Mapa → `/mapa`, Empresas →
`/empresas`, cada uno con su encabezado correcto. Commit `6c12701`.

---

## Notas para la exposición

- El diseño es el de Stitch, ejecutándose en React: no es una captura ni un HTML suelto.
- El backend y el scraping siguen funcionando aunque la web pública no tenga panel de administración.
- La aprobación de ofertas se hace por API (`PATCH /admin/queue/{id}?action=approve`), no desde la web.
- Para apagar la demo: `cd /root/demo-practicape-stitch && docker compose down`.
