# Fuentes de datos, proxy y recolector

Lee esto antes de tocar `src/sources/`, `server/proxy.mjs`, `server/collector.mjs` o cómo se sincroniza la app.
Resume lo que se hizo el 5-6 nov 2026 y, sobre todo, **el incidente que bloqueó al servidor** para que no se repita.

## Cómo fluyen los datos

```
fuentes externas ──► server/proxy.mjs (cola, caché, pausas) ──► server/collector.mjs ──► .cache/snapshots/<juego>.json
                                                                                              │
navegador ◄── GET /data/<juego>.json (copia normalizada, ~10 KB gz) ◄──────────────────────────┘
        └── si no hay copia (o tiene >24 h): consulta las fuentes él mismo, SIEMPRE a través de /proxy
```

- **Recolector** (`server/collector.mjs`): cada 1–6 h (`staleMs` en `src/sources/index.ts`) ejecuta `syncSource` de cada juego,
  de uno en uno. Usa las mismas fuentes que la app, empaquetadas en `server/bundle/collector.mjs` (`npm run build:server`,
  parte de `build:prod`) con `linkedom` como DOM de Node. **El bundle se versiona** (el host no instala ni compila).
  Si una ejecución falla o sale vacía, conserva la copia buena anterior.
- **Proxy** (`server/proxy.mjs`): lista cerrada de fuentes (`SOURCES`), caché en memoria y en disco, refresco en segundo plano
  (sirve lo guardado y renueva detrás), cola por sitio, pausa tras bloqueos y límite por IP.
- **Cliente** (`src/store.ts` + `fetchSnapshot` en `src/net.ts`): pide primero la copia; si falta, usa el camino directo.
- Service worker (`public/sw.js`): `/data/` y `/proxy` van "red primero" y solo se guardan respuestas correctas.

## Fondos de las skins según la versión (`server/skin-live.mjs`, 10 nov 2026)

No son datos de eventos: es el vídeo/imagen de portada que tiene AHORA la web oficial de cada juego, para el fondo de las skins.
Cada 12 h (el primero, al minuto de arrancar) y **solo desde el servidor** (fuentes `internal` del proxy: `/proxy` las rechaza):

| Juego | Peticiones por ciclo | Qué se guarda (`shrinkText`/`shrink`) |
|---|---|---|
| Genshin | `genshin.hoyoverse.com/en/` (HTML, ~5 KB) + `act.hoyoverse.com/puzzle/hk4e/pz_…/config.<hash>.js` (~550 KB) | la URL del script; las URL de los `.mp4` |
| ZZZ | `zenless.hoyoverse.com/en-us/` (~11 KB) + su `config.<hash>.js` (~900 KB) | ídem |
| WuWa | `hw-media-cdn-mingchao.kurogame.com/…/G152/en/MainMenu.json` (~400 KB) | `pcTopPicture`: `backgroundVideo`, `coverImage` |

- El vídeo elegido es el más reciente (la ruta de HoYoverse lleva la fecha `/AAAA/MM/DD/`). El póster de HoYoverse es la captura que
  ofrece su propio CDN (`?x-oss-process=video/snapshot,…`, la que usa su web).
- **Los vídeos no se descargan**: se hace una petición `HEAD` (una sola vez por vídeo nuevo) para saber su peso; el navegador los
  reproduce desde el CDN oficial solo si pesan ≤ 12 MB (Genshin 4,6 MB y ZZZ 9,3 MB el 10 nov; WuWa 23 MB → se usa su imagen de portada).
- Resultado en `.cache/skin-live.json` y en `GET /data/skin-live.json` (`src/skins/liveFeed.ts` lo pide una vez por visita y lo pone delante
  de los fondos de la skin si no está ya entre ellos: campo `official` en `skins.ts`). Si una web falla, se conserva lo anterior.
- HSR no tiene vídeo en su portada; Umamusume, tampoco. NIKKE ya trae 24 live wallpapers en su página Art.
- Términos: no se revisaron los de HoYoverse ni Kuro para este uso; son 2–3 peticiones cada 12 h a páginas públicas de su web.

## Estado actual: gachafocus DESACTIVADO (6 nov 2026)

La web de gachafocus muestra un aviso que **prohíbe la recolección automatizada** (scraping, navegadores automáticos, uso de sus rutas internas como API, IA) y dice que los datos
solo estarán en su **API oficial de pago** (aún sin abrir; contacto: gachafocus.com.br/en/contact). Por eso:

- **El proxy tampoco lo admite** si no hay `GACHAFOCUS_ENABLED=1` (la entrada `gachafocus` de `SOURCES` depende de esa variable). Motivo (6 nov 2026, prueba local): el refresco en segundo plano
  vuelve a pedir durante 7 días cada URL que recuerda la caché en disco (`.cache/proxy-cache.json`), y la de este PC aún tenía las páginas de gachafocus → 403 de gachafocus con la app apagada.
  Ahora `loadSnapshot` y `refreshDue` descartan las URLs que ya no son de una fuente permitida (`allowed`). En Botkeep no pasaba (cada deploy borra `.cache/`), pero sí en equipos que ejecutan `snapshot:publish`.
- `src/sources/index.ts` tiene un interruptor `GF_ON` (`GACHAFOCUS_ENABLED=1` en el servidor / `VITE_GACHAFOCUS_ENABLED=1` en la app sin servidor). **Por defecto está apagado**: nadie
  consulta gachafocus (ni el recolector, ni el flujo de Actions, ni el PC). El código de `gachafocus.ts` y su entrada en el proxy se conservan para usarlos con la API de pago si se contrata.
- **No lo reactives para scrapear.** Si hay API de pago, habrá que cambiar `gachafocus.ts` para usarla (clave en una variable del servidor).
- **Epic Seven** ya no depende de él: `src/sources/epic7.ts` = banners de `bannerhistory.app/en/e7-pickup-history` (datos incrustados en el HTML; robots.txt permite `/en/`; términos: acceso moderado,
  no presentar sus datos como registro oficial, crédito donde sea práctico; contacto waterbeetles.dev@gmail.com) + eventos de los avisos oficiales de STOVE (`api.onstove.com/cwms/v3.0/article_group/BOARD/988` Events y
  `986` Game Maintenance; es la API que usa su propia web, sin documentar). El periodo sale del texto ("Schedule: 10/29 (Thu) after the maintenance – 12/10 (Thu) 02:59 UTC"); "tras el mantenimiento" se
  resuelve con el aviso "Maintenance Notice (Completed)" (hora real) o, si no existe aún, 09:00 UTC marcado "≈"; si el resumen no trae el periodo se lee el aviso entero (máx. 8 por ciclo); los héroes nuevos
  que bannerhistory aún no lista salen de los avisos "Update Content". Medido el 6 nov 2026: **recupera los 12 elementos que daba gachafocus** (con las mismas horas) y añade 4 eventos menores semanales.
- **CZN** (`src/sources/czn.ts`, ayudantes comunes en `src/sources/stove.ts`): eventos desde su comunidad en STOVE (`page.onstove.com/chaoszeronightmare/en`, canal 11034; tablones Updates=142421,
  Current Events=139240, Announcements=139238). Cada "Update Notice" trae una sección "■" por evento con su periodo en `MM/DD/YYYY after the maintenance – MM/DD/YYYY before the maintenance` y su imagen;
  los sub-eventos (Visit Present, Attendance Check, Additional Aether Distribution...) salen como "<Evento>: <Sub>". "Después del mantenimiento" = hora real de su aviso "[Maintenance] ... (Completed)"
  (≈07:00 UTC si aún no existe); "antes del mantenimiento" = 00:00 UTC (aviso oficial de jul 2026: el mantenimiento semanal empieza a las 00:00 UTC). Banners siguen viniendo de Prydwen.
  Medido el 6 nov 2026: **recupera los 11 eventos de gachafocus con las mismas horas** (+ Overdrive: Simulation, VTS Nine y 2 concursos de comentarios menores). Imágenes: la de la sección del aviso; los
  "Virtual Tactical Simulation: X" usan el arte del banner de X (`withBannerArt` en index.ts).
- **BrownDust2** (`src/sources/bd2.ts`, añadido el 7 nov 2026): avisos oficiales desde la API de su web de noticias (`webapi.browndust2.com/api/notices?locale=en-us`, la que llama
  `api-client.*.js` de browndust2.com; `browndust2.com/robots.txt`: `Allow: /`; no se revisaron sus términos). 1 lista de 50 + hasta ~8 avisos por ciclo, caché de 3 h, 2 s entre peticiones.
  Lee "Events after the X Update" (eventos y misiones de pickup = banners), "Contents Schedule after X Update" (Golden Colosseum, Tower of Salvation), "X Routine Maintenance and Update"
  (horario del mantenimiento y evento de temporada) y "Notice of Live Update". "After the X maintenance" = fin real del mantenimiento (si no hay aviso, X+1 03:00 UTC "≈");
  "before the X maintenance" = su inicio (23:50 UTC por defecto). El JSON antiguo `browndust2.com/api/newsData_en.json` (8 MB) dejó de actualizarse en mayo de 2026: no usarlo.
  **Códigos**: avisos "… Coupon" (mensual y especiales; hasta 3 por ciclo), código + caducidad; la recompensa casi siempre va solo en la imagen, así que se muestra "Until <fecha>".
  **Recompensas**: casi todas van en imágenes (tablas `image.png`); se leen las que vienen en texto ("Draw Ticket x20 + Dia x600") y los regalos con plazo
  ("Claim Period" de compensaciones y directos). **Tiradas**: Draw Ticket = 1; 200 Dia = 1 (dato del dueño, 9 nov 2026).
- **Juegos candidatos revisados el 7 nov 2026 (sin añadir; ninguno tiene fuente completa permitida):**
  - **Girls' Frontline 2 (EN)**: eventos con hora exacta y servidor en iopwiki (`iopwiki.com`, página "GFL2 Events", plantillas `{{EventPeriod|…|server=EN}}`;
    la tabla Cargo `EventPeriods` pierde la zona horaria). robots.txt: Crawl-delay 20, API permitida. **Sin banners de personaje ni códigos** en la wiki.
  - **Infinity Nikki**: códigos con recompensas y caducidad en su Fandom (`Redeem Code`, `{{Code Row|CÓDIGO|Diamond*200;…|alta|caducidad}}`) y eventos
    con hora exacta (`{{Event Infobox|time_start|time_start_offset|…}}`), **pero la wiki va ~6 semanas atrasada** (último evento: 27 sep; la versión del 29 oct sin páginas).
    La web oficial carga las noticias desde `chaos.infoldgames.com` (API propia, no documentada): no se usó.
  - **Love and Deepspace**: Fandom con "Events" sin tocar desde abril de 2026; `loveanddeepspace.wiki.gg` activa pero sin lista de eventos ni códigos.
  - **Persona 5X**: Prydwen tiene la sección (`/persona-5x`) pero sin página de banners; sin wiki con eventos encontrada.
- Las imágenes de STOVE (cloudfront, varios MB) se piden por `image.onstove.com/850x0//<host>/<ruta>/webp` (~60 KB): `sized()` en `stove.ts`.
- **Stella Sora: SIN fuente automática (eventos perdidos).** Su web oficial (`stellasora.global`, API `/api/resource/news?type=latest|activity|notice`) trae todo lo necesario (avisos "Version X is Now Live!" con
  `Period: Oct. 19, 2026 after maintenance – Nov. 09, 2026 19:59 (UTC-7)` y avisos de mantenimiento con inicio/fin), pero **sus Términos de Uso (Yostar, stellasora.global/agreement) prohíben el scraping y el acceso con
  "robots/spiders"** salvo buscadores. No se ha implementado. Opciones: pedir permiso a StellaSora.cs@yo-star.com, o un archivo de eventos escrito a mano. Los banners siguen viniendo de la wiki de Miraheze.
- **STOVE (Epic Seven y CZN)**: usamos la API interna de su web (`api.onstove.com/cwms`); `page.onstove.com/robots.txt` permite todo, pero el de `api.onstove.com` respondió 503 y **no se revisaron sus términos de uso**.
  Pendiente: contactar con Smilegate/STOVE para confirmar que está permitido a este ritmo (~10 peticiones por ciclo, caché de 2 h en el proxy).

### Traspaso: qué falta y cómo seguir (6 nov 2026)

**Objetivo del dueño:** dejar de depender de gachafocus **sin perder elementos**, usando fuentes oficiales o abiertas cuyos términos lo permitan, manteniendo imágenes propias de cada evento (como las de gachafocus; si un
juego no tiene arte distinto por evento, vale compartir la imagen del aviso). El dueño quiere **otra fuente para lo que falta** (la lista de abajo). El código de gachafocus se conserva por si contrata su API de pago.

| Juego | Estado | Qué se perdió al apagar gachafocus | Ideas |
|---|---|---|---|
| Epic Seven | **HECHO** (`epic7.ts`) | nada (12/12) | — |
| CZN | **HECHO** (`czn.ts`) | nada (11/11 eventos) | — |
| **Stella Sora** | **PENDIENTE** | todos los eventos (banners sí, desde la wiki Miraheze) | La web oficial (`stellasora.global`) y sus redes (X, Facebook, YouTube, TikTok, Discord) **no son opción**: Términos de Yostar y de cada red prohíben el scraping/bots. Opciones: otra fuente abierta con eventos fechados; pedir permiso a StellaSora.cs@yo-star.com; o archivo de eventos escrito a mano (`stellasora-events.json`, `source: 'manual'`) a partir de los avisos "Version X is Now Live!". Ya se vio el formato: `Period: Oct. 19, 2026 after maintenance – Nov. 09, 2026 19:59 (UTC-7)`; el mantenimiento semanal acaba a las 21:00 (UTC-7) salvo versiones grandes (ver el aviso de mantenimiento). |
| NIKKE | **HECHO** (`nikkegg.ts`: notas de parche oficiales copiadas en nikke.gg; eventos, banners, raids y tiradas) | nada (9/9, mismas horas) | — |
| Arknights | **HECHO** (`akdata.ts`: datos del cliente EN, horas exactas + logins; wiki para lo futuro) | nada de lo que daba gachafocus el 6 nov (login + horas de inicio) | Eventos futuros con "≈" hasta que entren en el cliente |
| Blue Archive | **PARCIAL** (Bucket de la wiki: eventos y raids) | 10 campañas x2/x3 de Global, login de aniversario, 2.º periodo de Tiphareth | Sin fuente permitida: los avisos están en el foro de Nexon (`forum.nexon.com/bluearchive-en`, tablón Events 3218, API `/api/v1/board/3218/threads`), pero los **Términos de Nexon prohíben robots/spiders**; la hoja de ruta (`jarvis-api.nexon.com`) exige token; BlueArchive.gg (DotGG) solo publica spam; la wiki solo registra campañas de JP. Salidas: permiso de Nexon o archivo manual |
| Reverse: 1999 | **HECHO** (`bluepoch.ts`: avisos oficiales de Bluepoch; eventos y banners con imagen propia y tiradas) | nada (12/12; inicio = fin del mantenimiento, gachafocus usaba su inicio) | — |
| WuWa | **HECHO** (`kuro.ts`: notas de parche oficiales de Kuro, horas exactas; imágenes y eventos extra de Reverie; desafíos por ciclo fijo) | Endstate Matrix (Kuro no publica el calendario de sus fases; no se inventa) | Los desafíos Tower of Adversity y Whimpering Wastes se calculan con `wuwaChallenges` (ciclo de 28 días, lunes 04:00 hora del servidor; anclas de gachafocus; solo hasta `validUntil`, revisar cada versión). Sin imagen |
| NTE | **HECHO** (`nevernessgg.ts`: avisos oficiales copiados en neverness.gg, horas exactas; Game8 para imágenes y lo aún no anunciado, "≈") | nada (horas iguales a gachafocus) | — |

**Cómo medir cada sustituto:** `docs/baseline-gachafocus-2026-11-06/<juego>.json` son las copias con gachafocus de antes de apagarlo (ver su README: de Arknights y WuWa ya no hay). Se ejecuta la fuente nueva
(p. ej. el script de prueba: importar `server/proxy.mjs` y `server/bundle/collector.mjs`, `mod.setup(proxy.sourceFetch)`, `mod.collect('<juego>')`, tras `npm run build:server`) y se compara elemento a elemento
(título, inicio, fin, imagen). Lo que no se pueda fechar con seguridad se descarta en vez de inventarlo (o se marca `precision: 'approx'`, "≈").

**Antes de usar cualquier fuente nueva :** Se necesita poca frecuencia (caché del proxy 2–6 h, pausa entre
peticiones en `GAP`), identificarse con el User-Agent propio, y añadir la fuente a `SOURCES` en `server/proxy.mjs` con la ruta exacta (el proxy no es un relé abierto). Anotar aquí lo que digan.

**Webs oficiales con cláusula contra robots (decisión del dueño, 25 nov 2026):** ya **no** se descartan por eso. Antes se excluían todas las que la tenían
(Stella Sora, NTE, Arknights Global, el foro de Nexon de Blue Archive, Persona 5X); el dueño no puso esa regla y la retiró: son consultas pequeñas a avisos
públicos. Se pueden usar si mejoran un juego, con estas condiciones: consulta mínima (lista + avisos nuevos, caché larga), User-Agent propio, parar ante
un 403/429 (ya lo hace el proxy) y, preferiblemente, **solo desde la tarea del PC** (`OFFICIAL_SITES=1`, que pone `scripts/snapshot.mjs` fuera de GitHub
Actions; sus copias llevan `pcOnly` y ni Botkeep ni Actions las sustituyen en 24 h). Primera: persona5x.com. Lo que dicen más abajo esos apartados sobre
"no es opción" describe la situación anterior a esta decisión. Gachafocus es otro caso (agregador que nos bloqueó y venderá una API): sigue apagado.

**Estado del trabajo (no commiteado):** cambios hechos en el equipo del dueño, sin commit ni push: `src/sources/{epic7,czn,stove}.ts` (nuevos), `src/sources/index.ts` (interruptor `GF_ON`, `withBannerArt`),
`server/proxy.mjs` (fuentes `bannerhistory` y `stove`), `server/bundle/collector.mjs` y `dist/` recompilados (`npm run build:prod`), docs. **Falta**: revisar el diff, `git add -A` (incluye `dist/` y el bundle), commit y push; Botkeep
no compila. Tras el push el flujo de Actions (cada 3 h) y el recolector ya no tocan gachafocus. Ojo: el guard del 70 % del snapshot conserva hasta 12 h una copia vieja si la nueva trae mucho menos; los juegos con complementos
de gachafocus mostrarán los elementos antiguos hasta entonces y luego los perderán.

### Fuentes candidatas evaluadas el 6 nov 2026 (tarde; nada implementado aún)

- **Blue Archive → `bluearchive.wiki`, extensión Bucket (IMPLEMENTADO en `src/sources/mediawiki.ts`, `blueArchiveBucket`: 3 peticiones = `events` + `raids` + un `imageinfo` para las miniaturas; reestreno = `id` 10000+`original_id`; los Joint Firepower Exercise van como `minor`)** (`/w/api.php?action=bucket&query=bucket('<tabla>').select(...).where('server','GL').run()`; tablas en el espacio `Bucket:` (ns 9592):
  `events` (campos `category`, `name_en`, `start_date`, `end_date`, `promo`, `banner`), `raids` (`type`, `name`, `season`, `start_date`, `end_date`, `image`), `world_raids`, `banners`). Fechas ISO con zona.
  `raids` GL da Grand Assault / Final Restriction (Limit Break) / Total Assault **con las mismas horas que gachafocus** (Hod 03→09 nov 19:00Z, Tiphareth 14 oct→9 nov) y banner propio. `events` GL: 4 eventos vigentes (incl. mini-evento SCHALE y Joint Firepower Exercise).
  **No cubre** las campañas x2/x3 de Global (en `Events/Reward campaigns` solo hay entradas `Server = JP`) ni el login de cuenta atrás del aniversario. Misma wiki que ya usamos; ojo, su robots.txt veta `/w/` salvo `action=mobileview` (el uso actual ya hace `action=parse`; decidir/consultar).
- **Stella Sora → `stellasora.miraheze.org`**: cada evento grande tiene página con `{{EventData|image=…|start|end}}` y `{{Countdown|start-time=2026-10-19T13:00-07:00|end-time=…}}`; se listan con
  `generator=embeddedin&geititle=Template:EventData&prop=revisions&rvprop=content` (28 páginas, 1 petición). Cubre los eventos de historia y algunos minijuegos, **no** los 9 eventos que daba gachafocus el 6 nov (aniversario,
  Urgent Bounty, Menace Arena, Cataclysm Survivor…) y sus horas (13:00 UTC-7) **no cuadran** con gachafocus (21:00 UTC-7 = 04:00Z): sin verificar cuál es la buena. Útil como base + archivo manual para el resto.
- **NIKKE oficial (`nikke-en.com`)**: sin `robots.txt` (404); sus Términos (iframe `nikke-en.com/termsofservice/children/en.html`) dicen que "Services" incluye las webs, pero **no tienen cláusula contra bots/scraping**.
  La lista de noticias de la home es HTML (`newsdetail.html?content_id=…`), mayormente avisos técnicos; las notas de parche con eventos parecen estar en blablalink (sin revisar). Las wikis (Fandom) no listan los eventos menores (VOLT TRIP, Trail Marker…).
- **Reverse: 1999**: la wiki Fandom no tiene los eventos menores (Ephaistonos Open, Ducks in the Suitcase…). `re1999.bluepoch.com` no respondió desde aquí; términos sin revisar.
- **Arknights Global** es de Yostar (mismos términos que Stella Sora: prohíben robots) → la web oficial no es opción.
  La wiki (Cargo `EventServerDetails`, `server='global'`) da bien el **fin** (10:59:59 UTC) pero el **inicio** es un valor fijo (17:00 UTC) que no es real: los datos del cliente dan 15:00 para The Masses' Travels Rerun y 11:00 para el login.
  Gachafocus (copia en la caché local del 6 nov) solo añadía el login "To Look Back on Terra" (8 oct 11:00 → 16 nov 10:59:59 UTC) y esas horas de inicio.
  Datos del cliente EN: `Kengxxiao/ArknightsGameData_YoStar` está **archivado** (nov 2025); `ArknightsAssets/ArknightsGamedata` (Actions con arkprts, actualizado el 5 nov 2026, sin licencia) tiene `en/gamedata/excel/activity_table.json`
  (`basicInfo`: nombre, tipo, `startTime`/`endTime` en epoch exacto, incluye logins) pero pesa **18 MB**, solo trae lo que ya está en el cliente (no eventos futuros) y son datos extraídos del juego (zona gris con los Términos de Yostar). **El dueño decidió usarlo (6 nov 2026) → IMPLEMENTADO en `src/sources/akdata.ts`** (`withClientData`, llamado desde `syncArknights`):
  el proxy (fuente `akgamedata`, caché 6 h) admite hasta 48 MB para esa ruta y guarda solo el calendario (`shrink`: `basicInfo` de activity_table y periodos de `gacha_table`), unos KB; recolector y navegadores reciben eso.
  Los eventos de la wiki que coinciden (nombre + inicio a ≤3 días) toman las horas exactas y `official: true`; los que la wiki no tiene (logins) se añaden; los banners de la wiki se corrigen con el reclutamiento no estándar del mismo periodo.
  Los eventos futuros (aún no en el cliente) siguen con "≈" e inicio 17:00 de la wiki.
  **Banners Standard y Kernel** (la wiki dejó de registrarlos para Global en 2020): de `gacha_table` (`DOUBLE` y `CLASSIC_DOUBLE`), con los operadores del Kernel (`dynMeta`) traducidos con
  `character_table.json` (~20 MB, que el proxy recorta a "id → nombre", ~13 KB). Imágenes: si la tabla no trae, se prueban `EN <evento> [Rerun] banner.png` y `CN <evento> banner.png`.
- **WuWa (Kuro) → IMPLEMENTADO (`src/sources/kuro.ts`)**. Términos (`sdk-global.kurogames.com/pro/agreement/common/language_en/terms_of_service`, leídos en navegador): cubren las webs, **sin cláusula contra bots/scraping**;
  `wutheringwaves.kurogames.com/robots.txt` = `User-agent: *` sin `Disallow`; el CDN no tiene robots.txt. La web lee JSON estáticos: `hw-media-cdn-mingchao.kurogame.com/akiwebsite/website2.0/json/G152/en/ArticleMenu.json` (lista, ~26 KB)
  y `.../article/<id>.json`. 2 peticiones por ciclo (lista + la "Patch Notes for Wuthering Waves Version X.Y" más reciente; caché 3 h, pausa 3 s). Cada evento: `[Nombre] Tipo` + `✦Duration: … (server time)`; server time = América (UTC-5);
  "Version X.Y Update" = fin del mantenimiento del mismo aviso (UTC+8). Los eventos web (UTC+8) van como `minor`. Los avisos "Upcoming Events…" y "Event Preview" son solo imágenes. Medido el 6 nov: 7 eventos oficiales, todos
  emparejados con su imagen de Reverie, + Chord Cleansing (solo Reverie). Discrepancia: Cubie Wars cierra el 11 nov 11:59 hora del servidor (16:59Z) según Kuro; Reverie decía 05:00Z y gachafocus 12 nov 08:59Z.
- **NTE (Perfect World) → la web oficial NO es opción**: sus Términos prohíben "any robot, spider, crawler or other automatic device … that … scrapes" los Productos o Servicios. Sin robots.txt. Solo con permiso escrito.
- Descartados: **SchaleDB** (repositorio archivado desde mar 2025, `schale.gg` en mantenimiento); Game8 no tiene listas de eventos de Stella Sora, NIKKE, BA, R:1999 ni Arknights en inglés.

### Fechas de las versiones (parches) — corregido el 6 nov 2026

La wiki da solo el día de cada versión (00:00 UTC), que en América cae la víspera: la marca de la v3.8 de WuWa salía el 10/11 nov (GMT-3), antes de que acabaran
los banners de la 3.7. `alignPatches` (`src/sources/versions.ts`, aplicado en `syncSource`):
1. Si un banner empieza entre 1 día antes y 2 después de la fecha de la wiki, la versión toma su hora (WuWa 3.8 → 12 nov 03:00 UTC) y deja de ser estimada.
2. Si no, un día sin hora pasa a la hora habitual de lanzamiento (`LAUNCH_UTC_HOUR` en index.ts: 03:00 UTC = 11:00 UTC+8; Endfield 04:00).
3. Una versión estimada no empieza antes de que acaben los banners ya empezados (Endfield 1.7: 24 → 26 nov) ni antes del 80 % del ciclo típico
   (Genshin 7.3 salía el 24 nov, fin de la 1.ª fase de banners; ahora 15 dic).
4. Cada versión termina cuando empieza la siguiente.

### Juegos añadidos el 6 nov 2026 y comparación de cobertura

- **Punishing: Gray Raven** (`syncPgr` en `kuro.ts`): mismo sistema que WuWa en otro CDN (`media-cdn-zspms.kurogame.net/pnswebsite/website2.0/json/G167/`), sin robots.txt, Términos de Kuro.
  Lee el último "VERSION "…" UPDATE NOTE": banners (Omniframe, arma, CUB, "[Expedition Supply] Research"), eventos y tiradas (250 Black Card o 250 R&D Tickets por
  investigación, según sus notas). Se omiten los paquetes de revestimientos. Imágenes: la wiki de Fandom aún no tiene las de esta versión.
- **Honkai Impact 3rd** (`honkai3.ts`): eventos desde `honkaiimpact3.fandom.com` (robots.txt permite /api.php): `Category:Events` por fecha + `{{Event Entry|start|end|version}}`.
  Hora del servidor de **América (UTC-5)**, no UTC+8 (corregido el 14 nov 2026; ver "Honkai Impact 3rd y Azur Lane, segunda pasada"). Banners: ver esa sección.
- **Azur Lane** (`azurlane.ts`): avisos de mantenimiento de su web oficial + Discord; retratos enlazados de la wiki sin consultarla. Ver la misma sección.
- **Comparación con gacha-event-tracker** (agregador público, JSON en GitHub Pages; solo para comparar): sin huecos en NTE, R:1999, Arknights, Blue Archive, Stella Sora.
  **Genshin, HSR y ZZZ → RESUELTO** (`hoyowiki.ts`): la plantilla `{{Event List|hidepast=1}}` de sus wikis de Fandom, renderizada con `action=parse`, da cada evento con su periodo exacto
  (`data-sort-value`, hora del servidor de Asia, UTC+8), imagen y tipos; `officialFirst(wiki, ennead)`: **la wiki manda en las horas** (decisión del dueño, 6 nov 2026: ennead daba el inicio a las 07:00 UTC+8, en pleno mantenimiento, y cierres redondos; la wiki da 11:00 UTC+8 tras la actualización y el cierre real 03:59 UTC+8) y ennead aporta recompensas, tiradas, banners, desafíos y lo que la wiki no tenga. Además, ennead lista algunos eventos sin fechas (0 → 0), que antes se descartaban. Tras el cambio:
  Genshin 7 → 20 elementos, HSR 20 → 22, ZZZ 11 → 19, y 0 huecos frente a gacha-event-tracker (salvo 2 indefinidos de HSR). `officialFirst` también empareja por mismo periodo y
  nombre casi igual (≥70 % de palabras; "Unjust Judgement" / "Judgment").
  Huecos que quedaban antes: **HI3** (banners y ventas, de arustats), **PGR** (desafíos recurrentes: War Zone, Phantom Pain Cage,
  Norman Revival Plan…), **ZZZ** (5 menores de Game8), **WuWa** (Moonlit Path y eventos permanentes), **Uma** (4 scouts garantizados), **FGO** (4 campañas). No tenemos Infinity Nikki,
  P5X ni GFL2.

### Recompensas e iconos (6 nov 2026, noche)

- **Recompensas de los eventos de la wiki (Genshin, HSR, ZZZ)**: `eventRewards` en `hoyowiki.ts` lee `{{Event Rewards |Primogem = 60}}` de la página de cada evento (todas en una consulta)
  y calcula las tiradas con las equivalencias de HoYoverse (`pulls.ts`: 160 de la moneda premium = 1, billetes = 1). Ej.: Encounter: Interlude of the Long Journey 60 Primogems.
- Un evento sin recompensas listadas ya no dice "Sin tiradas" (`verdict` en `logic.ts`): queda sin veredicto.
- NIKKE: "Selective Recruitment (Exclusive) Vouchers" cuentan como tirada (aniversario: 10 → 20).
- ennead puede repetir una recompensa (dos fases): `itemsOf` las suma en una línea.
- **Iconos de las recompensas** (`withItemIcons` en `collector.ts`, solo servidor): el archivo del objeto en la wiki del juego probando "Item X.png", "X.png", "X Icon.png", "Icon X.png",
  también en singular y sin "Exclusive" (NIKKE). Medido: Genshin 39/39, ZZZ 13/13, HSR 23/24, WuWa, R:1999, NIKKE y PGR completos.
- WuWa: las recompensas de la mayoría de eventos solo están en la infografía de Kuro ("Upcoming Events…", imagen; p. ej. Echo Erase 400 Astrite). El dueño decidió no usar OCR.

### Avisos oficiales en otros sitios y tiradas (6 nov 2026, noche)

- **Reverse: 1999 → `src/sources/bluepoch.ts`** (fuente `bluepoch` del proxy). La portada `re1999.bluepoch.com/en/home` carga los avisos con
  `POST /activity/official/websites/information/query` `{gameId: 60001, current, pageSize}` (la lista ya trae el HTML). El proxy admite `post: true` en una fuente: la URL con parámetros
  es la clave de caché y se envía como POST con esos parámetros en JSON. Se leen los "Ver. X.Y … Preview" (un bloque por evento: imagen, nombre, subtítulo, `[Duration]: … (UTC-5)`)
  y los "Version Update Maintenance Notice" (hora real de "After the version update"). Banners con sus personajes (RATE UP). Se omiten trajes y paquetes de pago. Se combina con la wiki
  (`officialFirst`: manda la oficial; la wiki añade lo que falte).
- **NIKKE → `src/sources/nikkegg.ts`**: nikke.gg (DotGG) copia íntegro el aviso oficial ("Major Updates:") en su API de WordPress (`/wp-json/wp/v2/posts?categories=1`). Secciones numeradas
  ("5.7 Trail Marker Event") + `* Event duration: From … to … (UTC+9)`. "Special Recruit" → banner; "Pilgrim Selective Recruitment" → un banner con los tres; Union/Solo Raid y Coordinated Operation → desafíos.
  La web oficial (nikke-en.com) solo publica avisos técnicos y blablalink/playerinfinite usa una API firmada (v2): no se replica la firma.
- **NTE → `src/sources/nevernessgg.ts`**: neverness.gg (DotGG) copia los avisos de Perfect World ("Source: Perfect World"). Última "Patch Notes" + avisos de mantenimiento posteriores
  (actualizaciones a mitad de versión, p. ej. Gold Clash). `● "Nombre" Tipo` + `Duration: … (UTC+8 | server time)`; server time = América (UTC-5). Los banners siguen de Prydwen.
  Desde la nota de la 1.5 (9 nov 2026) el formato cambió: meses abreviados ("Nov 11"), "Maintenance Period" y "Event Duration", y algún evento bajo un
  apartado numerado (`5. New Mystery Box Event "…"`); con el formato viejo el lector no sacaba nada y solo quedaba Game8, sin recompensas.
  Recompensas: las "Nombre xN" cuentan tiradas; las monedas y materiales que el aviso nombra sin cifra (Annulith, Solid/Fabricated Dice, Fons…)
  se listan sin cantidad (`NAMED`). Se ignoran lo de pago ("Purchase …"), lo que se gasta (Fons/Annulith de las cajas) y las notas "※".
  Ojo: Perfect World prohíbe el scraping de *sus* servicios; neverness.gg es un tercero cuyos robots.txt y Términos (DotGG) lo permiten. Si se prefiere no depender de una copia, quedaría Game8 ("≈").
- DotGG (nikke.gg, neverness.gg): robots.txt `User-agent: *` sin `Disallow` salvo su buscador `?s=` (no se usa: se filtra por categoría); Términos (`/terms`) sin cláusula contra el acceso automatizado.
  Proxy: fuente `nikkegg` (solo `/wp-json/wp/v2/posts[/id]` con `categories`, `per_page`, `_fields`), pausa 5 s, caché 3 h.
- **WuWa, Pioneer Podcast**: del fin del mantenimiento de la versión al inicio del de la siguiente (su "Update Maintenance Notice"; si aún no existe, el día del "Version Preview … Scheduled for
  Release on …" a las 04:00 UTC+8, "≈").
- `officialFirst` también empareja por mismo nombre + mismo fin (±1 día) aunque la comunidad dé otro inicio (Game8 ponía Blackbird's Invitation el 8 oct).
- **Tiradas (`src/sources/pulls.ts`)**: `pullsIn(juego, líneas)` suma las recompensas del bloque de cada evento en los avisos oficiales ("Radiant Tide x5", "Clear Drop x400", "10 Advanced Recruit
  Vouchers"): WuWa 160 Astrite = 1 y Radiant/Forging/Lustrous Tide = 1; R:1999 180 Clear Drop = 1 y Unilog = 1; NIKKE 300 Gems = 1 y Advanced Recruit Voucher = 1. Se ignoran compensaciones y precios.
  `segments` reparte el texto: de su título al siguiente; las cabeceras sin evento (p. ej. "Sign-in Event" con partes I y II) se suman al evento siguiente. Si el aviso no da recompensas, queda 0
  (sin veredicto; `detailsPulls` sigue limitado a HoYoverse). Medido: Gifts of Singing Drizzle 10, login de R:1999 14, A Glimpse of the Legend 2,2, 4th Anniversary (NIKKE) 10.

### Qué usa gachafocus para lo que nos falta (analizado el 6 nov 2026 con su HTML ya guardado en la caché local, sin pedirle nada)

Su web dice "Source: Collected automatically, checked hourly" y enlaza la fuente de cada elemento:
- **Blue Archive**: los hilos del foro de Nexon Global (`forum.nexon.com/bluearchive/board_view?board=3218&thread=3572532` "November Rewards Campaign", `thread=3572008` login de aniversario). Los Términos
  de Nexon prohíben robots/spiders, así que no lo replicamos.
- **Stella Sora, Limbus, R:1999, códigos…**: enlaces a **su propio servidor de Discord** (`discord.com/channels/1459254954232647680/…`). Usan la función "Seguir" de los canales de anuncios de Discord: cada
  servidor oficial publica en su canal de anuncios y Discord copia el mensaje en el canal de gachafocus, donde un bot lo lee.
- **Vía equivalente para nosotros: IMPLEMENTADA, a la espera de configurarla** (`src/sources/discord.ts`; guía en **`docs/discord-bot.md`**). Lo que sigue es el plan original: crear un servidor de Discord propio, "Seguir" los canales de anuncios oficiales de Stella Sora y Blue Archive Global, crear un bot
  (aplicación de Discord) con el permiso de leer mensajes en ese servidor y guardar su token en una variable del servidor (`DISCORD_TOKEN`, nunca en el repositorio). El recolector leería
  `GET https://discord.com/api/v10/channels/<id>/messages` con `Authorization: Bot <token>` (solo en el servidor; el proxy tendría que añadir la cabecera y no exponer el token). Antes: confirmar
  que los canales oficiales permiten "Seguir" y revisar los Términos para desarrolladores de Discord (un bot en tu propio servidor leyendo tus canales está permitido). Los mensajes tienen formato de
  aviso oficial ("Period: Oct. 19, 2026 after maintenance – Nov. 09, 2026 19:59 (UTC-7)"), así que el parser sería como los de Kuro/Bluepoch.

**Contactos pendientes (los hace el dueño):** gachafocus (API de pago / permiso), STOVE-Smilegate (confirmar el uso de `api.onstove.com/cwms` para Epic Seven y CZN; no se revisaron sus términos y el `robots.txt` de la API dio 503),
bannerhistory.app (waterbeetles.dev@gmail.com; pedir permiso y ofrecer crédito), Yostar (Stella Sora), Reverie y ennead (ver más abajo).

## El incidente: gachafocus nos bloqueó (403 en todas las páginas)

**Qué pasó.** Tras ampliar el uso de gachafocus (de 6 a 11 juegos, 2 páginas por juego) el servidor de Botkeep empezó a recibir
`upstream 403` en todas las rutas. Causas probables (no confirmadas; no hay forma de saberlo desde fuera):

1. **Ráfagas**: cada visitante disparaba hasta 22 peticiones casi simultáneas, y cada fallo hacía **dos** (UA de navegador y UA propio).
2. **Sin caché de errores**: tras un 403 cada visita volvía a pedir, agravando el bloqueo.
3. Tráfico que dependía de los visitantes (cada uno sincronizaba por su cuenta).

Puede ser un límite temporal por tráfico (se levanta solo en minutos u horas) o un filtro por IP/huella (no se levanta). No se
asumió cuál; el sistema está hecho para ser inofensivo en ambos casos.

**Reglas que salen de esto (no las rompas):**

- **Nunca consultes una fuente externa desde el navegador ni "por visita".** Todo va por `/proxy` (que cachea) o por el recolector.
- **No añadas páginas a gachafocus sin necesidad.** Hoy se piden ~12 por ciclo (ver tabla). Cada consulta cuenta ante su protección.
- **No metas reintentos en bucle ni dobles peticiones.** El proxy ya tiene pausa con retroceso (10 → 20 → 40 → 80 min, máx. 2 h)
  tras un 403/429 *por sitio*; un éxito la reinicia. No la acortes sin motivo.
- **Cola por sitio**: gachafocus 1 petición cada 2 s; Prydwen cada 10 s (es el `Crawl-delay` de su robots.txt).
- **Respeta el robots.txt** de cada fuente (gachafocus: solo `/en/<juego>/events|banners`; Prydwen: solo las páginas `/banners`).
- **No intentes saltarte bloqueos** (proxies rotativos, navegadores automatizados, etc.). La salida es contactar con ellos.
- El proxy **no es un relé abierto**: una fuente nueva necesita su entrada en `SOURCES`.

**Decisiones sobre el User-Agent y el cliente HTTP:**

- `GACHAFOCUS_UA` (variable del servidor): si se define, es el User-Agent exacto que se usa con gachafocus, sin alternar. Pensado para cuando gachafocus
  autorice un UA concreto; así se cambia sin tocar código. Sin definir: UA de navegador y, tras un fallo, el identificado.
- Identificación honesta: `WhenGacha/1.0 (+https://github.com/AmadeusMaho/WhenGacha)`. Solo para gachafocus, que rechaza ese UA
  desde algunos hosts (403 con curl desde un PC; con un UA de navegador responde 200), el dueño del proyecto decidió probar primero
  un UA de navegador y, tras un fallo, alternar con el propio. Su robots.txt permite esas rutas.
- **Prydwen rechaza el `fetch` de Node** (undici añade cabeceras que filtra) pero acepta una petición `node:https` simple con el UA
  propio. Por eso el proxy usa `https.request` (`httpsRequest` en `proxy.mjs`) y no `fetch`. Para pruebas: `setTransport()`.

## Qué fuente usa cada juego

| Juego | Fuente principal | Gachafocus |
|---|---|---|
| Genshin, Star Rail, ZZZ | ennead (epoch exacto) + wikis para versiones | no |
| FGO | Atlas Academy (API abierta, epoch exacto) | no |
| Limbus | Eldritch Tools (solo fechas, **hora supuesta** → "≈") | no |
| Wuthering Waves | **Prydwen** (banners, ISO exacto) + **notas de parche oficiales de Kuro** (`kuro.ts`, eventos con hora exacta; manda en horas) + **Reverie** (imágenes de esos eventos y los que Kuro no lista; `officialFirst` en index.ts) | complemento: eventos (añade desafíos y corrige); si Prydwen falla, también sus banners |
| NTE | **Prydwen** (banners, ISO exacto) + **Game8** (eventos, solo el día; horas habituales del juego, "≈"; imagen de cada evento desde `data-src`) | complemento: eventos (las hora exactas solo vienen de aquí); si Prydwen falla, también sus banners |
| CZN | **Prydwen** (banners, ISO exacto) | **solo eventos** (imprescindible; la página de Game8 de CZN tiene otro formato y no se ha implementado) |
| NIKKE | Prydwen (inicio exacto; fin = 04:59:59 KST, "≈") + wiki Fandom (eventos) | complemento: eventos y banners |
| Arknights | wiki.gg Cargo: eventos (`EventServerDetails`) y banners (`Banners`), **horas en UTC** | complemento: eventos |
| Arknights: Endfield | wiki.gg Cargo (`Ameu*` ya viene en **UTC**, no UTC‑5) + respaldo: notas de versión oficiales de Gryphline (`gryphline.ts`, 9 dic 2026) | opcional (`GACHAFOCUS_EXTRAS`) |
| Umamusume | uma.moe (`is_confirmed` decide "≈") + **umapyoi.net** `/api/v1/character/list` (retrato oficial de cada destacado por nombre; 1 petición, caché 24 h; robots.txt `Allow: /`) | opcional |
| Blue Archive | bluearchive.wiki: banners (`action=parse`) + **Bucket** `events` y `raids` (eventos, ejercicios conjuntos, Total/Grand Assault, Final Restriction; hora exacta). Si Bucket falla, tabla HTML de `Events`. Avisos del #game-news oficial vía Discord (canal propio desde el 6 nov 2026; "Event Period: Now through …" empieza a la hora del mensaje). **Códigos**: el aviso los trae solo en la imagen, así que van a mano en `BA_CODES` (`mediawiki.ts`), que caducan solos | complemento: eventos (apagado) |
| Reverse: 1999 | wiki Fandom (`Events`, `Summons`, horas con "(UTC-5)") | complemento: eventos |
| Stella Sora | **PENDIENTE** | 8 eventos del aniversario (banners sí, wiki) | Sin fuente permitida: web de Yostar (Términos prohíben robots); la wiki solo tiene los eventos grandes (`EventData`, sin los del aniversario) y sus páginas de versión llegan a la 1.6; no hay sitio DotGG. Salidas: permiso de Yostar o archivo manual |
| **Epic Seven** | **solo gachafocus** (probado epic7db.com y se quitó: ver abajo) | obligatorio (eventos y banners) |

`GACHAFOCUS_EXTRAS` (variable del servidor): `0` = solo donde es imprescindible; `1` = también para todos los demás; lista de ids
(`nikke,arknights`) = solo esos. Sin definir: Arknights, Blue Archive y Reverse: 1999 (eventos) y NIKKE (eventos y banners).
Cuánto aporta gachafocus (medido): NIKKE 3 → 12 elementos, Blue Archive 4 → 22, Reverse: 1999 10 → 27, Arknights 5 → 10.
**"Tener fuente propia" no es "tener la misma información"**: las wikis no listan los eventos menores (logins, minijuegos…).

## Otras fuentes evaluadas (nov 2026)

- **Game8** (`game8.co/games/<juego>/archives/<id>`): sus banners de WuWa y NTE coinciden con Prydwen y gachafocus. Los eventos traen solo el día y
  alguna fecha de inicio puede estar mal (p. ej. un evento de NTE con inicio distinto al de gachafocus), por eso se marcan "≈". Su robots.txt
  no restringe a bots genéricos. Ya usado para WuWa (453473) y NTE (592073) en `src/sources/game8.ts`. Cubre muchos más juegos (HSR, Genshin, CZN,
  NIKKE…), pero cada página tiene su formato; Epic Seven ya no lo cubre y no encontré lista de eventos de Stella Sora.
- **WuWa Tracker** (`wuwatracker.com/es/timeline`): el calendario se dibuja en el navegador con datos de su API (`/api/*`), que su robots.txt
  **prohíbe** a los bots. Sus repositorios públicos no incluyen los datos del calendario. **No usar.**
- Wikis de Fandom de WuWa/NTE: eventos con día sin hora (WuWa, lista atrasada) o sin fechas (NTE). No sirven.
- **gacha-event-tracker** (`stereotypicalcat.github.io/gacha-event-tracker`, JSON en `data/events.v1.json`): agrega las mismas fuentes que nosotros
  (Game8, wikis) y marca la precisión; para WuWa y NTE usa Game8, o sea solo el día. Sin licencia y de un solo mantenedor: no se usa como dependencia.
  Sirvió para descubrir la wiki de Stella Sora, que sí trae hora exacta en los banners.
- **epic7db.com** (Epic Seven): se implementó (avisos "Update Content" y de eventos) y **se quitó por aportar muy poco** (2 elementos exactos frente a 12 con gachafocus) para unas 13 peticiones a un sitio de fans. Limitaciones medidas: muchos periodos dicen "after the maintenance"
  y el fin real del mantenimiento varía (aviso del 29 oct: 03:00-10:00 UTC; gachafocus: 09:00 UTC), así que se **descartan** en vez de estimarlos; epic7db
  **reutiliza slugs** (un evento nuevo con el mismo título que uno viejo muestra el contenido viejo), por eso se compara la fecha de la página con la de la lista.
  Si se retoma, rehacerlo desde cero. e7leaks.pages.dev: datos de mayo-junio sin actualizar.
- Antes: epic7db.com solo publicaba noticias sueltas con la fecha de publicación; Stella Sora: solo guías de blogs.

### Reverie (eventos de WuWa) y otras fuentes con hora exacta evaluadas

- **Decisión del dueño del proyecto (actualizada el 6 nov 2026): las fuentes oficiales mandan sobre gachafocus.** Los eventos de avisos oficiales llevan `official: true`
  (Kuro, STOVE: `kuro.ts`, `epic7.ts`, `czn.ts`) y `withGachafocus` no les cambia la hora salvo que vengan marcados "≈". Para wikis y agregadores, gachafocus (si se reactiva con su API) sigue corrigiendo horas.
- **Reverie** (`reveriegacha.gg`; API `gachalife-production.up.railway.app/events/wuwa`): eventos curados a mano con hora al minuto. Es una API
  **sin documentar** de un sitio de terceros: pedir permiso/dar crédito (el dueño del proyecto va a contactarles). `src/sources/reverie.ts`.
  Tipos de hora: `server` = hora local de cada servidor (se usa América, UTC-5; coincide con gachafocus en Echo Erase, Chord Cleansing y Beyond the
  Waves); `fixed` = mismo instante para todos, valor en UTC. **Discrepancias vistas frente a gachafocus**: los `fixed` empiezan a las 03:00Z (lanzamiento de
  Asia) y gachafocus-América dice 02:00Z; el cierre de *Cubie Wars* es el 11 nov 05:00Z en Reverie (y "11 nov" en Game8) y el 12 nov 08:59Z en gachafocus.
  Cubre menos eventos que gachafocus (7 vs 13: faltan desafíos recurrentes).
- **Irminsul** (`api.irminsul.gg/v2/<juego>/banner-*.json`): API abierta, solo banners (WuWa, NTE, Endfield, ZZZ, HSR, Genshin, Uma); algunas horas vienen
  sin zona. Posible segunda fuente de banners; no integrada.
- **Ennead Revenue** (`revenue.ennead.cc`): hora por región para 32 juegos (incl. NTE, CZN, Stella Sora, R99…), pero su API (`/api`) exige un token de
  cliente y la página solo trae 20 eventos. **No replicar el acceso por token**: usarlo solo si su autor da acceso (el dueño del proyecto les va a escribir).
- NTEBUILD: solo el día; GameWith: artículos por versión (obsoletos); wuwatracker: su API está vedada por robots.txt.

## Horas: lo aprendido

- Todo se guarda como instante UTC (ISO). La interfaz lo muestra en la zona del navegador (`fmtDateTime`, `ZoneTag`).
- "≈" (`precision: 'approx'|'estimated'`) = hora supuesta. Gachafocus, cuando responde, manda en las horas (`withGachafocus` en
  `src/sources/index.ts`) y quita el "≈" de lo que coincide (mismo tipo, inicio a ≤3 días, nombre parecido).
- Convenciones comprobadas: NIKKE cierra banners a las 04:59:59 KST; Reverse: 1999 cambia a las 05:00 (UTC‑5); Arknights global
  termina a las 10:59:59 UTC (03:59:59 UTC‑7); Umamusume global cambia a las 22:00 UTC.
- No fíes una hora "exacta" sin compararla con otra fuente.

## Despliegue en Botkeep

- Botkeep ejecuta `npm start` **sin compilar ni instalar**: hay que subir `dist/` y `server/bundle/collector.mjs` ya compilados
  (`npm run build:prod`, luego `git add -A`).
- **Botkeep reemplaza los archivos en cada deploy**: `.cache/` (copias del recolector y caché del proxy) se pierde y el servidor
  arranca vacío; el recolector tarda unos 2–3 min en llenarlo (la app usa el camino directo mientras tanto). Si hay una carpeta
  persistente fuera del proyecto, apunta `DATA_DIR` ahí. **Junta los cambios en pocos deploys**: cada uno repite la ráfaga inicial.
- Tras desplegar, mira el log:
  - `[collector] 16 juegos, N copias guardadas` y luego `[collector] <juego>: N elementos`.
  - `[proxy] <host> respondió 403: sin nuevas peticiones durante X min` = bloqueo; esperar. Si tras 24 h todas las pruebas siguen
    en 403, es un bloqueo fijo → escribir a gachafocus/Prydwen (el proyecto es gratuito y sin anuncios; ofrecer crédito visible).
  - `[collector] desactivado…` = falta o falla el bundle; la app sigue funcionando por el camino directo.

## Trampas técnicas

- Las fuentes se escriben para el navegador (`DOMParser`) pero también corren en Node con `linkedom`: **no uses `table.rows` /
  `row.cells`** (linkedom no los tiene; usa `querySelectorAll('tr')` y `children`) ni APIs de layout.
- Cargo (wiki.gg): una cláusula `<>''` en `where` da `db_error`; filtra en código.
- `import.meta.env` en las fuentes: el bundle del servidor las resuelve en compilación; la app sin servidor lee `VITE_*`.
- Al cambiar `src/sources/` o `src/catalog.ts` hay que recompilar el bundle (`npm run build:prod`) y subirlo.

## Pendiente / ideas (no hechas)

- **Copias publicadas desde otra IP (implementado)**: gachafocus bloquea la IP de Botkeep (403 también con UA de navegador) pero no la de otros equipos. `scripts/snapshot.mjs`
  (`npm run snapshot` / `npm run snapshot:publish`) ejecuta el mismo recolector en ese equipo y publica las copias en la rama **`data`** del repositorio (un solo commit forzado,
  sin historial). El servidor las lee cada 20 min de `raw.githubusercontent.com/AmadeusMaho/WhenGacha/data/snapshots/<juego>.json` (`pullRemote` en `server/collector.mjs`; sin
  claves ni despliegues) y adopta la copia si es más reciente o más completa que la suya; el recolector propio, a su vez, no sustituye una copia reciente por otra con menos del 70 %
  de elementos **vigentes o futuros** (`alive`; desde el 12 nov 2026 los ya terminados no cuentan, ni aquí ni al adoptar: en un cambio de versión la copia nueva
  pierde de golpe los de la anterior y se rechazaba hasta 12 h). Quién la ejecuta: (1) el flujo **GitHub Actions** `.github/workflows/snapshots.yml` (cada 3 h; usa el token de la ejecución, sin claves propias; sus IP de datacenter
  podrían estar bloqueadas por gachafocus, y en ese caso el script conserva la copia anterior más completa) y (2) cualquier equipo que ejecute `npm run snapshot:publish`
  (p. ej. el PC del dueño; una tarea programada de Windows con `scripts/run-snapshot.ps1`, que **hay que crear a mano**: un agente no debe crear tareas persistentes sin permiso). Comandos para crearla, ocultarla, ejecutarla y revisarla: `docs/tarea-copias-pc.md`.
  Las copias remotas solo se adoptan si tienen menos de 48 h (el cliente también rechaza copias de más de 48 h).
- Que el refresco en segundo plano del proxy solo renueve URLs de **datos** (`action=parse|cargoquery`) y no las búsquedas de
  imágenes de las wikis (hoy se renuevan todas las vistas en los últimos 7 días).
- Bajar el ritmo de renovación: gachafocus 1 h → 3 h, Prydwen 2 h → 3 h, ennead 10 → 30 min (el recolector solo los usa cada 3–6 h).
- **Imágenes en el recolector (HECHO, 6 nov 2026)**: `withWikiImages` en `src/collector.ts` ilustra lo que la fuente no ilustra (eventos y desafíos; banners solo si no tienen personajes):
  1) archivo `<título>.png` o imagen del artículo con ese título exacto (una consulta), 2) búsqueda en la wiki del juego, aceptada solo si el artículo comparte alguna palabra (≥4 letras) con el título
  (antes la búsqueda del navegador ponía cruces como "Hedone/Gallery" o la página genérica "Events"). Máx. 15 títulos por juego y ciclo, en serie; el proxy los guarda 12 h. La búsqueda del navegador (`images.ts`) sigue
  para el camino sin servidor. Medido el 6 nov: Arknights, WuWa, Blue Archive y NTE sin huecos; R:1999 6 y Endfield 2 sin imagen en su wiki (la app pone el fondo del juego).
- Contactar con gachafocus (`/en/contact`) y Prydwen para pedir autorización/uso formal; es la solución de fondo.
- Epic Seven y Stella Sora no tienen otra fuente abierta; eventos menores de NIKKE/Arknights/Blue Archive/R99 solo vienen de gachafocus.

## Rotatorios (desafíos) por juego — revisado el 7 nov 2026

| Juego | Rotatorios | Fuente | Recompensas |
|---|---|---|---|
| Genshin / HSR | Abyss, Theater, Stygian / MoC, PF, AS… | ennead + wiki | ennead |
| ZZZ | Shiyu Defense, Deadly Assault (+ Annihilation Simulacrum) | wiki + ennead | total por ciclo de la wiki (`challenges.ts`, tabla "Total Rewards") |
| WuWa | Tower of Adversity, Whimpering Wastes, Endstate Matrix | ciclo fijo de 28 días / fases = versiones (`kuro.ts`) | wiki: solo lo que se reinicia (Hazard Zone, Respawning Waters) y total del ciclo de la Matrix |
| NIKKE | Union Raid, Solo Raid, Coordinated Operation | notas oficiales (nikke.gg) | según ranking: descripción sin cifras |
| Arknights | Annihilation (una barra por semana: el tope de 1800 Orundum se reinicia los lunes a las 11:00 UTC; el mapa rota cada ~3 meses), Contingency Contract | datos del cliente (`campaign_table`, `stage_table`) | 1800 por semana + Orundum de primera vez del mapa en su primera semana |
| Blue Archive | Total/Grand Assault, Final Restriction Release, Joint Firing Drill | bucket `raids`/`events` de bluearchive.wiki | según rango: descripción |
| HI3 | Memorial Arena | ciclo fijo documentado (martes 04:00 – lunes 02:00, UTC+8) en `cycles.ts` | según grupo: descripción |
| R:1999 | Limbo | ciclo fijo documentado (días 1 y 16, 05:00 UTC+8) en `cycles.ts` | descripción |
| CZN | Full-Scale Offensive, Virtual Tactical Simulation (+ Spiral Tower si aparece) | avisos de STOVE (VTS) + lista de Game8 (`game8Recurring`, sección "List of Current Events"; su "Permanent Events" agrupa los modos recurrentes) | lista de recompensas de Game8, sin cifras |
| NTE | Hunter's Crucible | eventos (Game8/neverness), reclasificado | descripción |
| Endfield, Uma, Limbus, BD2 | propios de cada fuente | — | — |

**Sin rotatorios por falta de fuente fiable:** HI3 Abyss (horario no documentado),
Epic Seven (STOVE solo publica el resumen al acabar cada temporada de World Arena; Game8 no tiene lista de eventos de E7) y Stella Sora (sin información). PGR y HI3 no están en Game8. FGO no tiene.

## AFK Journey (añadido el 7 nov 2026) y candidatos descartados

- **AFK Journey** (`src/sources/afkjourney.ts`): wiki de Fandom `afk-journey.fandom.com`, al día. Eventos de "Category:Events" (`{{Event Infobox |time_start |time_end |group}}`)
  con recompensas sumadas de sus `Card List`/`Item List` (sin tarjetas de enemigo ni "Event Points"); las ediciones con fecha de modos de Guild/Strategy
  ("Horn Rally/2026-11-02", "Treasure Rush/…") son rotatorios. Banners: subpáginas "Rate Up Recruitment/<fecha>" (`{{Rate Up Info |hero |time_start |time_end}}`).
  Horas en UTC (documentación de sus plantillas). Arte de banners: imagen de la página o "Recruitment Rate Up <héroe>.png" (los Rate Up Return reutilizan la del original). Tiradas: Invite Letter = 1, 300 Diamonds = 1. **Sin códigos**: la página "Redemption Code"
  está marcada para rehacer y su lista de activos es de 2024. 3 consultas por ciclo.
- **Descartados (7 nov 2026)**: Solo Leveling: Arise (su Fandom dejó de registrar eventos en primavera de 2026), Duet Night Abyss, Ananta, Honkai: Nexus Anima y
  Snowbreak (wikis sin actividad desde jul–sep), Etheria Restart y Silver and Blood (sin wiki en Fandom); Prydwen solo tiene página de banners de WuWa, NTE, CZN y NIKKE.

## Infinity Nikki (añadido el 7 nov 2026)

- **Wiki** (`src/sources/infinitynikki.ts`, `infinity-nikki.fandom.com`): eventos de "Category:Events" (`{{Event Infobox}}` con hora y zona, UTC-7) con recompensas
  de sus `Card List`; banners de "Category:Resonances by Date Descending" (`{{Resonance Infobox}}`); códigos de "Redeem Code" (`{{Code Row}}`, solo no caducados).
  La wiki tarda en registrar la 2.ª fase de cada versión y los banners (el 7 nov el último banner registrado era del 23 sep).
- **Discord** (`infinitynikki:1568519866464600217` en `DISCORD_CHANNELS`): sigue `#game-news` y `#redeem-codes` del Discord oficial. Sus anuncios mandan sobre la wiki
  (`officialFirst`) y cubren lo que esta no tiene; `discord.ts` ahora también extrae **códigos** ("Redemption Code: …", o el código solo en una línea) con sus
  recompensas y caducidad, y reconoce "Resonance" como banner. Discord no copia mensajes antiguos: solo llega lo publicado desde el 7 nov.
- Tiradas: Revelation Crystal = 1; 120 Diamonds = 1 (precio en tienda). La web oficial firma sus peticiones (`chaos.infoldgames.com`): no se usa. Game8 abandonó el juego en 2025.

## Duet Night Abyss (añadido el 12 nov 2026)

Se había descartado el 7 nov porque su Fandom (`duetnightabyss.fandom.com`) dejó de actualizarse en marzo de 2026; ahora va con Game8 + Discord (`src/sources/dna.ts`).
- **Game8** (3 páginas por ciclo, caché de 6 h; añadidas a la lista del proxy): eventos de "List of All Events and Schedule" (`archives/559948`, tablas de vigentes
  y próximos; solo el día → horas del servidor y "≈"), banners Myriad limitados de "Banners" (`archives/554952`; el fin, si no lo dice, es el del otro banner que
  empezó el mismo día) y códigos de "Redeem Codes" (`archives/557781`, `syncGame8Codes`). La versión (p. ej. 1.7) sale de la frase del banner.
- **Servidor**: Asia (UTC+8), Europa (UTC+1) y América (UTC-5) cambian a la misma hora local (inicio 10:00, fin 05:00). La app usa **América (UTC-5)**,
  en Game8 y en Discord (`pickRegion` deja solo la línea de América de los avisos con un periodo por región; `SERVER_ZONE` para "(server time)" en los tuits).
- **Discord** (`dna:1570290121004294244` en `DISCORD_CHANNELS`): anuncios oficiales y tuits reenviados de @DNAbyss_EN. Mandan sobre Game8 (`officialFirst`).
  El lector entiende ahora los rótulos entre corchetes ("◈ [Event Duration]"), la línea del autor de un tuit, y las recompensas "◈ [Rewards]" +
  "[Pristine Hourglass], [Coin]" (sin cantidad: salen en la ficha sin cifra y sin tiradas).
- **Desafío**: Immersive Theatre, ciclo de 28 días desde el 20 oct 2026 (Game8 y allthings.how), calculado (`dnaTheatre`).
- **Tiradas**: solo hay gacha de cosméticos (Myriad); personajes y armas se consiguen con Secret Letters, no con tiradas. 1 Hourglass (Prismatic = limitado,
  Pristine = permanente) por tirada; 160 Phoxene / Phoxene Plumule = 1 Hourglass; pity 90 (Game8, "Myriad Gacha Currency").
- **Calculadora**: sin ingresos diarios fijos (el Phoxene llega de eventos, códigos y Trial Rank, sin tabla fiable); pase mensual 90 Plumule/día (allthings.how).
- **Recompensas con cantidades**: Game8 solo da un resumen por evento (abrir cada página costaría ~15 consultas por ciclo); las cantidades llegan por Discord.

## Trickcal: Chibi Go (añadido el 12 nov 2026)

Versión global (Epid Games / Bilibili), **un solo servidor en UTC+9**: no tiene selector de servidor. Fuente: `src/sources/trickcal.ts`.
- **lootandwaifus** (2 páginas por ciclo, caché de 1 h, 3 s entre peticiones; añadidas a la lista del proxy):
  - Banners: "Banner history" (`/trickcal-chibi-go-banner-history/`, lista GLOBAL, mismo HTML que la de NIKKE). Un banner por Apóstol, con retrato, rol,
    personalidad, posición y las insignias ELDYNE / RE-RUN. Las fechas son días UTC: el aviso oficial "2026/11/12 04:00 - 2026/11/19 10:59 (UTC+9)" sale como
    "Nov 11 - Nov 19". Inicio 19:00 UTC y fin 01:59 UTC, marcados "≈" hasta que llega el aviso oficial.
  - Códigos: "free codes" (`/guides/trickcal-revive-codes/`, tabla "Active codes"; se quitan las fichas emergentes de cada objeto).
- **Discord** (`trickcal:1570298824088363058` en `DISCORD_CHANNELS`): tuits oficiales de @trickcal_en reenviados por Readybot. Son la **única fuente de
  eventos** y la de las horas exactas (mandan sobre lootandwaifus con `officialFirst`; el banner conserva el retrato de lootandwaifus si los nombres coinciden).
  Cambios en el lector, probados con los tuits de Vivi/Rohne y Dreamland: se quita el autor del tuit ("Trickcal:Chibi Go" + "@trickcal_en", y el título
  "**… (@trickcal_en) on X**"), los emojis delante de la línea ("💜The Dreamland event…" → "Dreamland") y "★3 Vivi,★3 Rohne Limited-Time Rate Up" da un banner
  por Apóstol. Comparado con los mensajes reales de los otros 9 canales: mismo resultado que antes.
- **Sin fuente**: lista de eventos en la web (lootandwaifus no la tiene, Prydwen rechaza el `fetch`, Fandom abandonada), rotatorios con calendario fijo (PvP y
  Yggdrasil Dig Site no publican su ciclo) e ingresos diarios de Crystal Leaf o pase mensual (ninguna guía da cifras).
- **Tiradas**: 100 Crystal Leaf por reclutamiento, 1000 el x10 (Prydwen; lootandwaifus: "500 gems (5 singles)"); Recruitment Ticket = 1. Sin pity:
  Devotion canjea el Apóstol a las 200 tiradas (300 si es Eldyne). Los Card Ticket (gacha de cartas) no cuentan.

## Girls' Frontline 2, Monster Hunter Outlanders y BLEACH: Soul Resonance (añadidos el 12 nov 2026)

Pensados para tener **varias fuentes** cada uno: la web de la comunidad da la base y los anuncios oficiales por Discord (canales `gfl2`, `mho`, `bleach`, que el dueño
añade a `DISCORD_CHANNELS`) mandan en nombres y horas (`officialFirst`). Fuentes nuevas en la lista del proxy: `iopwiki.com/api.php` (dentro de `wiki`, 2 s entre peticiones),
`gamewith` (4 páginas, 6 h, 3 s) y `gameguide` (1 página, 6 h, 3 s); Game8 suma la página de códigos de MHO.

**Girls' Frontline 2: Exilium** (`src/sources/gfl2.ts`; servidor global, horas UTC-4). IOP Wiki, 3 consultas por ciclo:
- Eventos: "GFL2 Events", plantillas `{{EventPeriod|…|server=EN}}` con inicio y fin **exactos**; imagen de cada sección. Recompensas: tabla "Event Shop" de la página de
  cada evento (Collapse Piece, Access Permission y Targeted Access Permission; una sola consulta `prop=revisions` para todas). Concurso de popularidad: menor.
- Banners: "GFL2 Banners", sección EN por años. Primera muñeca = la limitada (nueva si la wiki la enlaza; si no, "Rerun"), con su arma limitada como etiqueta; las otras dos, SR.
  El retrato sale de la wiki (página de la muñeca; para las reposiciones, la del enlace de su primer banner, o "<nombre> (GFL2)").
- **Sin fuente**: códigos (la wiki no los lista; los agregadores se contradicen) → solo por Discord. Rotatorios (Gunsmoke Frontline, Expansion Drills, Military
  Simulation): la wiki da recompensas pero no fechas, no salen en la línea de tiempo.
- Tiradas: 150 Collapse Piece; Targeted Access Permission = 1 (Access Permission es del permanente: se lista, no cuenta). Calculadora con "Monthly currency income"
  de la wiki: diarias 110, semanales 345, 175 al mes y Military Simulation 300; sin Gunsmoke ni Expansion Drills (sin fechas de reinicio). Pity 80.

**Monster Hunter Outlanders** (`src/sources/mho.ts`; versión global de Level Infinite, NA/JP/EU; la de Garena no se cubre). GameWith (gamewith.ai, en inglés, actualizado a diario):
- Eventos ("Event List") con imagen y recompensas de sus tablas ("Rutacoin ×750", "Day 3 | Featured Contract ×2"); los permanentes no salen.
- Banners ("Current Banners"): destacado y rotatorio con su adventurer; el de principiante y el permanente no caducan y no salen.
- Rotatorios: la temporada ("Season Guide", con su jefe) y Monster Challenge (Master), fases de 2 semanas desde el 3 nov 2026.
- Códigos: "Redeem Codes" de GameWith (con la nota "Global only") + Game8 (archives/634765), sin repetir.
- Horas: solo días "(server time)". Se supone el reinicio de las 05:00 en UTC+8 (la zona en que GameWith da sus horarios) y todo va "≈" hasta que lleguen los avisos por Discord.
- Tiradas: 150 Rutacoin; Featured Contract = 1 (Standard Contract no cuenta). Calculadora: diarias 50, semanales 100, meta 120 (destacado garantizado).

**BLEACH: Soul Resonance** (`src/sources/bleach.ts`; global de Crunchyroll). Códigos de game.guide (lista activa comprobada a diario).
- **Sin fuente web** de eventos ni banners: la web oficial es la de Asia y carga las noticias por JS desde otra API; la wiki de Fandom está abandonada (25 páginas);
  Game8, GameWith, Prydwen y lootandwaifus no lo cubren; las guías de banners son artículos sueltos sin fechas. Llegan **solo por Discord** (canal `bleach`).
  Por eso va como `wip` ("En construcción") hasta que su copia traiga eventos vigentes.
- Tiradas: 160 Spiritual Jade (también "Jades" en los códigos); billete = 1; pity 80 sin 50/50. Sin tabla fiable de ingresos diarios.

## Onmyoji, Path to Nowhere, Sword of Convallaria y MONGIL: STAR DIVE (añadidos el 13 nov 2026)

Fuentes nuevas en la lista del proxy: `gamewith-net` (gamewith.net, 2 páginas de SoC, 6 h, 3 s), `starforce` + `xdcdn` (avisos oficiales de SoC),
`pocketgamer` (códigos de SoC, PtN y MONGIL; 1 página por juego, 6 h, 3 s; robots.txt "Allow: /") y la página `other-games/mongil-star-dive` de Prydwen.
Las wikis (Fandom y wiki.gg) ya entraban por `wiki`. Steam se probó y no sirve: SoC dejó de publicar avisos en 2025 y Onmyoji en 2022; PtN y MONGIL no están.

**Azur Lane** (`src/sources/azurlane.ts`; 13 nov 2026). El canal de Discord (tuits de @AzurLane_EN) perdía avisos y daba títulos malos, así que se le sumó la web oficial:
los avisos de mantenimiento de azurlane.yo-star.com/news/ (fuente `yostar-al`; WordPress, robots.txt sin reglas), con bloques `<strong>New Events</strong>`,
`New Characters` ("Rate up in event construction pool" → banner de construcción limitada), skins, tienda, muebles… (menores) y su periodo. Hasta 3 avisos de los
últimos 40 días. Si un cosmético llega por las dos vías, se queda el de la web (`azurDedupe` en index.ts). Lector de Discord: títulos sacados de frases sin "The
following new …" y guiones dentro del nombre ("Battle UI - Angels' Stage is available between 11/12 - 11/26").

**Onmyoji** (`src/sources/onmyoji.ts`; servidor global). Sin avisos oficiales legibles: su web en inglés (en.onmyojigame.com) dejó de publicar noticias en abril
de 2020 y su Discord está abandonado. Wiki de Fandom, página "Events/Global": una tabla por año con la imagen de cada evento
(el nombre es el del archivo) y su periodo solo en días ("November 11th - December 8th"). Día entero 00:00 → 23:59 en hora del servidor global, EST (UTC-5; reloj "Server Time" de la portada de la wiki), todo "≈". Un solo servidor: sin selector de región.
- Banners: "Memory Scrolls …" y "Starry Return - …", con los shikigami del título; retrato de su página en la wiki ("SP Hyakuwa Hououka" → página "SP Hououka").
- Tiendas, packs, pases y aspectos: campaña menor (ocultos por defecto).
- **Sin fuente**: recompensas (los eventos nuevos no tienen página; los avisos oficiales no se pueden leer) y **códigos** (Onmyoji global no los publica con
  regularidad y nadie mantiene una lista).
- Tiradas: Mystery Amulet = 1; 100 Jade por invocación (wiki, "Summon"). Sin pity fijo.

**Path to Nowhere** (`src/sources/ptn.ts`; tres servidores: América UTC-7, Europa UTC+2 y Asia UTC+7, cada uno con su "Server Time"; los datos van en hora de América y el selector de región de servers.ts los desplaza). La wiki de Fandom dejó de seguir los eventos en 2024; la de wiki.gg
(pathtonowhere.wiki.gg) los pone en su portada, plantilla "MP/Middle": `{{MPEvent|nombre|fecha con hora (Server Time)|tipo}}` (Story/Event, SO = pase,
LA = arresto limitado, EA = arresto de evento) y los Sinners nuevos (`{{CharacterPortal|Requiem|S}}`). Imagen "<nombre> Banner.png", retrato "<nombre> Skin1 Icon.png".
- Reparto de los Sinners nuevos (la wiki no dice cuál va en cada arresto): la S con "·" (variantes limitadas) al limitado; el resto, y la A nueva, al de evento.
- Códigos: PocketGamer (sin el detalle de recompensas). **Sin fuente** de recompensas de eventos.
- **Avisos oficiales de la web** (fuente `aisno`): ptn.aisnogames.com pide su lista a `/api/news?offset=0&limit=6&locale=en-EN` y cada aviso es `/en-EN/news/<id>`
  (Next.js, texto en `__NEXT_DATA__`). Sale uno grande por versión con todos sus eventos numerados y hora exacta (`ptnNotice`); mandan sobre la wiki, que aporta la
  imagen y los arrestos (no van en esos avisos). El 13 nov 2026 dio 12 eventos de "The Dying Echo".
- **Próximos banners y reposiciones** (p. ej. una vuelta de Clementine): la wiki no los anuncia; solo salen en el X oficial (@PathtoNowhereEN), que no se puede
  leer. Con un canal de Discord "ptn" en `DISCORD_CHANNELS` (siguiendo sus anuncios) entran solos: el lector entiende "Rerun Exclusive Arrest", "S-Class Sinner
  [Clementine] or [Shalom]" y "(Server Time)" = UTC-7.
- Tiradas: 180 Hypercubes por arresto (dos guías coinciden; la wiki no tiene los precios). Pity 80.

**Sword of Convallaria** (`src/sources/soc.ts`; servidor global, UTC-4).
- GameWith (gamewith.net): "List of Available Banners" (banners en curso con su fecha de FIN y los iconos de todos los personajes) y "List of All Available
  Events" (eventos en curso con fin y descripción).
- Avisos oficiales de mantenimiento (la API de noticias de soc.xd.com): cada evento con inicio y fin exactos. Si un banner oficial acaba a la misma hora que uno de
  GameWith, este toma su inicio; si no hay aviso (los parches pequeños no lo tienen), el inicio se estima (14 días antes del fin, sin pasar de hoy) y se marca estimado.
- Códigos: PocketGamer. **Sin fuente** de recompensas con cifras.
- Discord (canal `soc`, 13 nov 2026, sigue #official-news y #social-media-news): los tuits dan la hora exacta de lo que la web no avisa. El lector entiende
  "A new event, The Frontier Line, will be available…", "Upcoming Limited-Time Summon Event: Get Together" (banner; destacados de 'the probability of summoning
  "Lukamar" and "Pooch Runrun"') y los sorteos de aspectos ('Live Skin "After the Midnight Snow" event', menor). Periodo "12:00, Nov 13, 2026 – 23:59, Dec 3, 2026 (UTC-4)".
- Próximo personaje: "List of Upcoming and New Characters" de GameWith (70901; p. ej. "Arman?"), sin fecha: banner estimado de 14 días tras el de personaje en curso.
- Tiradas: 150 Hope Luxite o 1 Secret Fate (BlueStacks, GameWith). Calculadora con meta 180 (destacado garantizado).

**MONGIL: STAR DIVE** (`src/sources/mongil.ts`). Banners de Prydwen (hora exacta, misma lectura que WuWa o NTE) y códigos de PocketGamer.
- Eventos: avisos oficiales del tablón "Events" del foro de Netmarble (fuente `netmarble` del proxy: la API pública que usa la web, lista y aviso suelto; la
  lista mezcla idiomas y solo se leen los avisos en inglés). Cada aviso trae varios eventos ("🌠 Event 3. M.A.D.'s 7-Day Gifts") con periodo en UTC, imagen,
  cómo participar y recompensas ("Compass of Destiny x1" → tiradas). "After the 11/10 maintenance" no da hora: se usa el inicio del banner de la versión.
  GameWith y la wiki.gg se quedaron en mayo/octubre de 2026 y no se usan para eventos.
- Próximo personaje anunciado sin fecha (tarjeta "teased" de Prydwen, p. ej. Lou): banner estimado a continuación del actual, con su misma duración.
- Retratos de mongil.wiki.gg ("<Nombre>Portrait.png") cuando la wiki los tiene (M.A.D. aún no).
- Tiradas: Compass of Destiny = 1; 160 Starlight Crystal = 1 Compass. Pity 90.

**Retratos de los destacados** (`withFeaturedIcons` en `src/collector.ts`, 13 nov 2026). Antes solo los buscaba cada navegador con la imagen principal de la página del
personaje (PageImages), que las wikis de wiki.gg no tienen: faltaban en 15 juegos. Ahora el recolector prueba el archivo de icono de cada wiki ("<nombre> icon.png",
"Resonator <nombre>.png" en WuWa, "<nombre> Covenant Avatar.png" en la IOP Wiki, "<nombre> Skin1 Icon.png" en PtN…) y después PageImages, en lotes de 50, y la copia
ya sale con el retrato. Juegos sin wiki (BD2, MHO, Stella Sora) siguen sin retrato salvo que su fuente lo traiga.

**Iconos de recompensas** (13 nov 2026). `withItemIcons` (recolector) prueba primero los archivos de icono y, si no hay, la imagen principal de la página del objeto
(PageImages, para aspectos, trajes y objetos con nombre propio). MONGIL toma el icono de la imagen que su aviso pone delante de cada recompensa. Revisión:
`node scripts/check-icons.mjs`. **Sin fuente de iconos**: CZN (su wiki de Fandom está vacía y ni Game8 ni GameWith listan sus objetos con imagen), "Radiant Coin"
y los sellos de MHO (no están en la lista de objetos de GameWith), y algunos trajes y cosméticos sin página en su wiki (Infinity Nikki, Honkai 3rd, AFK Journey).

## Suikoden STAR LEAP (añadido el 13 nov 2026)

`src/sources/suikoden.ts`. Juego solo de Japón (Konami, 7 ago 2026), horas en JST (UTC+9), sin selector de servidor. Fuente nueva del proxy: `kaiden`
(www.kaiden.gg, robots.txt "Allow: /", sin anuncios; 6 h de caché, 3 s entre páginas; solo /gacha/, /events/, la página de cada evento, /tower/, el blog del juego
y sus avisos). 6–7 páginas por ciclo.
- **Banners**: /gacha/ (inicio y fin exactos, arte y destacados con su cara). Los permanentes ("Always available") no se listan.
- **Eventos**: los Event RPG de /events/ con sus personajes; el que está en curso, con "Everything the event pays" (recompensas con icono y tiradas).
- **Desafío**: el Transient Chamber de la Mirage Tower (cambia cada mes; /tower/ trae el actual y el siguiente con fecha y recompensas).
- **Regalos**: los avisos del blog con tabla "Gift | Rewards | Claim by (JST)" salen como eventos (empiezan el día del aviso, "≈").
- **Lo próximo** (estimado): la pickup del siguiente episodio del Event RPG ("Next episode", a las 18:00 JST como las anteriores) con los invitados "Not yet released",
  y las series "Off the schedule" sin fecha (p. ej. "D. Galaxy Conqueror 3") tras el último banner vigente.
- **Códigos: no hay**. El juego no tiene canje de códigos (el soporte de Konami no lo menciona); los regalos llegan a la caja y ya salen como eventos.
- **Sin icono / sin retrato**: "Hero Piece" (Kaiden no le pone imagen en ninguna página) y los personajes aún no publicados (Kasumi, Suigetsu…), que no tienen
  página hasta que salen. No hay wiki del juego en inglés que los cubra.
- La web oficial (konami.com/games/suikoden/star_leap/jp/ja/) no tiene lista de noticias: los avisos salen solo en X (@GensoSuikodenSP).
- Tiradas: 150 Fantasy Stones o 1 "Season N Gacha Ticket". Calculadora con meta 200 (los puntos del banner compran al destacado).

## Wizardry Variants Daphne (añadido el 14 nov 2026)

`src/sources/daphne.ts`. Drecom, un solo servicio mundial (la misma app en todos los países, con varios idiomas): los avisos en japonés y en inglés dan
las mismas horas en JST (UTC+9), así que no hay selector de servidor. Fuentes nuevas del proxy: `wizardry` (el feed RSS de noticias en inglés,
`wizardry.info/en/daphne/news/feed/` y `?paged=2`; 3 h de caché) y `wizardry-adv` (la lista oficial de aventureros, 5 páginas; 24 h). 3 s entre páginas.
Sin robots.txt que los cierre (WordPress.com). Hasta 8 páginas por ciclo, casi siempre desde la caché.
- **Banners**: los avisos de /news/adventures/ ("Clearwater Bride Lanavaille Arrives", "Chronicle of Battlefront Heroes [Season 2]") con su "Featured Period".
  Destacados: los del título ("A and B") o la lista "Only the legendary adventurers listed below will appear".
- **Eventos**: cada sección `<h2>`/`<h3>` de los avisos de versión, datos, campaña y evento con su periodo ("Event Period", "Campaign Period", "Season Dates":
  "11/12/2026 17:30 – 12/2/2026 23:59 JST"). Fuera: ventas, pases, intercambios y lo que cuelga de "Limited-Time Items". "Day of Blessing", descuentos,
  bonificaciones y la encuesta van como menores. Battlefront of Heroes es el desafío (temporadas de ~2 meses). Sin hora de inicio y del día del aviso:
  empieza a la hora de publicación (tras el mantenimiento), no a las 00:00 JST.
- **Recompensas y tiradas**: del propio aviso ("such as a total of 2 Unique Remains: …, a total of 400 Gems of Org"). 200 Gems of Org o 1 Unique Remains = 1 tirada.
- **Retratos**: la imagen de la tarjeta de cada aventurero en la lista oficial (epíteto + nombre; `legend` = 5★).
- **Iconos**: Gems of Org y Unique Remains, imágenes de la tienda oficial (`DAPHNE_ICONS`). **Sin icono**: el resto de objetos (Clock Tomes, "Remains of …"
  del intercambio, oro): ni la web ni la tienda los publican, y wizardry.wiki.gg (de toda la saga) pone una barrera anti-bots y apenas cubre Daphne.
- **Códigos**: PocketGamer (se canjean en la tienda oficial con el User ID).
- **Lo próximo**: solo lo que los avisos ya fechan ("[Announcement] …"). Los adelantos de personajes salen solo en X (@Wiz_Daphne_en), sin fuente legible:
  no hay banners estimados.
- Calculadora: 200 por tirada, meta 100 (marcas del banner), diarias 30 (misiones 20 + joyero 10), semanales 250 (misiones 200 + tienda oficial 50) y al
  mes Today's Supplies 400, Guild Points 500 y Bounty Medals 500 (wizardry.fasterthoughts.io, "Free-to-Play Resources").

## Aniimo (añadido el 14 nov 2026)

`src/sources/aniimo.ts`. Pawprint Studio / Kingsglory, global desde el 16 sep 2026 (PC, PS5, Xbox; móvil el 23 sep). **Tres servidores**: "Aniimo-Europe"
(UTC+0), "Aniimo-Americas" (UTC-4) y "Aniimo-Apac" (UTC+8), con selector (`servers.ts`, base Americas). Casi todo cambia a la misma hora LOCAL de
cada uno (04:00, el reinicio diario), pero la actualización de versión y el fin de temporada son a la vez en todo el mundo.
Sin fuentes nuevas en el proxy: la API de noticias de Steam (`steam`), dos páginas más de `game8` (archives/622475 y 619365) y `pocketgamer` (`aniimo`) de respaldo.
1 consulta a Steam y 2 páginas de Game8 por ciclo.
- **Eventos (oficial)**: los avisos de Steam (app 4126040) dan cada evento con las tres regiones («「Aniimo-Europe」2026/11/20 04:00 ~ 2026/12/10 03:59
  (UTC+0)», «"Aniimo-Americas" After the version update ~ 2026/12/9 19:59 UTC-4»): se guardan las tres en `servers`, así que no hay desfase calculado.
  "After the version update" = fin del mantenimiento de ese aviso; "After the November 26 version update" = ese día a la misma hora UTC ("≈").
  Fases ("Phase 1:") → un evento por fase. Vein Abundance → uno por región con su Prismana. Varias tandas sin rótulo (las pistas de Aniimo Dash) → un
  solo periodo. Steam y Game8 traducen distinto algunos nombres ("Prismana Photo"/"Prismana Snapshots", "Aniimo Go!"/"Aniimo Dash"): `ALIAS`.
- **Eventos (Game8)**: "List of Events and Schedule" aporta la imagen y las recompensas con icono, y los eventos que no salen en Steam (marcados "≈":
  Game8 solo da el día, "11/6 ~ 11/19").
- **Banners**: el juego **no tiene gacha de criaturas**. El único gacha es **Lightweave** (trajes): sale en el aviso de versión («go to "Lightweave" to
  obtain the new appearance set»). Su fin no se publica: se estima en 4 semanas (de versión a versión) y lo corta el siguiente.
  **Sin retrato**: ninguna fuente permitida publica la imagen del traje a tiempo (la lista de trajes de GameWith va atrasada; metabot.gg es de fans y no está en el proxy).
- **Desafíos**: Glamour Star (por fases, de Steam) y Holo-Battle Interlink (cada semana, jueves 04:00 → lunes 03:59 de cada servidor, calculado).
- **Versiones**: la temporada ("S1 Departure with the Wind: Part 2", Companion Handbook) con su fin; la siguiente (S2) estimada al acabar.
- **Recompensas y tiradas**: de Game8. 38 Glimmer = 1 Lightweave Ticket = 1 tirada (Glimmer solo compra 20 sueltos y un pack de 5 por traje:
  la cifra es orientativa).
- **Códigos**: Game8 ("Redeem Codes"); PocketGamer si Game8 no da ninguno.
- Calculadora: 38 por tirada, sin pity confirmado (las guías hablan de canjear el traje por 3000 Lightweave Fragments), diarias 30 Glimmer (Daily
  Activity; games.gg, mmodude y nerdschalk; Mobalytics dice 400, parece un error).

## Horizon Walker (añadido el 19 nov 2026)

`src/sources/horizonwalker.ts`. Gentlemaniac; global en Steam (app 3279780), Google Play, App Store y Erolabs desde el 25 ago 2025. **Juego +18**: solo se usan
el arte de los eventos, el del Vanguard o arma nuevos, los retratos de carta y los trajes que no sean explícitos (regla del dueño); nunca escenas de afecto.
Un solo servidor con el horario de Corea (KST): sin selector en `servers.ts`. Por ciclo: 1 consulta a Steam (`steam`, 20 avisos), 3 páginas de gacha.gg
(`gachagg`, caché de 12 h) y 1 de ucngame (`ucngame`).
- **Eventos y banners (oficial)**: notas de parche de Steam («《Horizon Walker》l Patch Note», cada dos jueves, mantenimiento 09:00–12:00 KST). Cada «◆ …» con
  «Event Period: Nov 19, 2026 (Thu) after maintenance ~ Dec 3, 2026 (Thu) before maintenance» (after = 12:00 KST, before = 09:00 KST) o «… ~ Dec 17, 2026 (Thu)
  10:00 KST». Banners de «◆ Special Search Schedule» («2 Special Searches begin: Caller of the Ancestors, Dorothea / Wail of the Vengeful Dead» + «* Period»):
  "Título, Nombre" = Vanguard; sin coma, arma, o título de un Vanguard sacado de los pases («[Intelligence Division's Wildcard, Yui Pass]» → Yui).
  Las "Part 1/2" de un evento se unen. Logins de 7 días y bingos de crecimiento salen como eventos normales (a la vista, por petición del dueño). Los pases y packs de pago no.
  Las búsquedas temporales «◆ New Feature – FairyNet: Special Dash» («will be available from Oct 8 to Oct 22») salen como banner con los Vanguards
  de su lista «Available Vanguards/Mercenaries» (los que no tienen carta en ninguna fuente se omiten); la «Start Dash» no caduca y no sale.
- **Recompensas e iconos**: gacha.gg `/horizon-walker/events`, la tienda de canje del evento en curso («On now», cantidad × límite por evento, con icono).
  Sus fechas van atrasadas (actualizada el 9 nov): solo se usan sus objetos. Un evento recién empezado sale sin recompensas hasta que gacha.gg lo añada.
  **Sin icono**: Extercium (ni gacha.gg ni los avisos publican su imagen; se probaron los nombres de archivo del juego) y lo que no esté en las tiendas (`HW_ICONS` cubre billetes, contratos y materiales comunes).
- **Retratos**: cartas de gacha.gg (`/characters`, `<nombre>-card.webp`) y armas (`/weapons`); un Vanguard o arma recién salidos, la imagen de su apartado
  «◆ New Vanguard: X» / «◆ New Weapon: X» de las notas.
- **Códigos**: ucngame («Valid until November 30th, 2026»; se quitan los caducados). PocketGamer redirige a noticias, lootandwaifus no tiene página y
  gacha.gg no lista ninguno.
- **Lo próximo**: los avisos no anuncian con nombre lo siguiente (la hoja de ruta va en imagen). Solo la siguiente actualización como versión estimada (+14 días).
- **Calculadora**: 100 Extercium por Special Search; 1% de EX, la 50.ª siempre EX y es el destacado (gacha.gg): pity 50. **Sin ingresos diarios publicados**
  (19 nov 2026: NamuWiki responde 403, gacha.gg no lo da y la guía japonesa de note.com solo dice que las diarias y semanales dan Extercium, sin cifra;
  el calendario de login da billetes del banner permanente). Cada jugador pone los suyos.
- **Rotatorios**: Special Operation, Recovery Operations y Arena sin temporadas con fecha.

## MAke Drama: MAD (añadido el 19 nov 2026)

`src/sources/makedrama.ts`. Wemade Connect; Corea desde el 4 jun 2026 y global (mismo servicio, mismas fechas) desde el 8 oct 2026. **Juego +18**: las capturas
de Steam son explícitas y NO se usan; el arte del catálogo es el fondo de su web oficial (mad.wemadeconnect.com) y los retratos son los iconos de cara.
Horas en KST, sin selector de servidor. Por ciclo: 4 JSON de MAD Viewer (`madviewer`, caché de 6 h), 1 página de MEmu (`memuplay`) y 1 de ucngame.
- **Eventos, recompensas y banners**: MAD Viewer (mad.altterisk.cc, base de datos de fans hecha con los datos del juego; robots.txt "Allow: /"):
  `/data/events.json` (inicio y fin exactos, fin de las fases, cartel, destacados, tienda, caja de premios y asistencia, con nombre e icono de cada objeto)
  y `/data/gacha_banners.json` («Rate-Up Summon (Yomi)», periodo, 120 Seeds y 200 de kilometraje). Recompensas = asistencia + tienda (por su límite) +
  primera ronda de la caja + premios por tiradas. Tiradas: billetes Rate-Up + Seeds / 120.
- **Eventos de misiones** (`missions` de tipo "event_hub" con fin en rewards.json): los de puntos diarios («Tied Together by Fate»: misiones que
  suman puntos y premios por tramos; las que se reinician cada día cuentan una vez por día) y los de cada banner («Sparkling Signal, New Encounter!: Yomi»,
  billetes Rate-Up por conseguir y subir a la destacada; a la vista, sin tiradas porque solo pagan si la consigues). Sin cartel: las pestañas del juego
  son ilustraciones subidas de tono; el del banner lleva el retrato.
- **Iconos**: los del juego en MAD Viewer (`/icons/char/Icon_CH0003.webp`, `/icons/item/…`, `/icons/banner/…`): todo con icono.
- **Códigos** (cambiado el 26 nov 2026): MEmu (memuplay.com/blog/make-drama-mad-codes.html, robots.txt "Allow: /"; tabla Codes | Rewards | Expire
  con la caducidad en UTC+9) es la lista, y ucngame pone fecha a los que MEmu deja sin ella («Valid until November 11th, 2026»); se quitan los
  caducados. lootandwaifus se dejó: su tabla es la del servidor coreano, sin tocar desde el 10 nov, y daba como activos 261111DAY, MAD1STONE,
  2026MADGLOBAL… ya caducados, sin MADSTEAM50K. game.guide y gacha.gg dicen que no hay ninguno (no conocen MADSTEAM50K). ucngame da a MADSTEAM50K
  el 20 nov y MEmu el 20 dic 23:59 KST (igual que makedrama.wiki): manda la fecha de MEmu.
- **Modos con temporada** (`/data/rewards.json` y `/data/archive.json` de MAD Viewer): Arena y Total War (una semana cada 28 días) e Infinity Archive (28
  días), con hora exacta y también las temporadas ya programadas (Arena hasta feb 2027): son lo próximo con fecha. Arena y Total War pagan según el
  puesto: salen sin tiradas y en la calculadora son elecciones; Infinity Archive da 1200 Seeds fijos.
- **Lo próximo de eventos y banners: sin fuente**. No publica avisos en Steam desde el prerregistro (solo Naver Cafe y X, sin página legible; NamuWiki
  responde 403 a las lecturas automáticas y las notas de LanceDEX se cargan con JavaScript). Banners de 14 días que cambian los jueves.
- **Calculadora**: 120 Seeds por tirada, 2% el destacado, kilometraje 200 (pasa al banner siguiente): pity 200. Diarias 60 Seeds (misión diaria: 20 + 40),
  Infinity Archive 1200 cada 28 días; Arena (30–1500) y Total War (700–1500) por puesto.

## StarSavior (añadido el 16 nov 2026)

`src/sources/starsavior.ts`. Studiobside, global desde el 19 mar 2026 (PC/Steam, iOS, Android). Dos servidores, **Global** y **Asia** (Corea, Japón y Asia fusionados el 22 oct 2026), pero **con el mismo horario**: un solo parche, horas en UTC y el mantenimiento de los jueves a la vez (01:00 UTC = 10:00 JST en los avisos japoneses). Sin selector en `servers.ts`.
Sin fuentes nuevas en el proxy: la API de noticias de Steam (`steam`, app 3609080; **hasta 50 avisos** en vez de 20: publican 5–10 por semana y las
notas de una actualización valen 3 semanas), una página más de `prydwen` (`/other-games/starsavior/banners`) y una de `pocketgamer` (`star-savior`).
1 consulta a Steam, 1 página de Prydwen y 1 de PocketGamer por ciclo.
- **Hora del juego**: el día cambia a las 15:00 UTC (00:00 KST; «compensation … by November 6, 14:59 UTC») y eventos y banners cierran a las 19:00 UTC
  (04:00 KST). Las actualizaciones son los jueves con mantenimiento de 01:00 a 03:00 UTC (a veces prorrogado: el 12 nov acabó a las 07:00).
- **Eventos, modos y Select Observation (oficial)**: las notas de actualización de Steam («[November 12] Update Notes») dan cada apartado con su periodo
  exacto en UTC («▶ Period: After maintenance on November 12 – December 3, 19:00 UTC»). "After maintenance" = fin del mantenimiento de ese día, sacado de
  las propias notas o del "Maintenance Announcement" (el texto tachado de la prórroga se descarta). Los "Server Patch"/"Data Patch" no cuentan.
  Los "On-Time Event" semanales salen como evento pequeño con sus recompensas («1) 20,000 Lunar Elixir»).
- **Banners**: Prydwen (Savior y Arcana, nombre completo, inicio y fin exactos). Prydwen pone el inicio a las 04:00 UTC: si las notas de Steam dan el fin
  real del mantenimiento, se usa ese.
- **Rotatorios**: Cosmo Gate Prism (temporadas cada 14 días: una semana de juego y otra de liquidación sin acceso) y Guild Defense Prism (cada 28 días) salen
  de las notas; las temporadas siguientes se calculan desde la última publicada (`nextSeasons`, "estimated"). Gauntlet (pretemporada hasta el 10 ene 2027,
  14:00 UTC) y Overload Cube (7 semanas) vienen con su periodo en las notas.
- **Lo próximo**: los resúmenes de las retransmisiones ("Special Broadcast Summary") anuncian el evento siguiente («The [Memoirs of a Year Yet to Come] event is
  scheduled to run from December 3 to December 25») y sus Saviors («[Butterfly Dream: Lacy] will be available through Observation starting in Week 1 of …»):
  evento y banners estimados (inicio tras el mantenimiento del jueves de esa semana, 3 semanas de banner). En cuanto salen en Prydwen o en las notas, mandan esos.
- **Retratos**: sin wiki con iconos (Prydwen no tiene página de personajes y starsavior.com solo enseña los 15 del lanzamiento). Se usa la imagen que el propio
  aviso pone tras el nombre del Savior («[Gille]» + imagen; «● Butterfly Dream: Lacy (Sun Attribute, Assassin)» + imagen; con un solo destacado, la imagen tras
  su periodo). Las Arcana no llevan retrato (son cartas, no personajes); su banner lleva el arte de Prydwen.
- **Iconos de objetos**: Stellagem y billete de Observation destacada recortados (sin la cifra) de las capturas de tychara.com y guardados en
  `public/icons/starsavior-*.webp` (`STARSAVIOR_ICONS`). **Sin icono**: Lunar Elixir, Willpower y demás materiales (ninguna fuente permitida los publica).
- **Códigos**: PocketGamer, que solo da el código; las recompensas de los vigentes salen de SuperCheats/BlueStacks (`CODE_REWARDS`, jun 2026).
- **Tiradas y calculadora**: 200 Stellagems por Observation (reseña de gamingonphone); cada billete de Observation es 1 tirada. Sin pity, pero cada tirada
  da 1 Observation Record y con 200 se canjea el destacado (tychara, "Gacha System"): pity 200. Pase de pago (Stellagem Supply) 120 al día.
  **Sin ingresos diarios**: ninguna guía publica cuántas Stellagems gratis dan las diarias, las semanales o el Gauntlet; cada jugador pone las suyas.

## Iconos, lector de avisos y webs oficiales (12 nov 2026, segunda parte)

- **Iconos de recompensas** sin wiki (`withItemIcons` de `src/sources/index.ts`, después de unir Discord): MHO, de la "Item and Material List" de GameWith
  (`/en/items`, ~680 objetos con imagen en `img.gamewith.jp`); BLEACH, los iconos oficiales de la web global (Spiritual Jade, Kan, SR Character Recruit Letter;
  CDN de A PLUS JAPAN). GFL2 ya los trae el recolector de la IOP Wiki ("Item Collapse Piece.png"). Moneda de la calculadora: `iconUrl` en `pullPlan.ts`.
- **Lector de avisos** (`discord.ts`), probado con los mensajes reales de MHO y BLEACH (12 nov 2026) y comparado con los 10 canales anteriores (mismo resultado):
  "from <t:…>" / "to" / "<t:…>" en tres líneas; "Unlocks on …, lasts for 21 days"; fin abierto ("to the end of the special edition", "End of Season 0");
  nombre en la línea de encima del periodo; "Event Preview:", "Limited-Time Gacha", "Themed Event:" y "… Starts Today!" fuera del nombre; destacados
  'Limited SSR Character "Candice"'; horas por juego para los días sin hora (`DAY_HOURS`: BLEACH 11:00 → 08:00 UTC, mantenimiento de los miércoles; MHO
  03:00 → 14:59 UTC); "maintenance on <fecha hora>" sin fin como inicio aproximado de lo "after maintenance"; "Apex 8" ya no se lee como "Ape ×8".
  El analizador está separado (`parseNotices`) para leer avisos que no vienen de Discord.
- **Trickcal, web oficial**: "Event Notice" de trickcal.biligames.com/news/en/ (API `l11-web-api.biligames.com/game/news/page|detail`, responde sin la firma;
  servidor 113406, que cuadra con el global). Lector propio (`trickcalNotice`): apartados "1." y "①", periodo del apartado para sus Apóstoles, sin gachas de
  cartas, muebles ni plazos de canje. Mandan sobre lootandwaifus. 1 lista + hasta 3 avisos por ciclo (caché 2 h).
- **GFL2, web oficial** (12 nov 2026): `gf2-web-us-api.sunborngame.com/website/news_list/4` (eventos y banners, sin claves) y `/website/news/<id>`: un aviso
  por evento o banner ("[Themis' Game]", "Faelynn Rate Up!") con su **imagen** y "[Duration] 2026/10/29 9:00 ~ 2026/11/18 18:59 (UTC-4)". Mandan sobre la
  IOP Wiki (que completa recompensas, retratos y "Rerun"); corrigen la fecha de los banners (la wiki decía 28 oct; el aviso, 29 oct 09:00 UTC-4).
- **MHO, web oficial**: la sección Announcements del servicio de noticias de Level Infinite (`sg-community.playerinfinite.com`, POST con JSON y las
  cabeceras `x-gameid: 30075`, `x-areaid: global`; el proxy arma el cuerpo con `body(u)`). Sus "Update Notice" traen los "Event Preview" con hora exacta
  (Golden Check-In: 2026/11/05 21:00 – 11/19 20:59 UTC). La sección Events casi no se usa. Imágenes de los rotatorios: las de la Season Guide de GameWith.
- **Imágenes que faltan**: Trickcal (ni la web ni lootandwaifus ilustran los eventos; llegan con los tuits de Readybot por Discord), BD2 (sus avisos solo
  tienen tablas "image.png"), algunos menores de GFL2 y FGO. La app muestra el arte del juego en su lugar.
- BLEACH: la web global (playbleachsr.com) no tiene noticias, solo la del lanzamiento en PC; sigue dependiendo de Discord.
- Sin selector de servidor en los tres juegos nuevos: MHO avisa en UTC para "All Servers", BLEACH da un horario para EU y NA, GFL2 tiene un único servidor global.

## Servidor por juego y fichas de Endfield (12 nov 2026)

- **Selector de servidor** (`src/servers.ts`; chip al pie de cada tarjeta de "Mis gachas", `ServerChip` en `Views.tsx`): HoYoverse (Genshin, HSR, ZZZ, HI3; datos en Asia), WuWa y DNA (datos en América)
  y Endfield (datos en AMEU). Las horas se desplazan la diferencia de zonas salvo las pegadas a una versión (de 2 h antes a 6 h después de su inicio),
  y nada cruza un inicio de versión. Endfield usa las horas exactas de Asia de su wiki (columnas `Asia*` de la misma tabla Cargo, `GameEvent.servers`):
  no son un desplazamiento fijo. La elección se guarda en el navegador (`AppState.servers`), sin cuenta. Pedido por usuarios (comentarios del 12 nov).
- **Revisión de regiones (12 nov 2026)**: con selector, Genshin, HSR, ZZZ, HI3, WuWa, Endfield, DNA y **NTE** (añadido: cuatro servidores aislados con
  reinicio a las 05:00 locales). Por defecto, América. Reglas por juego en `REGIONS` (`servers.ts`): `maint` (horas de mantenimiento antes de la fecha de
  la versión; WuWa 7, el resto 5), `onlyOfficial` (NTE: solo se desplazan los avisos oficiales, en hora de América; los banners de Prydwen y los eventos
  de Game8 van en hora de Asia y se dejan), `localLaunch` (DNA: hasta la versión sale a la hora local de cada región). Las versiones estimadas no cuentan.
  Sin fecha de versión (NTE), los instantes en que empiezan o acaban 3+ cosas a la vez (con un banner) se toman como actualización/mantenimiento.
  **Horas no exactas (para revisar a mano)**: HI3 (toda la wiki, servidor supuesto Asia), DNA (Game8 da solo el día), NTE (eventos solo de Game8),
  WuWa (Endstate Matrix y los ciclos estimados de Torre/Whimpering Wastes) y los inicios/fines que dependen de una versión estimada (HSR 4.8, ZZZ 3.4).
- **Fichas de Endfield**: una consulta más por ciclo a `endfield.wiki.gg` (las páginas de los eventos vigentes, máx. 50): cita, requisitos y hasta 2 detalles (sin fechas ni horas, que ya salen en la ficha) y
  recompensas (también las que no dicen cantidad, para que salgan con icono) `{{I|…|n}}` / `{{Item|…|n}}` sumadas, con sus tiradas (Oroberyl y los HH Permit de evento).

## FGO: lo que viene a NA según JP, y NTE China (12 nov 2026)

- **FGO** (`fromJp` en `src/sources/fgo.ts`): NA repite el calendario de JP con unos dos años de retraso. Eventos de
  `api.atlasacademy.io/export/JP/basic_event_lang_en.json` (mismos ids que NA: lo que ya está en NA no se repite; sin nombre en inglés, permanentes ni
  Recollection Quest) y banners de la "Summon Banner List" de GamePress (`grandorder.gamepress.gg/summon-banner-list`, JSON `summonEventList` dentro de
  la página: nombre en inglés, servants, imagen, fechas JP y NA; robots.txt solo cierra `/admin/`; sin Lucky Bag). El retraso, en días, es la mediana de
  los 5 más recientes que ya salieron en los dos (sin reediciones ni lo simultáneo): 729 días el 12 nov 2026 (Mystery House Crafters, JP 6 nov 2024 →
  NA 5 nov 2026). Horas de NA: abre a las 04:00 UTC y cierra a las 03:59 UTC (todos sus eventos y banners de 2026 en Atlas). Todo sale "estimado" con
  la explicación (`d.fgoJp`). 2 consultas más por ciclo (12 h de caché). grandorder.wiki, que citaba GamePress, ya no existe (dominio en venta).
- **NTE China** (opción `cn` del selector, `servers.ts`): el servidor chino recibe cada versión unos 6 días antes (1.0: 23/29 abr; 1.2: 2/9 jul; 1.5:
  5/11 nov, avisos oficiales de Bilibili y nte.perfectworld.com). Su web oficial (yh.wanmei.com) tarda mucho desde fuera de China, así que no se lee:
  se adelanta todo el calendario global 6 días (versiones incluidas), en hora UTC+8, marcado "≈". Comprobado: los banners de la 1.5 caen el 5 nov a las
  11:00 (UTC+8), el fin del mantenimiento chino.

## Huecos de los juegos existentes (9 nov 2026)

- **Tiradas** (`RULES` en `src/sources/pulls.ts`), comprobadas en su wiki o en varias guías que coinciden: Blue Archive 120 Pyroxene, Limbus 130 Lunacy,
  FGO 3 Saint Quartz (Summon Ticket = 1), HI3 280 Crystals (Supply Card = 1), CZN 160 Crystals (Rescue Anchor/Amplifier = 1), Endfield 500 Oroberyl (HH Permit = 1),
  NTE 160 Annulith (Solid/Fabricated Dice = 1), Umamusume 150 Carats (Scout Ticket = 1). `pullsIn` acepta juegos sin reglas: lista las recompensas sin calcular tiradas.
  **Confirmadas por el dueño (9 nov 2026):** Stella Sora 300 Stellanite Dust; Epic Seven 5 Covenant Bookmarks = 100 Skystones = 1 tirada; CZN "Signal Amplification Anchor" = 1
  (banner limitado); Blue Archive "1-Recruitment Ticket" = 1 y "10-Recruitment Ticket" = 10 (`pullsIn` los reescribe como "Single/Ten Recruitment Ticket" para leerlos).
  Epic Seven lee las recompensas de sus avisos (tablas aplanadas "Covenant Bookmark 50"), salvo los de recompensas por compras. BrownDust2: 200 Dia = 1 (dato del dueño). Azur Lane: 2 Wisdom Cubes = 1 (construcción limitada: 2 cubos + 1500 monedas, wiki koumakan "Building"; los grupos permanentes cuestan 1).
- **Recompensas en el texto**: ahora se leen en CZN (secciones de los avisos de STOVE, y cada sub-evento con lo suyo), NTE (apartado "●" de neverness.gg) y en
  cualquier juego con canal de Discord (apartado del evento en el mensaje). Uma, FGO, Limbus, Endfield y BA (wiki) no traen recompensas en sus fuentes: siguen en 0.
  - **HI3** (11 nov 2026, `honkai3.ts`): de la página de cada evento, `{{currency|Nombre|N}}` y `{{item|Nombre|quantity=N}}`. Por objeto, el MAYOR entre
    el resumen de arriba y la suma del desglose (no se suman los dos); "Choose one of the following" = una opción (la que más tiradas vale) × los días
    citados ("3/5/7 days" = 3); fuera las notas de Ai-chan, las secciones de contenido/botín de suministros, las líneas de gasto o precio y los eventos
    de pago (Battle Pass, Spend Bonuses, rebajas, Time Capsule).
  - **HoYoverse**: los eventos sin recompensas buscan su página en la wiki por título (`{{Event Rewards}}`); en ZZZ, el `polychrome` de ennead se muestra.
  - **Arknights**: el proxy suma lo que reparten los logins del cliente (`akCheckinRewards` en proxy.mjs) y akdata lo pone en el evento.
  - **Blue Archive**: "up to 200 FREE recruitments" = 200 tiradas.
  - Epic Seven: sus tablas de recompensas son iconos sin nombre en el texto; no se pueden leer.
- **Discord** (`discord.ts`): quita la mención del rol ("@News Feed", "@Schale news"), los enlaces y "A new tweet has been posted!"; salta saludos ("Dear Commander,");
  saca el nombre de frases ("The collab event, X, will be available…"); entiende "11:59 P.M."; descarta los avisos de mantenimiento como eventos.
  Azur Lane (que sigue `#game-news`, tuits reenviados) ya da su primer evento bien: antes salía "@News Feed https://…" y cerraba 5 h antes.
- **Códigos de Game8** (`syncGame8Codes` en `codes.ts`): CZN (`archives/557967`) y Endfield (`archives/571509`), tabla de activos (código en `input.a-clipboard__textInput`).
  Sin fuente de códigos: NIKKE, PGR, AFK Journey, Epic Seven y Arknights (ni wiki ni Game8 ni nikke.gg) → seguir su canal de códigos/anuncios oficial en Discord.
  Umamusume Global aún no tiene códigos públicos (Game8); Limbus y FGO (NA) no tienen sistema de códigos.
- **Arte de FGO** (`fgo.ts`): banners = `static.atlasacademy.io/NA/SummonBanners/img_summon_<imageId>.png` (de `nice_gacha`); eventos = campo `banner` de
  `/nice/NA/event/<id>` (hasta 6 por ciclo, fuente `atlasacademy-event` del proxy, 24 h). Las campañas que citan un evento entre comillas toman su arte.
- **Stella Sora**: su wiki (Miraheze) va muy atrasada (último evento fechado: jun 2026) y su `#game-news` de Discord no ha publicado nada desde el 6 nov:
  sigue sin eventos. Si el canal oficial de anuncios es otro, seguir ese.
- **BrownDust2**: las imágenes de sus avisos son tablas de recompensas (comprobado), no arte; sus eventos se quedan con el fondo del juego.

## Revisión de datos (12 nov 2026, noche)

- **WuWa 3.8 sin eventos**: Kuro tituló las notas "Patch Notes for Version 3.8: …" (sin "Wuthering Waves"), así que `syncKuro` seguía leyendo las de la 3.7,
  ya caducadas. El filtro acepta ahora las dos formas, y la duración "✦Duration✦ Version 3.8 Update - …" (sin dos puntos) también se lee. Vuelven 6 eventos con hora exacta.
- **GFL2, avisos que faltaban**: la lista oficial se pedía con 10 avisos y los ~10 de una versión la llenan; los eventos que salen después (Para Bellum,
  Simulation Exercise, Equipment Analysis) tienen un Id menor y quedaban fuera. Se piden 2 páginas (la API empieza en `page=1`; `page=0` repite la primera).
  Las recompensas que el aviso enumera ("[Collapse Piece ×700]") pasan a la ficha y a las tiradas (Para Bellum: 4,7).
- Los canales de Discord de DNA, GFL2, MHO y BLEACH se siguieron el 12 nov: aún no tienen ningún aviso, así que todavía no aportan nada (se llenarán solos).
- **Stella Sora, web oficial** (`syncStellaSoraNews` en `src/sources/stellasora.ts`; fuente `stellasoraweb` del proxy, 3 s entre peticiones, caché 3 h):
  `stellasora.global/api/resource/news?index=1&size=12&type=` y `/news/detail?id=…` (sin claves ni robots.txt). Las notas de versión traen todos los
  eventos con hora exacta en UTC-7; se leen con `parseNotices` y se limpian cabeceras ("Recruitment Period ✦", "Zone 2 – …", packs de la tienda).
  En la 2.1 pasa de 1 evento a 11 (Cooling Supply Station, Cataclysm Survivor, Urgent Bounty, A Finale Echoing, Call for Best Records…) y los
  reclutamientos de Leafia y del disco. Discord solo reenvía algunos tuits (2 de ~12). Sin imagen por evento (las notas no ilustran cada uno).

## Descripciones resumidas y recompensas (12 nov 2026, noche)

- **Resumen de cada evento** (`src/sources/summary.ts`), al estilo de las fichas de Endfield: una o dos frases de presentación, los requisitos
  (`⟦d.efReq|…⟧`) y hasta dos detalles con viñeta; sin fechas, horas, recompensas (salen aparte), compensaciones, saludos ni notas "※". Sale del
  texto que cada fuente **ya descarga** (sin peticiones nuevas): lector de avisos (`parseNotices`: Discord, Trickcal, MHO, Stella Sora), notas de Kuro
  (WuWa, PGR), avisos de GFL2, Bluepoch (R:1999), nikke.gg, neverness.gg (NTE), BD2, STOVE (CZN, Epic Seven) y la wiki de HoYoverse (`eventPages`
  en `hoyowiki.ts`: `{{Description|…}}` del juego y los subapartados Requirements/Summary de "Event Details"; también para los eventos que ya tenían
  recompensas, en la misma consulta). Las descripciones que ya traían las fuentes se limpian (`shortDescription`: sin HTML ni "As of <fecha> (UTC),").
  Cobertura de eventos vigentes con texto, antes → después: Genshin 3→14/17, HSR 4→9/16, ZZZ 0→10/13, WuWa 0→5, PGR 0→7/7, Stella Sora 0→10/11,
  Trickcal 0→8/8, GFL2 1→10/14, R:1999 0→12/22, NIKKE 0→7/8, CZN 0→6/17, BD2 0→7/9, NTE 0→9/16. Siguen sin texto: los eventos de GameWith (MHO),
  AFK Journey, Honkai 3rd, Arknights, Blue Archive, Infinity Nikki, Limbus, FGO y Azur Lane (sus fuentes no traen el texto del evento).
- La ficha ya no repite "Fechas reales, horas aproximadas" (la etiqueta ≈ Hora aprox. lo dice); la fecha estimada sí se explica.
- **Endfield, recompensas**: el total que anuncia el texto con la cantidad fuera de la plantilla (`[{{Item|Oroberyl|gv=no}}]x1000`) se leía como 0 y
  solo contaba la tabla de tareas (Yuanyuan's Blazing Stoves: 600 en vez de 1000). Ahora, si el texto anuncia más, manda el texto.
- **Unión de fuentes** (`officialFirst`): una lista oficial que solo nombra objetos sin cantidad (avisos de NTE) ya no tapa la de la comunidad si esta trae cifras.

## Búsqueda de fuentes (12 nov 2026, noche): BLEACH, Steam y juegos con huecos

- **Steam (`src/sources/steam.ts`, fuente `steam` del proxy; API pública `ISteamNews/GetNewsForApp`, sin clave)**: solo los anuncios de la página
  del juego (`steam_community_announcements`), leídos con `parseNotices`. Mandan sobre las fuentes de siempre (`officialFirst` en `syncSource`).
  - **DNA**: sus notas de versión dan el periodo de cada evento en "(server time)", que aquí es América (UTC-5; `SERVER_TIME`). De 20 eventos "≈"
    (Game8, solo el día) a 9 con hora exacta; Game8 daba mal los cierres (05:00 en vez de 17:00).
  - **Infinity Nikki**: los eventos y banners de la 2.11, que la wiki aún no tiene (6 → 16 vigentes).
  - Descartados: Epic Seven (repite STOVE, con HTML suelto), Honkai 3rd ("From 12:00, OCT 29 to 12:00, NOV 19": el lector aún no entiende ese
    formato; sería lo siguiente), Limbus, Blue Archive y Uma (sin periodos legibles). BLEACH y MHO no están en Steam.
- **Unión de fuentes**: un rotatorio y un evento solo se unen si el nombre del evento es el del rotatorio o lo contiene ("Stygian Onslaught" ↔
  "Stygian Onslaught: Battle…", sí; "Immersive Theatre" ↔ "Immersive Theatre – Rhythm: Flamewrought", no: el rotatorio desaparecía).
- **AFK Journey**: la wiki da 00:00/23:59 UTC pero cada servidor cambia a su medianoche local: esas fechas salen ahora "≈ Hora aprox.".
- **BLEACH: Soul Resonance**, revisado a fondo; sigue dependiendo de Discord:
  - Web global (playbleachsr.com): su API (`am-web-api` / `eu-web-api.aplus-games.com`) solo tiene el prerregistro (correo, estado); sin noticias.
  - Wiki de wiki.gg (bleachsoulresonance.wiki.gg): abandonada (última edición: ago 2026; la cronología, ene 2026). La de Fandom, también.
  - gacha.gg (/bleach-soul-resonance/banners): robots lo permite y no lo prohíbe, pero solo da días y va con retraso (el 12 nov no tenía el
    banner de Urahara del 4 nov). No se usa.
  - anigacha.com y hideoutgacha.com: tienen los avisos, pero **sus condiciones prohíben el scraping** ("Not use automated scripts, bots, or
    scraping tools… without our express permission"; "Use automated tools to scrape…"). No se usan sin permiso escrito.
  - TapTap: su robots.txt bloquea a los bots de IA. No se usa.
  - **De dónde sacan ellos la información**: de la cuenta oficial de X **@BleachSRgame** (los artículos de hideoutgacha enlazan sus tuits) y del
    Discord oficial; el texto de anigacha es el del aviso oficial ("Event Period: November 4, 2026 (after maintenance) to November 25, 2026,
    03:59:59"), que nuestro lector ya entiende. Es decir, la misma fuente que nuestro canal de Discord `bleach`.
  - **18 nov 2026**: el canal (`1570431869290553477`) ya recibe avisos. El lector no leía el login de aniversario porque reparte inicio y duración en
    dos frases ("Starting November 20th, …" / "This celebration will last for 14 consecutive days"): `joinStartEnd` las une ahora en
    "Starts on …, lasts for N days" (solo si ninguna de las dos líneas trae ya un periodo). Probado con los 15 canales: solo cambia BLEACH.
    Los "STANDARD Pulls" no cuentan como tiradas (son del banner estándar). El adelanto "NEW LIMITED SSR … will be available soon!" no trae fecha: no sale.
  - **Lo que falta (dueño)**: el canal `bleach` sigue el #game-news y el #codes del Discord oficial EU&NA desde el 12 nov. Para tener
    todos los avisos, añadir también al canal un reenvío de los tuits de **@BleachSRgame** (como el "News Feed" que ya tienen Stella Sora y Trickcal).
- **Duplicados por prefijo** (`dedupeEvents` en `syncSource`): el mismo evento con y sin "Limited Event:" / "New Event:" / "Limited Recruitment:"
  (el tuit de Stella Sora lo deja; su web no) se une si coincide el tipo y el periodo (±1 h), con la imagen y la descripción de cualquiera de los dos.

## Próximos gachas (12 nov 2026)

Sección "Próximos gachas" al final de la pestaña **Parches** (`UpcomingGames` en `src/Views.tsx`), pedida por usuarios: juegos aún sin lanzar
o sin lanzar en global, con fecha, región, editor, plataformas, estado y botón de prerregistro/web oficial.

- **Fuente: lista curada a mano en `src/upcoming.ts`** (sin consultas externas: la app no pide nada a nadie para esta sección).
  Cada entrada lleva `date` + `precision` (`day`/`month`/`quarter`/`spring`/`half`/`year`/`tba`), `confirmed` (true solo si lo dice el
  editor), `sources` (enlaces que respaldan la fecha, no se muestran) y `checked` (última revisión). Cuenta atrás solo con día exacto;
  "≈" + "Estimado" cuando la fecha sale de una tienda o calendario. Una entrada desaparece sola 14 días después de su ventana.
- **Imágenes**: icono de la App Store (como el catálogo); si no hay ficha, Steam (LIMIT ZERO BREAKERS), TapTap (Azure Haven) o el
  arte de la nota de prensa oficial (Guardian Maiden, `iconPos` para recortarlo).
- **Webs de calendarios** (usadas solo como pista para buscar, a mano): gacha.gg/upcoming (robots.txt solo cierra `/api/`; sin
  condiciones de uso publicadas), revenue.ennead.cc/upcoming (su API exige token, ver arriba). **anigacha y hideoutgacha prohíben el
  scraping: no se usan.**
- **Se actualiza sola** (`server/upcoming-live.mjs`, desde el 12 nov 2026). Cada 3 h el servidor lee los titulares RSS de **Gematsu**
  (`/feed`, robots.txt con Crawl-delay 10: el proxy espacia sus peticiones 10 s), **GamingonPhone** y **Siliconera** (`/feed/`; Siliconera solo
  cierra el feed a Amazonbot). De los titulares que hablan de anuncio, prerregistro, beta, lanzamiento o fecha saca el nombre del juego (`nameOf`:
  corta en el primer verbo; "Honkai: Nexus Anima" se queda entero) y lo busca en la **API pública de Apple** (`itunes.apple.com/search`, tienda de EE. UU.).
  Solo se añade si hay una ficha de **juego en reserva** (fecha de salida futura), sin precio y de un género típico de gacha (rol, estrategia,
  cartas; o aventura/simulación/acción con una descripción que lo delate). Así el ruido de los titulares se queda fuera y la fecha, el icono y el
  editor salen de la tienda. Cada ciclo revisa las ya guardadas de una vez (`/lookup?id=…`): pone la fecha al día y las quita 14 días después de salir.
  - Se guardan en `.cache/upcoming.json` y se sirven en `GET /data/upcoming.json`. De la noticia solo se guardan el titular y el enlace (se muestra
    "vía Gematsu" con enlace). `scripts/snapshot.mjs` (GitHub Actions, cada 3 h) también publica la lista acumulada en la rama `data`
    (`snapshots/upcoming.json`) y el servidor la une a la suya: un deploy de Botkeep, que borra `.cache/`, no la pierde. Render
    (`COLLECTOR_ENABLED=0`) no consulta nada: solo adopta esa copia. `UPCOMING_ENABLED=0` lo apaga.
  - La app une las dos listas (`upcomingList` en `src/upcoming.ts`): **la curada manda**. Una automática no se muestra si ya está en la curada
    o en el catálogo, y la fecha de la App Store solo sustituye a una curada con día **estimado**. Las automáticas salen como "≈ Estimado".
  - Límites: un juego sin ficha en la App Store de EE. UU. (solo PC/consola, o solo CN/JP/KR) no se descubre solo; para eso sigue la lista
    curada. Los RSS guardan poco (Gematsu ~8 h, GamingonPhone 10 titulares), de ahí el ciclo de 3 h. Como mucho 25 búsquedas nuevas por ciclo.
- Botón **"Próximos gachas (n) ↓"** arriba de Parches (`UpcomingJump`), con los iconos de los más cercanos: baja a la sección, que va al final.

## Copias que no pierden una fuente caída (`carryOver`, 13 nov 2026)

- Caso: la copia de DNA de las 23:41 UTC del 12 nov la publicó **GitHub Actions**, cuya IP bloquea Game8 (como la de Botkeep). Salió solo con
  lo de Steam (16 eventos) y sin los banners Myriad, que solo da Game8; como aún tenía bastantes eventos, la regla "no sustituir una copia
  buena por una peor" (×1,4) la dejó pasar y la web se quedó sin banners de DNA. Lo mismo, en menos, en CZN (Game8) y Stella Sora.
- Ahora (`carryOver` en `src/collector.ts`, usado por `scripts/snapshot.mjs` —tu PC y Actions— y por `server/collector.mjs`): los eventos
  vigentes de la copia anterior que la nueva no tiene, ni con otro nombre (mismo tipo, un nombre contiene al otro, fin a ±2 días), se
  conservan con `seen` = la última vez que una fuente los dio. A las 24 h sin confirmarse se sueltan. Sin fallos, no añade nada.
- Recuerda actualizar el secreto `DISCORD_CHANNELS` de Actions con los 13 canales: si no, cada copia de Actions sale sin esos avisos.
- **Rechazos en Botkeep (13 nov 2026)**: game8.co y webapi.browndust2.com bloquean su IP (ya sabido; las copias llegan desde el PC por la rama
  `data` y `carryOver` evita perderlas). **iopwiki.com** pide `Crawl-delay: 20` y el proxy esperaba 2 s: ahora 20 s (`GAP`). **Siliconera**
  (RSS de próximos gachas): Cloudflare corta las IP de servidores; el servidor ya no lo pide (`notServer`), solo el PC y Actions (`allFeeds`).

## Honkai Impact 3rd y Azur Lane, segunda pasada (14 nov 2026)

Los dos juegos más flojos de la lista. Lo que se encontró y lo que se hizo:

**Honkai Impact 3rd** (`honkai3.ts`, proxy `hoyolab`):
- **Hora mal**: la wiki da la hora del servidor de América. La versión 9.1 empieza "2026-10-22 05:00", que es el `debut_NA` de su página "Version 9.1" y el fin del
  mantenimiento "23:00, OCT 21 – 05:00, OCT 22 (UTC-5, Americas Server)" del aviso oficial. Se leía como UTC+8: todo salía 13 h antes. Ahora `SERVER = -5`, la base
  de servers.ts es `na` y la Memorial Arena (martes 04:00 – lunes 02:00) también va en UTC-5.
- **Banners de trajes** ("… Outfit Supply"): la wiki los tiene como eventos con fecha exacta ("Within 10 … Outfit Supply drops"). Ahora son banners con la valquiria
  (retrato de su página) y el traje. Antes salían como eventos con "Special Outfit Coupon ×100" de recompensa (que es solo la conversión del repetido).
- **Banners de la versión** (Battlesuit, AstralOp y Equipment Supply): la wiki no los registra con fecha (las páginas "Battlesuit Supply"/"Equipment Supply" solo
  explican las reglas) y el aviso de HoYoLAB "Supply Events Preview" es solo imágenes. Salen del aviso oficial "vX.Y … Update Announcement" de HoYoLAB
  (`bbs-api-os.hoyolab.com`, API pública de su web; robots.txt de hoyolab.com solo cierra /genshin): "Welcome to v9.1 … (OCT 22 ~ DEC 24)", "Herrscher of Time
  Battlesuit Supply is available", "Equipment Supply … Drive core Key of Mirroring and Let Time Be Your Name stigma set have increased drop rates". El aviso no da su
  cierre (rotan cada 14 días con reposiciones), así que van `open` (la barra llega al fin de la versión, sin fecha de fin mostrada). 2 consultas por ciclo, caché 6 h.
  El servidor de Discord sigue #glb-current-supplies del Discord oficial: cuando publique, sus anuncios mandan (no ha publicado desde el 6 nov; formato sin probar).
- Battle Pass, Time Capsule y recargas ("Starry Wishes") pasan a campaña menor.
- **Iconos**: la wiki usa "X (Icon).png" (añadido a `withItemIcons`) y para el equipo "X (5) (Icon).png" / "X (T).png" (`ICON_FILES.honkai3`). **Sin icono**: los objetos
  nuevos de la 9.1 (Nostalgic Tides Ticket, Refreshing Sweetheart, Wishing Amid Light Gift Box…) y el equipo destacado (Key of Mirroring, Let Time Be Your Name):
  sus páginas enlazan archivos que la wiki aún no subió (enlaces rotos). Se cubren solos cuando los suba.

**Azur Lane** (`azurlane.ts`):
- **Eventos mal catalogados**: los tuits de cosméticos ("The following new Augment Modules…", "The collab furniture…", "Limited collab gear skins…") entraban como
  eventos con la frase por título. Además Discord mandaba sobre la web y, al emparejar por nombre, "Limited collab gear skins" se tragaba el bloque "New Skins" de la web.
  Ahora **la web manda** (`officialFirst(web, discord)` solo para Azur Lane): cada bloque del aviso trae su tipo y su periodo; Discord añade lo que la web no tiene.
  `azurPolish` pasa los cosméticos de los tuits a campaña menor con el nombre limpio y quita los que la web ya tiene en el mismo periodo.
- **Retratos sin consultar la wiki**: azurlane.koumakan.jp pone Anubis en sus páginas y su robots.txt cierra /w/ (la API). Las imágenes, en cambio, salen sin barrera de
  `azurlane.netojuu.com/images/` (no las cierra su robots.txt) en la ruta fija de MediaWiki: `/images/<md5[0]>/<md5[0..1]>/<archivo>`. `alIcon` (con `md5.ts`) arma
  "<Nombre>Icon.png" sin pedir nada (comprobado con 9 barcos, 9/9). Lo usan los barcos de construcción limitada y los personajes de recompensa de los eventos.
- Hasta 4 avisos por ciclo (antes 3): los eventos de planos duran 4 semanas. "Augment", "rental" y "Black Friday" también son menores.
- **Sin fuente**: códigos (Azur Lane global no los publica con regularidad y PocketGamer no tiene página), rotatorios (Ejercicios, META, Operation Siren: sin calendario
  documentado con fechas) e iconos de los objetos (gemas, cubos, módulos de mejora: su nombre de archivo en la wiki no sigue una regla fija).

**Auditoría del resto** (14 nov 2026, copias locales, solo lo vigente y no menor): los más flojos en recompensas son BD2, Epic Seven, Limbus, Onmyoji (sin fuente),
Stella Sora, Trickcal, WuWa, Uma, FGO, SoC y DNA (0 % de eventos con recompensas); sin imagen en la mayoría, Trickcal (0 %), BD2 (22 %), PtN (33 %) y Stella Sora (36 %);
sin códigos, Arknights, Epic Seven, NIKKE, Limbus, Stella Sora, GFL2 y PGR.


## BD2, Epic Seven, Stella Sora y Trickcal, segunda pasada (14 nov 2026)

**BrownDust2** (`bd2.ts`):
- **Imágenes**: las de cada evento en sus avisos son tablas de recompensas pegadas como "image.png" (sin texto: no se pueden leer ni sirven de portada).
  El arte de verdad está en las "Developer Notes" del mes: cada sección (`<h2>`) con su ilustración de nombre propio ("13.png" = Blood Royale, "24.jpg" =
  Golden Colosseum, "26.png" = Taros Tactical Manual). `withDevNotesArt` lee las del mes y las del anterior (1–2 avisos más por ciclo): "New Season Events" →
  los eventos con el nombre de la temporada (el evento, su pase y su misión de impulso); el resto, a lo que empieza igual. Sin arte en ninguna fuente:
  Toire's Casino Roulette, Complex (Light) Boosting Mission y Tower of Salvation.
- **Retratos**: el arte del traje de los pickups (vertical, cuerpo entero) sirve de retrato; la app lo recorta por arriba. BD2 no tiene wiki ni base de datos de trajes.
- **Rotatorios**: además del Golden Colosseum y la Tower of Salvation, las fases con nombre de las secciones de modos ("Guild Raid · Boss Defense", con "Boss: Morghenia")
  y **Taros Tactical Manual** (temporadas de 4 semanas). El calendario de la actualización anterior puede quedar en la página 2 de la lista: se pide solo si falta.
- **Recompensas**: siguen sin fuente (tablas en imagen).

**Epic Seven** (`epic7.ts`):
- **Recompensas**: las tablas que STOVE aplana una celda por línea ("Check-In Day / Standard Reward / Quantity / 1 / Faint Guiding Stone / 25 …") se leen como tríos
  (`tableRewards`). Los vigentes sin recompensas en el resumen piden el aviso entero (máx. 14 por ciclo, caché 2 h). Los demás avisos las dan en imagen.
- **Códigos**: los cupones oficiales de los resúmenes de STOVE ("Coupon Code: EPICWITHCZN … Redemption Period … Rewards …"), solo vigentes; sin consultas nuevas.
  La lista de PocketGamer **no se usa**: mezcla cupones de un solo uso, de torneos (E7WC) y caducados sin fecha.
- **Iconos**: la wiki (epic-seven.fandom.com) nombra las monedas "X Currency.png" (añadido a `withItemIcons`). **Sin icono ni retrato**: Faint Guiding Stone, Epic Charm/Mana Stone
  Selection Chest, Chronicle Bookmark, los tickets de invocación y los héroes Bunny Girl (ni la wiki ni epic7db.com los tienen aún; se cubren solos cuando los suban).

**Stella Sora** (`stellasora.ts`):
- **Imágenes y recompensas**: cada apartado "■" de los avisos oficiales trae su imagen debajo del periodo y nombra sus premios ("get Compass… redeem Stellanite Dust,
  Cerulean Ticket…"). El lector de avisos los perdía (pasaba el HTML a texto). Ahora `ssSections` los guarda y `ssPolish` (index.ts, tras unir Discord y la wiki) los
  aplica por nombre. "Limited Event Story: X" no se confunde con el evento X. Premios sin cantidad (el aviso no la da).
- **Destacados**: los de la portada de la wiki ponían el nombre del banner como personaje ("Stardust Rising in the Light"). Ahora salen de los avisos de reclutamiento
  (★5 y ★4: "Firefly, Tilia, Ridge"; discos "[Stellar Destination]"). El mismo reclutamiento con dos nombres (tuit "Beneath Billowing Sails" y aviso "Untrodden Lands Seen In
  Dreams") se queda en uno. Hasta 6 avisos por ciclo (antes 4).
- **Retratos e iconos sin consultar la wiki** (su robots.txt cierra /w/): ruta fija de MediaWiki en static.wikitide.net. Trekkers "Leafia.png", discos
  "Disc_icon_<Nombre>.png" (comprobados). Los objetos no siguen una regla ("Item_2.png" = Stellanite Dust), así que van en un mapa comprobado a mano (`SS_ICONS`).
- **Códigos**: lista de activos de PocketGamer (`stella-sora`). El lector de PocketGamer ahora acepta la cabecera en `<h3>` y descarta frases ("There are no expired codes…").

**Trickcal** (`trickcal.ts`):
- **Imágenes**: sus avisos web (Bilibili) no traen ninguna. `tweetImages` (discord.ts) da a un evento la imagen del tuit oficial que lo nombra, y a un banner la del que
  nombra a su Apóstol y habla de reclutamiento. El canal tiene aún pocos tuits (se siguió hace poco): se irá llenando.
- **Recompensas**: sin cifras, las que el aviso nombra entre corchetes ("exchange for [Unflinching Polan Figure]"). Sin icono (no hay fuente de iconos de objetos).

**Azur Lane, Ejercicios**: la wiki blhx.fandom.com ("Exercise") explica los rangos y los Méritos y que las temporadas duran **2 semanas**, pero ni ella ni otra fuente
da una fecha de la que partir para calcular el ciclo. No se añade hasta tener una (la cuenta atrás de la temporada en el juego bastaría).

## Limbus Company y horas reales (14 nov 2026)

**Limbus** (`limbus.ts`), el juego más flojo de la lista (3 elementos, todo "≈", sin retratos):
- **Hora real**: sus avisos oficiales son imágenes (Steam, y el canal de Discord solo tiene el mensaje de seguimiento), pero la wiki cita siempre la misma regla:
  "from April 20, 12:00 to May 4, 09:59 (KST)" (Hell's Chicken, Line 1, The Magic Hell Bus). Las fechas de Eldritch Tools se leen así: inicio 12:00 KST (03:00 UTC),
  fin 09:59 KST (00:59 UTC). Antes, todo a las 10:00 KST y "≈".
- **Retratos**: `identities/<id>_normal_profile.webp` y `egos/<id>_awaken_profile.webp` de Eldritch Tools (~20 KB). El id lleva el pecador (1|03|16 = identidad de
  Don Quixote), así que el destacado se llama "Wedge Office Fixer Don Quixote" y no "Wedge Office Fixer" dos veces. Nombres de E.G.O: `egos_mini.json` (añadido al proxy).
  Hasta 6 destacados por banner (antes 3).
- **Temporada y Mirror Dungeon** (de la wiki): en el servidor no salían nunca. linkedom deja `body` vacío al leer un fragmento HTML suelto: se envuelve en un documento
  completo (como bd2.ts y kuro.ts) y se separan las etiquetas. Ahora salen "Season 8: Punctum" y "Mirror Dungeon: Mirror of Sisyphe" (sin fin anunciado).
- **Sin fuente**: recompensas (en imagen) y códigos (Limbus no los publica).

**Honkai Impact 3rd**: las horas de la wiki son las oficiales del servidor de América; solo lo que empieza a las 05:00 (fin previsto de la actualización) queda "≈".

**Juegos con horas aproximadas y por qué** (lo vigente, 14 nov 2026):
- "Tras el mantenimiento" (el fin real no se publica; el cierre sí es exacto): DNA, Infinity Nikki, Trickcal, Azur Lane, parte de HI3 y Aniimo.
- Solo días: AFK Journey (wiki), Onmyoji (wiki; sin avisos oficiales legibles), NTE (lo que solo trae Game8) y MHO (lo que solo trae GameWith).
- Arknights: lo que aún no ha salido en global sale del calendario de su gamedata (estimado).

## Fuentes que encontró el dueño (14 nov 2026)

- **Azur Lane, códigos**: mobilematters.gg/redeem-codes/azur-lane-code (fuente `mobilematters`; robots.txt solo cierra búsquedas y recursos). Lista "New Codes" sin
  recompensas (hoy AZUR2026); la de caducados no se lee. `syncMobileMattersCodes` en codes.ts.
- **Azur Lane, Ejercicios**: temporadas de 14 días que acaban un lunes a las 00:00 (UTC-7, sin horario de verano), un lunes sí y otro no. Falta saber cuál de los
  dos lunes: ninguna fuente publica una fecha. Con la cuenta atrás del juego (pantalla de Ejercicios) se añade el rotatorio.
- **BrownDust2, retratos**: el visor de Live2D de la comunidad (Jelosus2/BD2-L2D-Viewer, MIT): `src/utils/character_list.ts` (traje, personaje, id) por raw.githubusercontent
  (fuente `bd2-l2d`, 24 h) y el icono `src/assets/char_icons/icon_char<id>.png`. El pickup "<traje> <personaje>" toma ese icono; el arte vertical del aviso queda como
  imagen del banner. dotgg.gg/brown-dust-2 también tiene retratos, pero su robots.txt cierra el paso a los rastreadores: no se usa.
- **AFK Journey, web oficial** (afkjourney.farlightgames.com/news/): descartada. La página mete todas las noticias en un JSON de 18 MB; son notas de parche (la última en
  inglés, 1.7.1 de mayo; las siguientes solo en chino y coreano) sin periodos de eventos.
- **Onmyoji**: sin canal oficial vivo en inglés (web parada en 2020, Discord abandonado, Steam desde 2022; no aparece cuenta oficial activa en X ni Facebook). La wiki de
  Fandom ("Events/Global") sigue siendo la única fuente con fechas.
- **Trickcal**: sin wiki ni guía con imágenes de eventos o iconos de objetos (búsqueda del 14 nov 2026). Quedan las imágenes de los tuits oficiales (`tweetImages`).

**NIKKE** (14 nov 2026): nikke.gg publicó dos avisos técnicos ("November 13 Emergency Update Notice", "PC Launcher Security Update") y el lector, que tomaba los dos
posts más nuevos con "update" en el título, dejó fuera las notas de la versión: de 11 elementos a 3. Ahora van primero las "Patch Notes" y se ignoran los avisos de
emergencia, seguridad, lanzador, compensación y los resúmenes de nikke.gg (`nikkegg.ts`).

**Azur Lane, Ejercicios: añadido** (`alExercise` en cycles.ts). Referencia: una captura del juego que encontró el dueño, "Season Time 0d 00:08:31" el lunes 16 dic 2024
a las 03:53 (GMT-3) → la temporada acabó a las 07:00 UTC (00:00 UTC-7). Hasta el 16 nov 2026 hay 700 días = 50 temporadas de 14 días, así que el ciclo sigue cuadrando.
Va marcado "≈" porque es un cálculo: si el juego corre el ciclo, se cambia la referencia.

## Uma, FGO, MHO, PtN y códigos (18 nov 2026)

Revisado contra las copias publicadas (rama `data`) y el código actual, no contra notas anteriores de este documento.

- **Umamusume: cartas de apoyo y trajes** (`uma.ts`, `featuredFromIds`). uma.moe trae `pickup_card_ids`, que identifican la carta exacta; antes se usaban sus
  nombres, y fallaba en dos cosas: las cartas de apoyo salían con su título como si fuera una Uma ("Heirs to the Throne", "Progenitors and Guides") y los trajes
  alternativos salían con el retrato del traje básico (Haru Urara con [First Urara ♪ Saku Sakura] = id `105202`). Ahora:
  - Personaje: id de 6 cifras = personaje (4) + traje (2). Nombre del personaje, el traje como etiqueta (`tag`) y la imagen de ESE traje
    (GameTora, `/images/umamusume/characters/thumb/chara_stand_<personaje>_<traje>.png`; su robots.txt permite `/images`). El básico (…01) usa la ficha oficial.
  - Carta de apoyo: id de 5 cifras, la primera es la rareza (3 SSR, 2 SR, 1 R). Nombre del personaje, "SSR · <título>" de etiqueta e imagen de la carta de
    uma.moe (`assets/images/support_card/half/support_card_s_<id>.png`). Una misma carta en dos rarezas sale una vez (la de más rareza).
  - Datos: umapyoi.net `/api/v1/character/list`, `/api/v1/outfit` y `/api/v1/support` (3 consultas, caché de un día; añadidas al proxy). Si umapyoi
    falla, se vuelve a los nombres de uma.moe. GameTora no se consulta (solo sus imágenes, que carga el navegador).
- **FGO: retratos de los banners futuros de GamePress** (`servantByGpName`). GamePress usa nombres sin spoiler o distintos de Atlas: alias fijos en `GP_ALIAS`
  ("Assassin/Caster of the Nightless City" = Wu Zetian / Scheherazade, "Archer/Avenger of Shinjuku" = Moriarty / Hessian Lobo, "Demon King Nobunaga" = la Avenger);
  variantes de clase ("Medusa (Saber)") por nombre + clase; sin tildes ni guiones ("Edmond Dantès", "Ono-no-Komachi"); y los Servants que aún no están en NA,
  desde `export/JP/basic_servant_lang_en.json` (añadido al proxy, 12 h). Probado: 0 destacados sin retrato (antes 18 en la fuente; el recolector tapaba casi todos con la wiki).
- **MHO**: GameWith renombró la sección de eventos ("Ongoing Events" → "Current MHO Events and End Dates") y el lector dejó de encontrarla; se aceptan las dos.
  Retratos de los banners (Midori, Rhodes): el icono de 100×100 que la propia página pone en el enlace a cada aventurero.
- **Recompensas con guion** (`pullsIn`, todos los juegos): "S-Class Soul Mark x10" se leía "Class Soul Mark". Ahora se admite el guion pegado entre letras
  ("S-Class", "High-Level", "Dual-Track"); uno con espacios ("Event - Reward x5") sigue partiendo el nombre. Probado con los 15 canales de Discord (sin cambios) y
  los avisos de PtN (solo cambian esos nombres). Con el nombre completo, la wiki de PtN ya da icono a S-Class Soul Mark, S-Class Cognitive Essence y Super-Level Material Supply Chest.
- **Sin icono (sin fuente)**: PtN Dual-Track Warrant, Memento Film, S-Class Transcendent Beacon y Resonant Shard (la wiki no tiene los archivos). Infinity Nikki:
  trajes Snowbloom Wishsong y Cheese and Sword, y Cherished Rose, Wishful Bird y Love's Answer (la wiki aún no tiene sus páginas; el recolector los pondrá cuando las suba).
- **Códigos de PocketGamer descartados para PGR, AFK Journey y Epic Seven**: sus listas "activas" mezclan códigos caducados (AFK: PUMPKIN2025, SANTAJOURNEY…;
  Epic Seven: más de 30, casi todos de 6 letras de las partidas del E7WC; PGR: 4 dudosos, uno en minúsculas). Mejor ninguno que códigos que no funcionan.
- **Copias de `npm run snapshot` con datos viejos (arreglado)**: el proxy sirve lo caducado (hasta 7 días) y lo renueva en segundo plano, pero el script dura un par
  de minutos, no llegaba a usar lo renovado y además no guardaba la caché (solo se guardaba cada 5 min): la de disco seguía siendo del 14–15 nov. Las copias
  publicadas llevaban avisos de Discord de esos días. Ahora el script pone `PROXY_NO_STALE=1` (lo caducado se pide de nuevo; mismas peticiones, solo que
  esperando) y llama a `flushCache()` al terminar. Efecto medido el 18 nov: BD2 12 → 25 vigentes, Arknights 7 → 11, NIKKE 12 → 16, AFK 8 → 11, Azur Lane 9 → 13,
  MONGIL 8 → 11, BLEACH 0 → 1; Trickcal 4 → 1 códigos (los otros tres ya habían caducado en su fuente). El servidor no cambia.
- **BLEACH sin copia nueva**: el script descartaba como "sin datos" una copia sin eventos aunque tuviera códigos; ahora vale si tiene códigos.
- **BD2**: "[LIMITED]Bittersweet Bunny Darian" → se quitan las etiquetas entre corchetes delante del nombre (ya tiene retrato). **MONGIL**: la despedida
  "Thank you." del aviso salía como recompensa. **Sin icono**: MHO Scale Pigment (no está en la lista de objetos de GameWith); MONGIL Greater Growth Chow,
  Catnip Spray y los Puree (el aviso no les pone imagen y la wiki no los tiene).

## Consola, PocketGamer y revisión de calidad (18 nov 2026, segunda parte)

- **Consola del servidor** (`server/collector.mjs`): los avisos de las fuentes se repetían en cada ciclo y tapaban las visitas. Ahora los de cada juego salen la
  primera vez y cuando cambian (las cifras no cuentan como cambio); si se repiten, se callan y salen una vez al día en "se repite desde hace N h". "<juego>: N
  elementos" solo si cambia la cifra, y las copias adoptadas de GitHub en una sola línea. El aviso de `carryOver` dice ahora "una fuente no respondió; se mantienen
  N elementos vigentes de la copia anterior", sin la lista de nombres. Las visitas no cambian.
  - Aniimo en Botkeep: `game8 … HTTP 502` es el bloqueo de Game8 a la IP del servidor (ver 13 nov); seguirá saliendo una vez y luego en el resumen diario.
- **PocketGamer** (`pocketGamerCodes`): Aniimo pone "Active" / "Expired" en negrita bajo un h2 "Aniimo codes", sin cabecera propia; se acepta ese formato.
  Probado con los otros 6 juegos que lo usan: mismos códigos.
- **Discord, Components V2**: Infinity Nikki publica sus avisos de versión con el texto en `components` (flags 32768) y `content`/`embeds` vacíos; el lector los
  veía vacíos. `componentsOf` saca su texto e imágenes. Con eso entran los 4 banners de la 2.11 parte 2. Solo ese canal usa el formato hoy.
- **Discord, tuits**: el título del embed "**@SwordofConva**" (la cuenta, en negrita) se tomaba como cabecera; SoC sacaba el banner de Arman como evento
  "@SwordofConva". Se quita la cuenta sola en negrita.
- **Paquetes de pago** ("… Bundle", "… Packs") del lector de Discord: menores (ocultos por defecto), como las tiendas de aspectos.
- **Banner estimado ya anunciado** (`dropAnnounced` en index.ts, solo SoC y MONGIL): se quita el estimado ("Arman") si hay uno con fecha del mismo personaje
  a menos de 3 semanas; el otro hereda su retrato. No en FGO ni Uma (sus estimados son banners futuros de JP o predicciones).
- **Revisado y correcto** (parecían fallos): los "duplicados" de BD2 (evento, misión y pase de temporada), Trickcal (evento e historia, con otro fin),
  R:1999 (evento y sus partes I/II) y MONGIL; los nombres de E.G.O de Limbus con "::" (así los escribe el juego); los títulos en japonés de FGO (pedidos el 12 nov).

## Lector de avisos de Discord: revisión con los canales reales (18 nov 2026)

Comprobado en producción (040a481): los 15 canales responden y aportan eventos donde se espera. Ajustes en `discord.ts`, probados con los mensajes
reales de los 15 canales y con `collect()` de esos juegos antes y después (solo cambia lo de esta lista; Trickcal, que pasa sus avisos web por el
mismo lector, sale igual):
- **Arknights**: "… rated up in the Headhunting: Hunters of the Umbral Wilds between …" da el banner con ese nombre (`BANNER_IN`); antes salía un
  evento "New Operators" (la cabecera 【】 del tuit) que repetía el banner.
- **Fechas con el día delante** ("19 Nov, 04:59", "5 Nov, 05:00 – 26 Nov, 04:59", tuits de NIKKE) y **solo el fin** ("Until 19 Nov, 04:59 (UTC+9)",
  "Event ends 18 Nov"): empieza a la hora del mensaje, "≈". NIKKE pasa de 0 a 3 elementos de Discord (Solo Raid, evento especial, gacha de trajes).
- **Trajes** ("Limited Costume Introduction … new limited costume [X]", NIKKE): el nombre es el del traje y va como menor.
- **PtN**: título con el "[" perdido ("Warmth Lingers] …") → se recupera del texto ("[As Warmth Lingers] Companion Journey Event"; `closeBracket`).
- **Blue Archive**: "Did someone say 200 FREE RECRUITMENTS ⁉️" → "200 Free Recruitments".
- **Azur Lane**: los tuits de vídeo ("… Sale 2026 PV★", trailer, teaser, MV) ya no son eventos.
- **BLEACH**: 'NEW LIMITED SSR "X" … will be available soon' → banner estimado (`announcedBanners`: próximo miércoles 11:00 UTC, 14 días) con la imagen
  del aviso, hasta que un banner con fecha lo nombre. **Sin retrato**: BLEACH no tiene fuente de retratos de personajes.
- **Limbus**: su canal solo tiene el mensaje de "seguir" del 6 nov; el seguimiento del canal oficial no llega (lo revisa el dueño en Discord).

## Revisión de fuentes con lo publicado (18 nov 2026, noche)

Medido en `/data/*.json` de producción (lo vigente y no menor de los 35 juegos). Arreglos:
- **Reverse: 1999** (regresión): desde la 3.9 (aviso del 23 oct 2026) Bluepoch escribe "[Main Rewards]: Clear Drops, [Confetti Strip], …" sin cantidades y
  `pullsIn` no leía nada (2 de 19 eventos con recompensas). `mainRewards` (bluepoch.ts) las toma como objetos sin cifra (amount 0), sin los genéricos
  ("Growth Materials", "… Materials", "and more"): 16 de 19.
- **WuWa**: las notas de parche no traen recompensas desde la 3.8 y la wiki de Fandom no tiene páginas de los eventos nuevos (5 de 6 no existen). El
  "Event Preview | [Nombre] … Coming Soon!" de Kuro sí ("✦Rewards✦ Astrite x1200, …"): `syncKuro` lo lee para los eventos sin recompensas (una consulta por
  evento con adelanto, cacheada). **Sin fuente**: los eventos sin adelanto (inicio de sesión, combate, Lollo) no publican sus recompensas en ningún sitio.
- **DNA**: `steamText` borraba los nombres entre corchetes escapados ("\[Prismatic Hourglass] ×10") como si fueran etiquetas BBCode, y `pullsIn` no
  leía "[X] ×10". Arreglados los dos. **Sin fuente**: el resto de eventos de DNA no detalla recompensas (ni Steam ni Game8; la wiki se paró en marzo).
  **Retratos** de los banners Myriad: la imagen del aspecto de la tabla "Rate-Up Character Skins" de Game8 (Will Beneath the Wind no la tiene: sin retrato).
- **De rebote** (el arreglo de `pullsIn` con "[X] ×N"): CZN Nightmare Dream Park pasa de 1 a 8 recompensas ("Abyssal Core [Time-Limited] x15"…).
- **Epic Seven**: retratos de su wiki ("<Nombre> s.png"); los banners de trajes ("Bunny Girl Mafia Yufine") usan el del héroe. Los artefactos ("A Boss's
  Dignity") no tienen archivo.
- **Sin fuente de retratos** (comprobado hoy): MONGIL Rue, Lou y M.A.D (ni wiki.gg ni Prydwen, que solo da el arte del banner) e Infinity Nikki
  (Ballad of Thriving Life, New Wishes Evermore, Snowbloom Wishsong, Cheese and Sword: sin página en su wiki todavía).

## Fuentes nuevas de recompensas y retratos (18 nov 2026, segunda pasada)

Buscado juego por juego lo que seguía sin recompensas o sin retrato. Fuentes nuevas:
- **FGO** (`fgo.ts`, `eventRewards`): Atlas Academy, datos del propio juego. Las recompensas de primera vez de las quests de la guerra del evento
  (`/nice/<NA|JP>/war/<id>`: Saint Quartz, Summon Ticket, frutas de AP, Crystallized Lore, Holy Grail y el servant de regalo) y lo que cuenta de la tienda
  (`/nice/<región>/event/<id>`, con su límite), más el canje "un ★5 a elegir" (el ticket). Los ids de objeto son los mismos en NA y en JP, así que también
  salen en lo que viene de JP. Mystery House Crafters: 20 SQ + 3 tickets = 9,7 tiradas y Van Gogh (Miner). Hasta 6 eventos por ciclo; proxy
  `atlasacademy-event` (ficha y guerra, NA y JP, caché 24 h; la guerra pesa ~500 KB sin comprimir). No incluye los bonus de inicio de sesión ni las
  misiones maestras (Atlas no los da por evento).
- **FGO, retraso JP → NA**: se mide solo con las parejas del último mes. Con las 5 últimas a secas, si GamePress no respondía quedaban campañas de
  julio–septiembre (699 días) y lo que viene de JP salía un mes antes (Pohjola's Christmas Eve el 11 nov en vez del 11 dic; el retraso real es 729).
- **Umamusume** (`uma.ts`, `withStoryRewards`): GameTora (robots.txt sin restricciones aquí). La lista `/umamusume/events/story-events` (nombre de
  Global, también el antiguo que usa uma.moe) y la página de cada evento de historia (`eventRewardsData`, recompensas por puntos con id de objeto).
  Se listan Carats, Scout Tickets, Dream Glimmer, libros de pistas, Alarm Clock y la SSR del evento (iconos de GameTora): 1500 Carats + 4 tickets =
  14 tiradas por evento. 1 lista y hasta 4 páginas por ciclo (proxy `gametora`, 24 h). Campañas, carreras y misiones: sin fuente.
- **CZN** (`prydwen.ts`, `icons: true`): retratos del CDN de Prydwen (`…/images/chaos/characters/<slug>_icon.webp`, el slug del enlace de la tarjeta).
  Solo en CZN: en WuWa la wiki tiene los suyos y algún slug con guiones no tiene icono.
- **StarSavior**: "6. Event" ya no sale como un evento llamado "Event" (el nombre va entrecomillado en su línea); y los personajes de regalo de las notas
  («Earn Savior Gille and Arcana 'Never Ending Dance' through …») van como recompensas.
- **Reverse: 1999**: el retrato de "X" (los nombres de una letra se descartaban en `withFeaturedIcons`; su archivo es "X Icon.png").
- **BLEACH**: los banners anunciados por Discord usan el arte del aviso como retrato (no hay otra fuente) y se corrige la errata "Ichgo" del aviso.

**Sin fuente** (comprobado hoy, no repetir):
- **NIKKE**: la wiki describe las recompensas sin cifras ("Items will be given with every login…"); ni nikke.gg ni otras guías las listan.
- **DNA**: las notas de Steam solo dan el inicio de sesión (ya se lee); GameWith dejó la guía en diciembre de 2025.
- **WuWa**: los eventos sin "Event Preview" de Kuro.
- **StarSavior**: el resto de recompensas va en imágenes.
- **Retratos**: MONGIL M.A.D, Rue y Lou (ni wiki.gg, ni Kaiden.gg, ni GameWith); Infinity Nikki (sus trajes nuevos no están en su wiki y el aviso
  trae una sola imagen para los cuatro); el artefacto de Epic Seven (solo el arte del banner); Suikoden Kasumi y Suigetsu ("Not yet released" en Kaiden).
- **Iconos de objetos de Epic Seven** (Faint Guiding Stone, Hero/Artifact Summon Ticket, cofres): su wiki no tiene esos archivos.

## Tercera pasada de recompensas (18 nov 2026, noche)

- **ZZZ** (`hoyowiki.ts`): muchas páginas no usan `{{Event Rewards}}` sino `{{Card List|Polychrome*40; …}}` tras "Total Rewards" o bajo "==Reward Preview==",
  o fichas sueltas `{{Card|Boopon|10}}` en "===Total Rewards===" (`cardListTotal`). Los eventos que se repiten (inicios de sesión, pruebas de agentes)
  tienen una página por edición con su fecha de inicio en hora del servidor ('"En-Nah" Into Your Lap/2026-11-11'): se pide si la general no trae nada.
  Ganan The Final Callback, Angels Support Operation y "En-Nah" Into Your Lap.
- **Arknights** (`wiki.ts`, `akPageRewards`): página del evento en arknights.wiki.gg: su inicio de sesión (`{{Login reward cell|…|item1=Orundum,200}}`)
  y el Originite Prime de sus misiones («All TD operations are worth {{Cur|Originite Prime|31}}»; 1 OP = 180 Orundum para las tiradas). Si el
  inicio de sesión sale como evento aparte ("Hunting Time", del cliente, que solo suma el Orundum), sus recompensas van a ese evento, completas
  (con los 2 permisos especiales: 1 → 3 tiradas), y no se repiten en el principal. Los permisos con nombre ("… Headhunting Permit") cuentan 1.
  Las tiendas de packs (de pago) no cuentan.
- **Blue Archive** (`mediawiki.ts`, `baPageRewards`): el Bucket da `page_name` de cada evento; de su página, los Pyroxene desde "=Stage Info="
  (primera vez, misiones y minijuegos, sin la tienda de canje) y la alumna de regalo (`{{CharacterCard|…}}`, icono de bluearchive.wiki). Set Sail!:
  670 Pyroxene (5,6 tiradas) y Chiaki (Swimsuit). Los raids siguen sin cifras (dependen del rango).
- **Endfield**: "Season of Fervor" es la página "Echoes of War: Season of Fervor"; sus recompensas van al final de cada dificultad
  ("|Oroberyl:100,T-Creds:25000") y ahora se suman (900 Oroberyl).
- **Honkai 3rd**: las páginas sin cifras («Clear the chapter to get {{currency|Dreaming Toward Dawn Gift Box}}, {{currency|Crystals}}… and more»)
  listan esos objetos sin cantidad, como R:1999.
- **Reverse: 1999**: sin "[Main Rewards]", la frase de "[Event Intro]" ("log in for 3 days to claim Collaboration Building [When the World Was Small],
  Delicate Insight Package, and more").
- **CZN**: "Nightmare Carnival: 70 Free Normal Rescues Distribution" → 70 tiradas (del título).
- **Bluepoch** corta la conexión de vez en cuando (`ECONNRESET` → 502 en el proxy, dos veces hoy): el recolector conserva la copia anterior.

**Sin fuente** (comprobado hoy): GFL2 Iliad (la tienda de la página está vacía todavía), PtN (sin páginas de los eventos nuevos), PGR (la página de la
versión describe sin cifras), Aniimo (ni Steam ni Game8 dan las de estos eventos), Infinity Nikki (sin páginas; Alison's Travel Shop es una
tienda), los eventos de aumento de botín (HSR Planar Fissure/Relic Recon/Realm of the Strange, R:1999 Double Echoes): no reparten nada.

## Códigos de CZN, Endfield y DNA en producción (19 nov 2026)

La copia publicada de CZN, Endfield, DNA y MHO salía **sin ningún código**, aunque en local salían bien: Game8 (su WAF) rechaza las IP de Botkeep y de
GitHub Actions, y esos juegos solo los leían de Game8. Arreglos:
- `syncGame8Codes` usa **PocketGamer** de respaldo (`PG_FALLBACK`: chaos-zero-nightmare, arknights-endfield, duet-night-abyss): si Game8 falla o no
  da nada, los de PocketGamer; si responde, se le añaden los que solo tenga PocketGamer. Proxy `pocketgamer`: tres rutas nuevas.
- Fuera los códigos que ya pasaron su "Until November 17" (`notExpired`, un día de margen): Game8 los deja unos días en la tabla de activos.
  PocketGamer no da fechas: con Game8 bloqueado, un código caducado puede seguir saliendo hasta que PocketGamer lo mueva.
- `carryOver` también conserva los **códigos**: si un ciclo no trae ninguno y la copia anterior sí, se mantienen (sin los caducados) hasta 3 días
  desde que una fuente los dio por última vez (`codesSeen`).
- **MHO**: PocketGamer no tiene lista ("does it have them?"); sus códigos siguen dependiendo de GameWith y Game8. Si GameWith también rechaza las IP
  de servidores, solo llegan desde la tarea del PC.
- **Blue Archive** (mismo día): en las ejecuciones de GitHub Actions bluearchive.wiki falla, y con ella el cupón puesto a mano (`BA_CODES`), que solo
  se añadía si la wiki respondía: la copia publicada salía con 0 códigos. Ahora el cupón no depende de la wiki. Los eventos de la wiki (raids, Set
  Sail!…) siguen llegando por la tarea del PC; en Actions los conserva carryOver (24 h desde la última vez que se vieron).
- **AFK Journey**: códigos de PocketGamer (`afk-journey`; su wiki no los lista; antes 0). Revisadas el mismo día y descartadas: Epic Seven (la lista
  de PocketGamer mezcla códigos de E7WC sin fecha ni recompensas, muchos caducados), PGR (casi todos del servidor de Taiwán), y Arknights, NIKKE,
  Limbus, FGO, Onmyoji, Suikoden y Uma (PocketGamer no tiene lista: redirige o 404).

## Fire Emblem Heroes, Resident Evil Survival Unit y Sword Master Story (20 nov 2026)

**Fire Emblem Heroes** (`src/sources/feh.ts`): todo sale de las tablas Cargo de la **Fire Emblem Heroes Wiki** (feheroes.fandom.com, CC BY-SA), en UTC:
banners (`SummoningEvents` + `SummoningEventFocuses` + `Units`, con el retrato «<Unidad> Face FC.webp»), 20 tipos de evento con sus recompensas
(`…Rewards` + icono de `Items`), bonificaciones de inicio de sesión de cada evento (con sus Orbes), Arena y Aether Raids (la temporada de la wiki y la
siguiente calculada), versiones (`VersionUpdates`) y lo que la wiki ya tiene cargado de los días siguientes (lo próximo).
- **Ojo: la API `cargoquery` de esa wiki responde "ratelimited" tras 2–3 consultas seguidas.** Por eso todas las consultas van como
  `{{#cargo_query:…|format=table}}` dentro de UNA petición `action=parse` (en la función de parser el parámetro es `join on`, con espacio),
  otra para las recompensas y una de `imageinfo` para retratos e iconos: 3 peticiones por ciclo, caché de 12 h (fuente `wiki` del proxy) y
  6 s entre peticiones (`GAP`). No partirlo en consultas sueltas.
- Las filas de recompensas no tienen `EndTime` (una por día o por tramo): se piden las de los últimos 45 días y cada una va al evento en cuyo periodo cae.
- Sin códigos de canje (FEH no tiene). Calculadora: 4 Orbes por tirada (20 por sesión de 5), spark a las 40; Arena y Aether Raids como campos propios.

**Resident Evil Survival Unit** y **Sword Master Story** (`src/sources/mobilegames.ts`): investigados a fondo y **sin fuente web con fechas de eventos**:
- RE SU: la web oficial no tiene noticias (manda a Discord, X, Facebook); su centro de ayuda (oqupie) y el de SMS (zendesk) solo tienen FAQ; el Naver
  Lounge de RE SU tiene un único aviso; no hay wiki (Fandom/wiki.gg), ni página en Game8, GameWith, Prydwen, gacha.gg o lootandwaifus; Reddit da 403.
  RE SU no está en Steam. Sword Master Story tiene ficha en Steam (app 4239590, "Coming soon") sin avisos: ya está en `STEAM_APPS` y sus notas
  entrarán solas cuando publique.
- Lo que sí sale: el **parche de la App Store** (versión, fecha y notas oficiales vía la API de Apple) y los **códigos** (RE SU: PocketGamer, con
  códigos con espacios como «HAPPY NEW FEAR 2026»; SMS: ucngame con caducidad y PocketGamer de respaldo, cuya lista "activa" arrastra 100+ códigos viejos).
- Eventos y banners: por Discord si se siguen sus canales de anuncios (discord.gg/resu y discord.gg/4rXZX6VRk6) como "resu" y "swordmaster" en
  `DISCORD_CHANNELS`. Mientras no haya eventos, salen "En construcción" (`wip`).
- Calculadora: RE SU no tiene gacha de pago (héroes por compra directa y expedientes), sin economía. SMS: Rubíes y Ruby Summon Tickets; el precio en
  Rubíes de una tirada no lo publica nadie: 300 es un valor de partida que cada jugador cambia en la ficha.
- **Actualización (20 nov 2026, noche)**: canales `resu` (1573197473164562502, sigue #resu-announcements y #promo-codes de RE SU) y `swordmaster`
  (1573197526595801149, sigue #announcements📢 de SMS) añadidos a `DISCORD_CHANNELS` en `.env.local`; **falta ponerlos en Botkeep** (y en el secret de
  GitHub Actions si se usa). "Follow" solo reenvía avisos nuevos: lo vigente se copió a mano de los anuncios (`RESU_SEEDS` en
  `mobilegames.ts`: aniversario de RE SU desde el 5 nov, World Transfer 29 nov–5 dic UTC; SMS sin eventos a mano: "En construcción" hasta que Discord traiga uno con fecha, por decisión del dueño). Cada semilla
  se apaga sola al pasar su fin (o `maxDays` si el fin está abierto). SMS publica sus horas en UTC+9 (`SERVER_ZONE` de discord.ts).
  RE SU tiene además #game-update (notas de cada versión): conviene seguirlo también. Las notas largas de SMS van en
  swordmaster-cdn.supermembers.net/next/update_note/update_note_<versión>_en.html (sin índice: no sirve como fuente automática).
- **Más eventos y lector de Discord (20 nov 2026, madrugada)**: repasados a mano #resu-announcements (desde el 17 sep), #game-update de RE SU y
  #announcements📢 de SMS (desde el 2 oct; casi todo en imágenes: aspecto gratuito Wedding Dress Haru, Nera de pago y adelanto "Who is next?" de un
  héroe sin nombre). `RESU_SEEDS` lleva ahora las 3 fases del aniversario, los dos eventos de la tienda web (menores), el Vaccine Lab Alliance
  Tournament (23 nov–27 dic) y la World Transfer. Sus banners no tienen fecha: ninguno se lista. El lector (`parseNotices`) se probó con esos avisos
  reales y se corrigió: fases de un mismo aviso ("Phase 2 Event Period" → "1st Anniversary – Phase 2", buscando el título en el trozo anterior si el
  aviso llega partido), "… Event Preview" fuera del título, los "error code …" no son códigos de canje, los avisos de "Old Coupons Expire" no dan
  códigos y no se ofrecen códigos cuyo "Until" ya pasó. Comparado con el lector anterior en los 15 canales que ya funcionaban.

## Auditoría manual contra fuentes externas (21 nov 2026)

Comparado lo publicado (rama `data`) con las wikis, Game8, PocketGamer y BannerHistory abiertos en un navegador (el lector web automático recibe
402 de Fandom y Game8). Arreglos:
- **ZZZ** (`ennead.ts`): los W-Engines aún sin nombre llegaban con `name: ""` y el banner salía " / ": ahora "TBD" (sin buscar retrato; `check-icons` lo ignora).
- **Genshin / ZZZ** (`hoyowiki.ts`): la Event List daba por indefinido lo que tiene fin "TBA" (`2050-01-01` o `unknown`) y no lo listaba. Ahora, si
  empezó hace menos de 30 días o está por empezar, sale con barra abierta (`open`): "Across the Frozen Wilds, Honing One's Edge" (selección del 5★ de
  aniversario) y "Zenless Zone Zero x Honkai: Star Rail" (2 dic). Lo antiguo con fin abierto ("Battle Trial", "The Hunt Begins!") sigue fuera.
- **Genshin** (`syncWishList`): la fase 2 de la 7.2 (24 nov) faltaba porque ennead aún no la tenía; la wiki sí (`{{Wish List|no_past=1|no_current=1}}`
  + `{{Wish}}` de cada página: horas UTC+8 y el primer `{{Wish Item}}`). Se añade solo lo que ennead no trae (`unseenBanners`). 3 consultas.
- **NTE** (`game8.ts`): la columna "Rewards" de la lista de Game8 ("・Annulith ・Fons…") se lee como recompensas sin cifra (7 eventos estaban vacíos).
- **WuWa** (`withGame8Extras`): las guías de Game8 de cada evento sí nombran sus recompensas (Lahai-Roi Blocks: Astrite ×400; Whither the Wind:
  Astrite ×300…), contra lo que decía la nota del 18 nov. Hasta 8 guías por ciclo (fuente `game8-guide` del proxy, 24 h); los de aumento de botín no se
  piden. Añade lo que solo está en Game8 (Ascendant Aces). Pioneer Podcast se lista aunque aún no haya "Version Preview" de la siguiente (fin ≈ el
  del último evento de la versión). Sin tabla de recompensas en Game8: Lollo Campaign y Gifts of Starpath.
- **Endfield** (`wiki.ts`): los banners de arma están en otra tabla Cargo, `Issues` (RateUpWeapon; los permanentes fuera): Lunar Calling, Jade
  Vessel, Umbra of Frigid Eventide. Las horas de fin de los eventos ya eran correctas (la wiki las escribe en hora local de cada servidor).
- **Limbus** (`withAnnounced`): un banner anunciado que Eldritch Tools lista sin identidades se completa con "==Upcoming Banners==" de
  Extraction/Banner_History (26 nov: Haute Couture Gregor y Yi Sang). Sin retrato hasta que Eldritch Tools publique sus ids.
- **Arknights** (`akPageRewards`): los hitos de los modos limitados (`{{Milestone cell|item = LMD, 10000}}`, Positional Football Championship) y su traje.
- **BLEACH**: códigos de game.guide menos los que PocketGamer da por caducados (`pocketGamerExpired`; quitaba THEEND, THEEND2, TEKKENTACHIKAZE…).
  Ichigo (Full Hollowfication) del 25 nov y la repesca de SSR limitados del 20 nov como semillas con fecha (`SEEDS` en bleach.ts, se apagan solas);
  `bleach` entra en `ANNOUNCED_GUESS` para que el estimado de Discord (sin fecha, desde el 18) se descarte y les pase su retrato.

Revisado y **correcto** (no tocar): Blue Archive (el Escort Exercise acaba el 30 nov 18:59 UTC = 1 dic 03:59 JST; los "que faltaban" son
permanentes, excluidos a propósito), CZN (eventos y 3 códigos activos), DNA (11 eventos), Epic Seven (BannerHistory solo tiene un banner vigente),
Uma ("Valentine's Day Campaign" en noviembre es la proyección estimada desde JP).
**Sin verificar** (fuente bloqueada o abandonada): la wiki de Azur Lane pide verificación antirrobots; las de HSR, NIKKE y FGO en Fandom tienen la
portada vacía o vieja; BannerHistory registra NIKKE solo hasta septiembre. Pendiente de repasar: HI3, PGR, R:1999, AFK, Onmyoji, Trickcal, MHO, GFL2,
BD2, Daphne, Aniimo, StarSavior, Suikoden, MONGIL, SoC, PtN, Horizon Walker y MAD.
**Producción**: Game8 da 502 al servidor (sabido) y `mad.altterisk.cc` (MAD Viewer) responde 403 al UA del servidor (bloqueo de 24 h del proxy); GFL2
lleva ciclos sin una de sus fuentes. Las copias de la tarea del PC (rama `data`) sí los traen y el servidor las adopta.

### Segunda parte de la auditoría (21 nov 2026)

Pasado el recolector por los 19 juegos restantes desde este PC: todas sus fuentes responden. Contrastado a mano:
- **Coinciden**: Azur Lane (portada de su wiki: Black Friday, It's Showtime! y Bayard; sin construcción limitada, los barcos del evento son
  recompensas), MONGIL (foro oficial de Netmarble, avisos en inglés del 10 y 18 nov: los mismos eventos; Game8 de MONGIL está parado en junio, no
  sirve), Onmyoji (15 eventos del 11 nov en su wiki; solo carteles, sin páginas con detalles: sigue sin fuente de descripciones y recompensas),
  R:1999 (eventos de la 3.9 en su wiki).
- **Sin contraste posible**: HI3, PGR y AFK (sus portadas de Fandom están vacías o sin calendario); PtN, Daphne, BD2, StarSavior, Horizon Walker y
  MAD se leen ya de su fuente oficial o de la misma wiki que habría que usar para comparar.
- **Códigos viejos de PocketGamer** (`staleCode` en codes.ts): sus listas "activas" no tienen fechas y arrastran códigos caducados. Ahora se quitan
  los que lo delatan: un año pasado en el código (LDPlayer2022, PEACE2025EN) o una campaña de temporada fuera de su época (HappyAprilFools, Mooncake,
  Santa, Pumpkin). AFK Journey, cuya lista va de nueva a vieja, se corta en el primero viejo (`cut`): 84 → 9 códigos.
- **Comentarios desfasados**: los de `index.ts` que decían "solo por Discord" para MONGIL (lee el foro oficial de Netmarble), Trickcal (lee los avisos
  de su web) y BLEACH (semillas y códigos) estaban viejos; corregidos. No fiarse de esos comentarios: mirar el `sync*` de cada juego.

### Pendientes de la auditoría resueltos (21 nov 2026, noche)

- **Banners de arma con destacado** (`prydwen.ts`): el arma (o la arcana de StarSavior) es el destacado, con la imagen de la tarjeta si la trae
  (reediciones) o la de la wiki ("Weapon <nombre>.png" en WuWa, `ICON_FILES`). StarSavior distingue Savior/Arcana por la etiqueta del banner y
  MONGIL elige el banner "actual" solo entre los de personaje (antes los dos miraban si había destacados). **Sin retrato**: los de CZN (Sig, Vivian,
  Tiana, Edelyn: compañeros sin icono en Prydwen) y dos armas de NTE. Los "Event Banner" de R:1999 (Ripples/Boon of the Water) son de elección
  ("Select 1 of the 6 characters"): sin destacado a propósito.
- **Lector de Discord** (`bracketRewards`): "[Collapse Pieces100]" → Collapse Piece ×100. "FREE recruitments" de Blue Archive no era un error (cuenta 200
  tiradas) ni "Dia" de BD2 (su moneda; **sin fuente de icono**). **Iconos de R:1999 y HI3**: nombres genéricos ("Polarization", "5-Star Psychube") o
  edificios y cajas del evento que la wiki no tiene: sin fuente.
- **Descripción de los rotatorios fijos** (`modeDescriptions` en index.ts, claves `d.mode*`): Abismo y Teatro (Genshin), Memoria del Caos, Ficción
  Pura y Sombra Apocalíptica (HSR, por el id de ennead: 1xxx/2xxx/3xxx; los de id < 1000, como "Hidden Stage", sin describir), Asalto Mortal (ZZZ),
  Torre, Páramos y Matriz (WuWa).
- **Limbus, lo anunciado sin fecha** (`withAnnounced`): los "Unknown date - …" de "==Upcoming Banners==" salen como banners estimados de 2 semanas
  tras el último con fecha (Spring Cultivation BokGak, Navidad, capítulo 10.5-1, Walpurgis de Lobotomy Corporation). Como mucho 4.
- **Topes "(hasta X por ciclo)"** (clave `d.upTo`), solo con cifra de la wiki: HI3 Memorial Arena hasta 140 Crystals (Exalted: 100 por puntuación +
  20 por cada jefe SSS) y FEH Arena hasta 5 Orbes y 3.500 Hero Feathers (nivel 21). **Sin tope publicado** (no se inventa): Aether Raids, raids de
  Blue Archive, Limbo de R:1999, Exercise de Azur Lane y el resto. PGR Phantom Pain Cage: hasta 450 Black Cards, 72 Phantom Pain Scar y 104.000 Cogs por semana (zona Ultimate, base ×1; Gray Ravens wiki, la que indicó el dueño: la de Fandom está desfasada y no tiene las misiones semanales con Black Cards).

### PGR con la wiki de Gray Ravens (21 nov 2026, noche)

El dueño indicó grayravens.com (Miraheze, apoyada por Kuro) como fuente de PGR; la de Fandom está desfasada. Lo que aporta:
- **Phantom Pain Cage**: hasta 450 Black Cards (400 de las 8 misiones semanales + 50 de la puntuación), 72 Phantom Pain Scar y 104.000 Cogs.
- **War Zone** (`pgrWarZone`, nuevo rotatorio): lunes a domingo, 07:00–20:00 UTC; hasta 600 Black Cards y 40.000 Cogs de sus misiones semanales.
  Cifras base ×1: mientras el Global se sincroniza con CN las da dobles o triples. Iconos de static.wikitide.net.
- **Recompensas sin cifra** de la nota de versión (`namedRewards` en kuro.ts): "including …" / "to obtain …" (7-Day Sign-In: Basic Construct R&D
  Ticket; Tactical Assessment Manual: Trade Voucher, CUB R&D Ticket…). Endeavorer's Charm solo nombra genéricos ("Collectibles and character
  training materials"): sin recompensas.
- **Sin fuente**: códigos (Gray Ravens no tiene página; su buscador pide verificación antirrobots) y el destacado de "Expedition Supply" (es un
  pozo de suministro con un selector de Omniframe S, no un banner de personaje).

### Juegos con pocos eventos: NIKKE, Trickcal y AFK Journey (24 nov 2026)

Revisado con las copias publicadas (whengacha.site, `/data/<juego>.json`), no con las locales, que tenían días. Los más flojos eran Sword Master (0),
BLEACH (3), Trickcal (4), Horizon Walker (6), AFK Journey (7) y NIKKE (9, sin nada futuro). Endfield estaba bien (15 futuros).
- **NIKKE** 9 → 13, 4 futuros.
  - **Orden de las fuentes**: las notas de parche (nikke.gg) mandan sobre Discord, como en Azur Lane (`webFirst` en `syncSource`). Los tuits daban
    "Pick Up Recruitment" y "[Sky] Pick Up recruitment begins simultaneously!" con hora "≈" y tapaban el "Sky" exacto de las notas. Discord sigue
    aportando lo de entre parches (raids del mes, trajes, avisos previos).
  - **Lector de Discord** (vale para todos los juegos): "SSR Nikke [X]" es destacado (`featuredIn`); un banner con título genérico ("Pick Up
    Recruitment") o con el nombre entre corchetes toma el nombre del destacado (`bannerTitle`); dos avisos del mismo banner (mismo título y fin) se
    quedan en uno. Pasados los 17 canales antes y después: solo cambia NIKKE.
  - **Unión de fuentes** (`officialFirst`, todos los juegos): si la principal da hora "≈" y la otra exacta, ya emparejadas, gana la exacta.
  - **Co-Op Battle** (tuit, evento) = **Coordinated Operation** (notas, desafío): se queda el desafío (`dropNikkeCoop`).
  - **Notas** (`nikkegg.ts`): se leen el gacha de trajes ("Limited Costume Rerun: X", menor) y el **Mission Pass** del mes ("Sale duration",
    menor; suele ser lo único fechado del mes siguiente). "New Story Event: X" → "X".
  - **Developer's Note** mensual (1 post más por ciclo, caché 3 h): los apartados con periodo ("Raid Rush … from December 31, 2026, to January 27,
    2027 (UTC+9)" → desafío "≈") y los títulos en negrita de "Upcoming Event News" ("A.C.P.U. HO HO HOLD IT!") como evento estimado de 14 días
    desde la siguiente actualización (fin del Special Recruit vigente, 15:00 UTC+9). Clave `d.nkTeased`. Solo la parte oficial (desde "Hello, Commanders").
  - Sigue **sin códigos** (ninguna fuente los lista).
- **Trickcal** 4 → 15, 4 futuros. El 17 nov la web de Bilibili volvió a publicar los cinco últimos "Event Notice" de golpe y en orden inverso, y el
  lector cogía los tres primeros (septiembre y octubre). Ahora ordena por la fecha del título ("2026/11/19 Event Notice"). **Sin icono**:
  "Vacuuming Phantom Figure" y "Petite Maid Speaki" (cosméticos de la tienda del evento; ni lootandwaifus ni la web los ilustran).
- **AFK Journey** 7 → 11 (2 consultas más a su wiki por ciclo):
  - **Modos con subpágina fechada** que no están en "Category:Events" ("Heroic Gauntlet/2026-11-23": `{{Battle Mode Infobox |title = Block
    |time_start |time_end}}` → desafío "Heroic Gauntlet: Block"). Salen de los cambios recientes de la wiki (`datedModes`).
  - **Héroes anunciados**: la ficha nueva lleva `|type = Upcoming |release_date = …` (Sherlock Holmes y Aneva el 26 nov, Tephesia el 10 dic) →
    banner estimado de 3 semanas desde ese día con el retrato de la ficha, hasta que exista su "Rate Up Recruitment/<fecha>" (`upcomingHeroes`, `d.afkTeased`).
- **Sin cambios, y por qué**: Horizon Walker ya lee todo lo que traen sus notas de Steam (la del 19 nov tiene esos 6 elementos). Sword Master: el
  canal `swordmaster` no ha recibido ningún aviso desde que se siguió (20 nov) y no hay web con fechas. BLEACH: falta reenviar al canal `bleach` los
  tuits de @BleachSRgame (tarea del dueño, ver arriba).

### Infinity Nikki: banners por Resonance y eventos de la lista de cierre (25 nov 2026)

- **Banners duplicados**: las notas de Steam nombran cada banner por su Resonance ("Rerun Resonance: Eclipsing Prayers … obtain the 5-star outfit
  "Behind Prayers" and the 4-star outfit "Silent Ode."") y el resumen de versión de Discord, por traje ("5-star [Behind Prayers]"), uno por banner:
  salían 9 donde había 5. Ahora el lector toma "N-star outfit "X"" como destacado (`featuredIn`), Infinity Nikki pasa a `webFirst` (Steam y la wiki
  mandan, Discord completa) y `mergeOutfitBanners` une los de traje con su Resonance (retrato y hora exacta). Resultado: "Eclipsing Prayers" (Behind
  Prayers, Silent Ode), "To the Timeworn Land" y "For the First Snow" a las 03:00 UTC del 13 nov (fin del mantenimiento), no "≈ 07:00 del 12".
  Los de la 1.ª fase (Snowbloom Wishsong, Cheese and Sword) solo llegan por traje: se quedan con ese nombre.
- **"Game Events Ending"** de Discord (`endingEvents`): "EVENTS ENDING: <t:…>" con la lista "Limited Time Events"; se añaden los que no tenga
  ninguna otra fuente (9 en la 2.11: The Snow Remembers, Snowborne Sprigs, Touring Sleigh, Mira Building Open Day…), con el fin exacto y el inicio
  de la temporada en curso ("≈"). Sin otra petición: los mensajes ya están en la caché del proxy.
- Pasados los 17 canales antes y después: solo cambia Infinity Nikki.
- **Onmyoji** revisado de nuevo: sigue sin fuente de recompensas (ver su apartado).

## Persona 5: The Phantom X (añadido el 25 nov 2026)

`src/sources/persona5x.ts`. Un solo servidor global (horas en UTC); actualización cada dos semanas (miércoles).
- **Web oficial (persona5x.com): SÍ, desde el PC** (25 nov 2026, decisión del dueño; ver "Webs oficiales con cláusula contra robots"). Sus Términos
  (SEGA) prohíben los robots; el dueño lo asume: consulta pequeña. Lista `/news/data/news2026.txt` (casi JSON: comas finales, se lee objeto a objeto,
  caché 6 h) y los avisos de las últimas 5 semanas de las categorías "events" y "update" (como mucho 18, caché 24 h: solo se piden los nuevos; cola de 5 s).
  - **Mantenimiento**: "Implementation period: From Nov 26, 2026 2:00 AM until 11:00 AM (UTC)" y sus actualizaciones ("service resumed at 10:00 AM",
    "ended as of 3:15 PM"): el fin real. Todo lo que empieza "tras el mantenimiento" (en la web o en Steam) toma esa hora, exacta. La versión que
    trae ("・Ver. 4.14 update") sale como versión con fecha real (antes, estimada cada 14 días).
  - **Avisos de eventos**: "Duration: From 2:30 AM on Nov 19, 2026 until 1:59 AM on Dec 3, 2026 (UTC)", "From the end of maintenance on Nov 12…",
    "After the Oct 29, 2026 maintenance ends until…", "Until …" (con el mantenimiento del día del aviso). Aportan lo que Steam no publica: las
    **reposiciones** de mitad de versión y los **contratos de arma** ("5★ Weapon: Mermaid Dreamer (Wavecatcher Miyu-exclusive)"; sin icono de armas
    en ninguna fuente, llevan el arte del contrato). Recompensas "Stardust Gem (x70)".
  - Unión con Steam: la web manda en fechas y nombres; el arte, el de Steam si lo hay (las imágenes de persona5x.com se cargarían en cada visita).
  - Medido el 25 nov: 12 → 18 elementos, todos con hora exacta (antes "≈" a la hora del aviso de Steam: 10:08 frente al fin real, 10:00).
  - Sin la web (Botkeep, Actions, o el PC más de 24 h apagado): todo sale de Steam como antes.
  - Códigos: la web los anuncia, pero el código va en su X ("revealed on the official X account"): solo por Discord.
- **Eventos y contratos: avisos oficiales de Steam** (app 3061570; ya permitida por la fuente `steam` del proxy). Apartados «[h3][img]• Título[/h3]»
  con «Duration: Until Dec 10, 2026 at 1:59 AM (UTC)» (también «Season Duration», «Available Until», «Claim by») y subapartados «▽ Nombre» con su
  periodo. Inicio = hora del aviso (sale al acabar el mantenimiento), "≈". Contratos: «5★ Fuuka Yamagishi comes to Most Wanted Phantom Idol
  Contracts!», «… Contracts for 5★ Phantom Thieves Gunslinger Shun and Tenebre Shoki!» → un banner por personaje con la imagen de su contrato.
  **Imágenes**: van en el título o sueltas al final del texto, y una suelta tras un apartado que ya trae la suya es la del siguiente (comprobado:
  tras el de Shun y Shoki va el arte de «Unbridled Radiance»). Sin imagen, la del primer apartado del aviso.
  Recompensas: «7 Platinum Tickets» (tiradas) y «Repression Skip Ticket x200». Menores: Phantom Pass, peluches de la grúa, campañas de pago y
  regalos de más de 60 días (el del ASMR de Kira dura hasta junio de 2027).
- **Lo próximo**: presentaciones en Steam («New Phantom Idol X», «X (VA: …) Teaser Trailer») de un personaje sin contrato → banner estimado de 4
  semanas desde la siguiente actualización (`d.p5xTeased`). Versión siguiente estimada cada 14 días, como mínimo al acabar los contratos en curso
  (si no, `alignPatches` la movía y la etiqueta no coincidía).
- **Lo que Steam no publica**: las reposiciones de mitad de versión («5★ Phantom Thief: Wavecatcher Miyu Makes a Comeback…», 19 nov 2026) y los
  contratos de arma. Llegarán si el dueño sigue el canal de anuncios del Discord oficial como `persona5x` en DISCORD_CHANNELS (`webFirst`: Steam
  manda y Discord completa, como en NIKKE).
- **Retratos**: lista de personajes de Prydwen (`/persona-5x/characters`, nueva ruta en la regla `prydwen` del proxy; cartas de cdn.prydwen.gg).
  "Wavecatcher Miyu" se busca como "Miyu Sahara [Wavecatcher]"; si Prydwen aún no tiene la variante global (Gunslinger Shun, Tenebre Shoki), la carta
  base del personaje.
- **Tiradas** (`pulls.ts`, `pullPlan.ts`; Prydwen "Gacha System", Game8): 150 Meta Jewels = 1; Platinum Ticket (contrato) y Platinum Milicoin (arma)
  = 1. Pity 110 (modo "Targeted", destacado garantizado; 80 en "Chance" con 50/50). Diarias: 4 metas de 20 = 80 Meta Jewels. Gates of the
  Nightmare Catcher y Trials from the Sea of Souls como campos propios por versión.
- **Sin fuente** (dicho también en el código):
  - **Códigos**: el juego casi no publica (Game8 registra dos en 2026, sin el texto) y PocketGamer no tiene página.
  - **Rotatorios** (Gates of the Nightmare Catcher, Trials from the Sea of Souls, Velvet Trials): sin calendario en ninguna fuente permitida (Game8
    se quedó en marzo de 2026). Salen solo si un aviso los fecha.
  - **Iconos de recompensas** (Platinum Tickets, Repression Skip Ticket): sin wiki ni guía con iconos de objetos (Game8 y Prydwen solo tienen
    capturas). Como CZN.
- Por ciclo: 1 consulta a Steam (caché 3 h) y 1 página de Prydwen (caché 2 h, cola de 10 s).

## Blue Archive (foro de Nexon), Stella Sora y Azur Lane (25 nov 2026)

**Blue Archive: foro oficial de Nexon, solo desde el PC** (`src/sources/nexonba.ts`; `OFFICIAL_SITES`, ver "Webs oficiales con cláusula contra robots").
- La API pública que usa la propia web del foro: `forum.nexon.com/api/v1/board/3218/threads` (Events), `/board/3217/threads` (Updates) y
  `/api/v1/thread/<id>?alias=bluearchive-en`. Fuentes `nexon` (listas, 3 h) y `nexon-thread` (avisos, 24 h) del proxy, cola de 4 s.
- **Campañas x2/x3** («November Update Triple Rewards Campaigns»): una tabla con cada campaña y su horario exacto en UTC, a veces varios por
  campaña → un evento por horario (`d.baCampaign`). **Logins** con sus Pyroxenes («Pyroxene x200» por día = 1.200 → 10 tiradas), eventos web y
  regalos (los de reserva, tienda o Google Play, menores). Los avisos de reclutamiento no: los banners ya vienen de la wiki con hora exacta.
- **"After Maintenance"**: fin real del mantenimiento, del aviso de Updates («1. Date: 11/10 (Tue) 2:00 AM – 7:00 AM 9:00 AM (UTC)»: al
  alargarlo tachan la hora vieja y añaden la nueva, así que vale la última antes de "(UTC)"). El 10 nov: 09:00, no las 07:00 previstas.
- La wiki manda (`officialFirst(wiki, foro)`); el foro añade lo que ella no tiene. Medido: 12 → 25 elementos. Sin la web (Botkeep, Actions):
  los 12 de siempre.
- **Sin icono** (ni Fandom ni bluearchive.wiki tienen archivo o página de esos objetos): Equipment Blueprint Choice Box, Credit Points, Special
  General Blueprint Set Box, Advanced Enhancement Stone, Advanced/Superior Activity Report, Fest Student Choice Ticket.

**Stella Sora** (ya leía su web oficial, `syncStellaSoraNews`; la nota "SIN fuente automática" de más arriba es anterior). Corregido: el aviso
«Wraith limited recruitment events will begin soon!» trae **dos** reclutamientos («Silver Shattering the Dark», Wraith; «Springlight
Intoxication», el disco Chronicles of Spring) y el lector genérico daba el primero como evento y perdía el segundo. `recruitPools` guarda ahora el
periodo («Start: Nov. 16, 2026 21:00 (UTC-7)» / «End: …») y la imagen de cada uno, y todo reclutamiento anunciado es un banner con sus
destacados. 12 → 13 elementos.

**Azur Lane** (avisos de mantenimiento de azurlane.yo-star.com; no tiene cláusula, se consulta también desde el servidor):
- **El lector dejó de leer los avisos**: desde noviembre el rótulo lleva el salto dentro («<strong>New Events<br></strong>») y los eventos
  siguientes van en párrafos sueltos, a veces con otro periodo. Ahora se recorren los párrafos en orden (`blocksOf`) recordando el último rótulo y
  periodo. El aviso del 24 nov no daba nada; ahora: evento de Veritas (con Imperatritsa Mariya de recompensa), Port Fashion Collection,
  Commemorative Album, Rental Outfits, Rapid Training Campaign, **Cruise Missions (1 dic – 31 ene)** y el **banner de construcción Molotov/Sinop**.
  Fechas con año («between 12/1/2026 – 1/31/2027»).
- **Inicio exacto**: el tuit «Maintenance has ended & all servers are now up and running» del canal de Discord `azurlane` (`azurMaintEnds`):
  12 nov 14:03 UTC (el aviso decía "approximately 6 hours" → se calculaba 13:00), 19 y 24 nov 15:57. Sin ese tuit (avisos de hace más de ~2
  semanas), la estimación de siempre, "≈".
- Las notas «[Operation Mode] …» / «[Story Mode] …» van a la descripción del evento; las campañas menores se titulan con su contenido («Skins:
  Molotov – … +3» en vez de "Skins" repetido).
- Medido: 17 → 32 elementos.

## Arknights (avisos oficiales) y Honkai 3rd (hora real de la actualización) (25 nov 2026)

**Arknights: avisos de arknights.global** (`src/sources/yostarak.ts`; fuente `arknightsweb` del proxy, la misma API de Yostar que Stella Sora:
`/api/resource/news/list?index=1&size=10&type=latest` y `/detail?id=…`; caché 3 h, cola de 3 s). Se consulta también desde el servidor, como la
de Stella Sora (decisión del dueño sobre las webs oficiales). Cada aviso trae apartados «01 TÍTULO» con «DURATION: November 23, 2026, 08:00 –
December 7, 2026, 03:59 (UTC-7)» (a veces sin año: el del aviso).
- La wiki sigue mandando (hora exacta y mejores nombres); los avisos la completan (`withArknightsNews`): recompensas con cifra de cada día del
  login («Orundum * 200», «Headhunting Permit * 2» → tiradas), imagen oficial de cada apartado, descripción y destacados con sus estrellas
  («★★★★★★: Violet Mizutsune Orchid»). Se emparejan por tipo y periodo, y por una palabra del nombre, ser los dos logins, compartir destacado o
  tener 3 recompensas en común (el login de la colaboración es "Hunting Time" en la wiki y "Limited Login Event" en el aviso).
- Añade lo que la wiki no tiene: tienda de trajes, muebles, packs y tarjeta mensual, como **menores y sin contar tiradas** (se compran).
- Medido: 11 → 15 elementos; todos con imagen. **Sin icono**: Bouncing Rhythms (traje), dos Dynamic Icon (cosméticos) y "Song of the Bow, Leap to
  the Sky Headhunting Permit" (permiso del banner limitado; la wiki no lo tiene con ese nombre).
- Códigos: la página "Gift Code" es un formulario de canje, no una lista: sigue sin fuente.

**Honkai 3rd: hora real de la actualización.** La web oficial (honkaiimpact3.hoyoverse.com, `content_v2_user/…/getContentList`) solo publica el
anuncio de cada versión, sin la hora de fin del mantenimiento, y HoYoLAB tampoco. Lo que empieza "tras la actualización" (05:00 UTC-5, la hora
prevista) toma la hora del tuit de fin de mantenimiento cuando llegue por el canal de Discord `honkai3` (`maintenanceEnds` en discord.ts,
`withMaintenanceEnds` en index.ts; mismo criterio que Azur Lane, cuyos tuits lee igual: 12 nov 14:03, 19 y 24 nov 15:57). Probado con un tuit de
ejemplo (9 de los 10 "≈" de la 9.1 pasan a exactos; el aviso del mantenimiento programado se ignora). El 25 nov el canal aún no tiene ninguno: la
9.2 sale hacia el 24 dic.

**Otros revisados el mismo día, sin cambios:** DNA (su web carga un captcha antes de mostrar nada: no se automatiza), Limbus (WordPress sin
noticias: API de entradas y sitemap de noticias vacíos), RE Survival Unit, Sword Master Story y BLEACH (sus webs no publican noticias; ver arriba).

### Endfield: el día de versión nueva abren todos los servidores a la vez (25 nov 2026)

Kay (1.7) salía en América/Europa el 25 nov a las 17:00 UTC, 13 h tarde: la nota oficial (X de @AKEndfield) da Asia 25 nov 06:00–12:00 (UTC+8) y
América/Europa 24 nov 17:00–23:00 (UTC-5), que terminan las dos a las 04:00 UTC. La wiki (columnas `Ameu*` de Cargo) ponía las 17:00 a lo del día
de la versión (luego corrigió a Kay, pero no los banners de arma ni la tabla `Versions`). En `syncEndfield`: en un día que empieza una versión
(tabla `Versions`), lo que en Asia empieza a las 04:00 y en AMEU a las 17:00 de ese mismo día toma las 04:00; también la fecha de la versión.
Las fases de mitad de versión (5 nov, 16 dic: AMEU 17:00, Asia 04:00) no son días de versión y no cambian.

### Auditoría de rotatorios (26 nov 2026)

Recuento de las copias publicadas (rama `data`, 26 nov 03:45 UTC): 11 juegos sin ningún rotatorio y otros 14 con rotatorios sin recompensas.
Las wikis de Fandom, Prydwen y Game8 rechazan la lectura automática desde el PC (402/403); se consultaron desde el navegador del dueño.

**Recompensas añadidas:**
- **ZZZ, Annihilation Simulacrum**: la subpágina "Annihilation Simulacrum/Rewards" de su wiki no tiene tabla "Total Rewards": lista por temporada las
  4 misiones de cada uno de los 3 jefes. `ChallengePage.sumLast` (challenges.ts) suma todas las `{{Card List}}` de la última temporada
  (temporada 2: 480 Polychrome, 120.000 Denny, 18 Original Chip, 27 Hi-Fi Master Copy = 3 tiradas).
- **Reverse: 1999, Limbo**: 600 Clear Drops, 2160 Oneiric Fluid y 30.000 Sharpodonty por ciclo (dotgg.gg, guía de Artificial Somnambulism; la wiki
  de Fandom da el reinicio, 1 y 16 a las 05:00 UTC+8, pero no el total). 3,3 tiradas.
- **Azur Lane, Ejercicios**: ~20.000 Méritos por temporada con un 80 % de victorias (wiki koumakan, "Total Merit per Season"). No suman tiradas.
- **Blue Archive**: Total Assault, hasta 1200 Pyroxene (ranking 1–20.000); Grand Assault, 1 Ten Recruitment Ticket (ranking 1–20.000, equivale a
  1200 Pyroxene). Ambos dependen del rango: se marcan "hasta". Joint Firing Drill solo da monedas de su tienda y Final Restriction Release ningún
  Pyroxene: siguen sin recompensas.

**Modos recurrentes que llegaban como evento** (`RECURRING_MODES` en index.ts, pasan a rotatorio): Stella Sora (Enemy Information, Cataclysm Survivor),
Trickcal (… Frontier, Brawl Pit), MONGIL (Anomaly: <jefe>), Path to Nowhere (Suspect Pursuit) y Onmyoji (la temporada de duelos, "Glory Duel").

**Sin rotatorio por falta de fuente con fechas:** Epic Seven (los avisos de STOVE no dan el reinicio de Arena), GFL2 (la IOP Wiki da la cadencia
de Gunsmoke Frontline, 300 + 300 Collapse Pieces cada 3 semanas, pero no las fechas; puede llegar por Discord), Infinity Nikki, FGO, BLEACH y Horizon
Walker (su Rift se reinicia cada semana según gacha.gg, sin día ni hora). Onmyoji no tiene páginas de eventos en su wiki: sigue sin recompensas.
Quedan sin recompensas los rotatorios de Arknights (Contingency Contract), Endfield, NIKKE (Raid Rush), Limbus, Persona 5X, BD2, CZN, StarSavior,
Aniimo y Uma: sus fuentes no las publican.

**Segunda pasada (mismo día):**
- **FEH, Aether Raids**: no da Orbes. Tope semanal de su wiki (Rewards): diarias 90 Aether Stones + 20 Heroic Grails, nivel 39 250 + 60, rango
  1–1.000 35 Heroic Grails → 340 Aether Stones y 115 Heroic Grails (feh.ts).
- **MHO, Monster Challenge (Master)**: 100 Rutacoin por fase (0,7 tiradas), la cifra de GameWith que ya citaba mho.ts.
- Revisados sin cifra que añadir: Arknights Contingency Contract (solo Crystal Contract Bounty para su tienda, sin total por temporada en la wiki),
  Uma Champions Meeting (ni GameTora ni umamusu.wiki publican la tabla de premios), Epic Seven (el aviso "Seasonal Battle Content Information"
  describe los modos sin fechas) y GFL2 Gunsmoke Frontline (sin fechas de temporada en la IOP Wiki ni en los avisos).

**Tercera pasada (mismo día):**
- **Uma, Champions Meeting y League of Heroes**: topes de las tablas de rango de umacaratcalculator.com (las indicó el dueño). Sus condiciones
  prohíben la descarga automatizada ("Use automated tools to scrape or bulk-download…"): las cifras se copiaron a mano en `withPvpCaps` (uma.ts) y
  hay que revisarlas allí si cambian. CM, campeón del Grupo A: 3300 Carats + 5 + 5 Scout Tickets (3800 desde su CM 30; su número va uno por
  delante del de uma.moe). LoH, Platinum 4+: 3550 Carats + 2 + 2 (2550 en la 1.ª edición, que en Global llega hacia el 25 ene 2027).
  Las Legend Race siguen sin cifra (la calculadora solo lista sus umas).
- **Uma, tiradas**: "Trainee Scout Ticket" (el nombre de Global en GameTora) no contaba como tirada en `RULES`; ahora sí (eventos de historia: 12 → 14).
- **Limbus, planificador**: Mirror Dungeon, 3 bonificaciones semanales = 750 Free Lunacy por semana (limbuscompany.wiki.gg, "Mirror Dungeon").
  Antes Limbus no tenía ningún ingreso automático.
- Buscado sin resultado: NIKKE Solo Raid (de 100 a 6000 gemas según el puesto, tabla de 2023 de nikke.gg; ahora no hay ninguno en la línea de
  tiempo), BD2 (ni las guías ni los avisos dan los Dia de Tower of Salvation ni de Golden Colosseum), Persona 5X Shadow Hunt, GFL2 (gfl2.help no
  tiene calendario y la IOP Wiki no tiene página de Gunsmoke Frontline).

**Cuarta pasada (mismo día):**
- **BD2, Golden Colosseum**: 900 Aurum Coins por 40 victorias semanales + 2000 en Champion (browndust2.miraheze.org, "The Golden Colosseum").
  Moneda de su tienda, no suma tiradas. `CHALLENGE_CAPS` en index.ts.
- **Endfield, MEGA ARENA**: 8 fases × 150 Oroberyl (primera vez en Normal) = 1200, de las páginas de las fases de "HEAT RAGE! MEGA ARENA!"
  (endfield.wiki.gg). La edición de diciembre (RISE!) aún no tiene sus fases en la wiki: se le da la cifra de la anterior.
- **GFL2**: Gunsmoke Frontline está en pausa durante el 2.º aniversario (resumen de la actualización en thekonnetwork.com); Liminal Iteration
  empieza temporada el 17 dic, sin duración publicada.
- **umacaratcalculator.com**: sus condiciones de uso prohíben la descarga automatizada; se sigue copiando a mano (`withPvpCaps` en uma.ts).
  Para automatizarlo hay que pedir permiso a su autor (Henryhandsomederby@gmail.com, en su página de términos).
- Buscado sin cifras: Uma Legend Race (las guías dan 150 Carats por la primera victoria contra cada leyenda, sin decir cuántas hay por evento),
  Persona 5X Shadow Hunt, StarSavior (Overload Cube, Onslaught Quest), Aniimo Holo-Battle Interlink (wikily.gg describe los premios sin cifras),
  CZN Full-Scale Offensive (solo una tienda de recargas da 120 Crystals por tramo) y BD2 Tower of Salvation.

**Quinta pasada (mismo día):**
- **CZN, Full-Scale Offensive**: 720 Crystals (estrellas 1–6, 120 cada una) y 9 Prism Lens (estrellas 7–9), de la tabla de Game8 ("Full-Scale
  Offensive Guide"), con sus iconos. La temporada del 11 nov dura 54 días y el aviso dice que da más, sin cifras: se usa la tabla normal.
- Comprobado que no tienen tope que sumar: Arknights Contingency Contract (solo Crystal Contract Bounty para su tienda, según la página de la
  temporada en arknights.wiki.gg), Persona 5X Shadow Hunt (el aviso oficial dice que es la lista de enemigos fuertes de los Palacios nuevos;
  los premios salen de vencerlos) y Uma Legend Race (150 Carats por la primera victoria contra cada leyenda, pero cada evento trae 2 o 3).
- Siguen sin fuente: Daphne Battlefront of Heroes, CZN Virtual Tactical Simulation (Game8 lo nombra sin cifras), StarSavior y Aniimo.

### Arknights: calendario de recursos de la calculadora de imivi (26 nov 2026)

La "Arknights Pulls Calculator" de imivi (imivi.github.io/arknights-pulls-calculator, código MIT; la propuso el dueño) mantiene en una hoja de Google
lo que da cada día y cada evento de Global, también los próximos proyectados desde CN. Su web lleva esos datos incrustados en el JS: `src/sources/imivi.ts`
lee su página y su JS (2 peticiones, caché de 12 h; fuente `imivi` del proxy) y busca las tablas por su contenido, porque los nombres de las
variables cambian en cada compilación.
- Recursos por día y fuente (Orundum, Headhunting Permit, Originite Prime, Distinction Certificate). De cada evento se suman solo sus fuentes
  propias (fases, tienda del evento, inicios de sesión, fichas, 2000 Orundum de la tienda de certificados en cada rerun, tiras de la fortuna,
  mapas nuevos de Annihilation, meses gratis); lo diario, semanal, Annihilation y la tienda mensual ya los suma `pullPlan.ts`.
- Un evento nuestro sin recompensas que empieza el mismo día (±2) toma las de imivi (A Flurry to the Flame Rerun: 2000 Orundum y 31 OP).
- Los eventos que aún no tenemos y empiezan en el futuro se añaden "estimados" (o "≈" si imivi ya da la fecha por confirmada), con su banner
  si trae operadores: hoy, de Bolívar Diagnosed (14 dic) a Vremya, v Put'! (6 abr 2027). Hora de inicio supuesta: 17:00 UTC.
- El Originite Prime cuenta como 180 Orundum (igual que wiki.ts); los Distinction Certificates no suman tiradas.
- Planificador: 4 Headhunting Permits al mes en la tienda de certificados (fuente "store" de imivi, 44 en 11 meses), que no contábamos.
- No están en sus datos: el Contingency Contract (no lo cuenta) y los 24 tiros gratis de cada banner limitado (los muestra aparte).

## Revisión de códigos de todos los juegos (26 nov 2026)

Aviso del dueño: los de MAke Drama salían caducados y faltaba el nuevo. Se compararon todas las listas con gacha.gg / game.guide (los dos son de la
misma red y se revisan a diario) y, si no coincidían, con Game8 y PocketGamer.
- **MAke Drama**: lootandwaifus → MEmu + fechas de ucngame (ver su apartado). Queda MADSTEAM50K (hasta el 20 dic).
- **Caducidad en todos los juegos**: `notExpired`/`codeUntil` (codes.ts) entienden ahora todos los «Until …» de las fuentes ("November 30th, 2026",
  "Dec 30", "DEC 11", "24 Nov 2026 (UTC)", "2026/12/31"; sin año, el más cercano a hoy) y se aplican a todos los juegos: al cerrar cada copia
  (`collect`), al guardar los códigos en la app (`store.ts`) y al pintarlos (`Views.tsx`), así una copia vieja o la del navegador tampoco los enseña.
  Antes solo entendía "November 17": el cupón de Blue Archive (hasta el 24 nov) seguía en la copia porque `carryCodes` lo conservaba.
- **NTE**: la wiki de Fandom estaba parada (DREAMWALK0603, TOMATO100 y RACENOLIMIT, caducados el 1 nov según Game8; sin CALLELYMS ni NTENIGHT1021).
  Ahora game.guide primero (`syncGameGuideCodes`, el mismo lector de BLEACH) y la wiki de respaldo. Proxy `gameguide`: ruta nueva.
- **Honkai Impact 3rd**: el código de cumpleaños de Discord tapaba los 6 de ennead (FLAVOR1–4, QPAS261QC8, SPECIALTREATS): ahora se juntan.
- **Infinity Nikki**: el lector de Discord tomaba "Complete" por un código («"Code, Connect, Launch!": Complete the circuit…»); tras "Code:" solo
  cuenta lo que va en mayúsculas o lleva cifras.
- game.guide: las recompensas se cortaban en la coma de las cifras ("20,000 Fons" → "20" y "Fons ×000").
- **Sin cambios, a propósito**: CZN (game.guide y PocketGamer mantienen CZNNOVEMBERGIFT y 10211STANNIVERSARY, que Game8 da hasta el 17 y el 19 nov);
  DNA (game.guide copia la lista de PocketGamer, retirada el 3 oct; Game8 ya trae los de la 1.8 y mantiene DNAGIFT, DNAGLOBAL…); Genshin, HSR y ZZZ
  (ennead coincide con game.guide salvo códigos viejos sueltos).
- **Blue Archive**: la lista de game.guide (HEAVYCALIBER310, BOLTCATCH831, THESKYOFUNITY0526, DOKIDOKIRAID) es vieja. El aviso oficial del foro de
  Nexon (hilo 3394597, «Magical Girl Heavy Caliber Update Celebration: Final Special Coupon!») da HEAVYCALIBER310, BOLTCATCH831 y MAGICALVIGILANTE
  hasta el 24 mar 2026 01:59 UTC. No se añaden.
  **Cupones desde el foro** (`baCoupons` en nexonba.ts): se leen los avisos de canje del tablón "Events" (título con "Coupon", últimas 5
  semanas, como mucho 3): el código va solo en una línea o en la columna "Coupon Code", las recompensas debajo («Pyroxene x600») y el plazo en
  «until 11/24 (Tue) 2:59 PM (UTC)». Se pide también la 2.ª página de "Events" (`blockStartKey`): los 15 avisos de la primera son unas dos
  semanas y un cupón dura eso. La lista a mano (`BA_CODES`, mediawiki.ts) queda vacía. Como el resto del foro, solo desde la tarea del PC.
- **Pendiente de decidir** (solo una fuente, sin fechas): AFK Journey (game.guide: AFKJ2YRS2026 y 4 de un solo uso; PocketGamer da otros), NIKKE, PGR, P5X y Umamusume (game.guide lista códigos de 2025
  y de lanzamiento "añadidos el 24 ago 2026", fecha en que importó la lista: no son nuevos).

## Más fuentes para los juegos con Discord muerto (26 nov 2026)

Revisión con los mensajes reales de los 17 canales: Limbus (#news), DNA (#update-feed, #twitter-feed) y Sword Master (#announcements) no han publicado
nada desde que se siguieron (solo el mensaje de "seguir canal"). Lo que se añadió:
- **Limbus → Steam** (`STEAM_APPS.limbus`, descartado el 12 nov): los avisos grandes siguen siendo imágenes, pero regalos y campañas van en texto.
  Retoques propios (`TWEAKS` en steam.ts): «(KST)» → «(UTC+9)», «After the Nov. 19th, 2026 (Thu) Scheduled Update» → ese día a las 12:00 KST, y el
  «3★ Guarantee Decaextraction Ticket» sin cifra pasa a contar (×1 = 10 tiradas; `RULES.limbus`: también Extraction Ticket = 1). Si el lector toma un
  rótulo por nombre ("Content: Lunacy x1300 …"), el evento se llama como el aviso (`LABEL`). Primer resultado: «Project Moon 10th Anniversary Gift»
  (19 nov 12:00 → 17 dic 10:00 KST, Lunacy ×1300 + Decaextraction Ticket = 20 tiradas). Eldritch Tools y la wiki siguen dando el resto.
- **DNA → gacha.gg** (`ggEvents` en dna.ts, `/duet-night-abyss/events`, robots.txt "Allow: /"): segunda lista de eventos (nombre + «18 November to
  4 December 2026»), porque Game8 rechaza las IP de servidores y sin la tarea del PC DNA no tenía eventos (con Game8 caído: 14 en vez de 0). Se
  añaden solo los que Game8 no tenga (mismo nombre o prefijo y fin a ±2 días); los "Immersive Theatre" a secas no (el nombre completo viene de Game8 o
  Steam). Steam de DNA ya estaba (notas de versión; la última, 20 oct).
- **Sword Master Story**: sin novedades. Steam sigue sin avisos (ya está en `STEAM_APPS`), gacha.gg y game.guide no lo tienen, y una búsqueda no da
  ninguna web con calendario. Sigue con parches de la App Store y códigos de ucngame.
- Ojo al probar fuera del proxy: wiki.gg (Limbus) responde 403 a un User-Agent de navegador desde Node; con el del proxy ("WhenGacha/1.0 …") va bien.

## Cinco juegos nuevos: Solo Leveling, Pokémon Masters EX, Master Duel, Dragon Ball Legends y TCG Pocket (27 nov 2026)

Pedidos por el dueño junto con Aether Gazer y SAO Integral Factor, que **no se añaden** (sin fuente buena, ver abajo). Todas las fuentes se revisaron
desde este PC con el UA propio; robots.txt de cada una leído (ninguno cierra lo que se pide).

| Juego (id) | Fuente | Qué da | Qué no |
|---|---|---|---|
| Solo Leveling: ARISE (`sla`, `sla.ts`) | Foro de Netmarble, foro `slv_en` (misma API que MONGIL): tablones Events (34) y Notices (32) | Banners Rate Up con su cazador y los ya programados (Sian Halat desde el 03/12), eventos con hora UTC+0, "Key Rewards" por evento (sin cifras), hora real del fin del mantenimiento ("11/18 23:50 - 11/19 08:30 (UTC+0)") para los "After maintenance". Códigos de PocketGamer ("Working … codes"). Retratos e iconos de su Fandom (`solo-leveling-arise.fandom.com`) | Cifras de las recompensas (el aviso solo nombra). Idioma: cada aviso trae `managerLanguageCds`; el francés va aparte ("fr_FR") |
| Pokémon Masters EX (`pmex`, `pmex.ts`) | Avisos oficiales (pokemonmasters-game.com, "Date/Time" en PT, 2 páginas) + Serebii (eventos, scouts y cada scout) | Scouts con sus pares 5★ (aviso) y retrato (Serebii, solo la tabla de 5★), eventos con "Gems ×1,000", lo próximo que solo trae Serebii ("≈", 06:00–05:59 UTC) | Códigos (el juego no tiene). Serebii a veces corta la conexión (socket hang up) en algún scout: se reintenta en el ciclo siguiente |
| Yu-Gi-Oh! Master Duel (`masterduel`, `masterduel.ts`) | API de masterduelmeta.com: `/api/v1/sets?sort=-release&limit=20` y `/api/v1/articles?sort=-date&limit=30` | Packs con salida exacta (banners; los Secret Pack como secundarios), eventos de las noticias ("Event Duration / Nov 26 ~ Dec 4", hora de `countdownDate` si la hay; si no, 06:00 UTC "≈"), recompensas de los logins | Códigos. Game8 (parado en dic 2025) y konami.com (parado en oct 2026) no sirven |
| Dragon Ball Legends (`dblegends`, `dblegends.ts`) | dblegends.net (base de datos de la comunidad): `/summons` y `/events` con todo el catálogo en JSON (Unix), `/banner/<id>` | Banners y eventos con hora exacta, destacados con retrato (`/assets/card_icons/…`), imágenes | Recompensas y códigos (no hay). legends.dbz.space estaba caído (522) ese día. Sin arte horizontal oficial para la portada |
| Pokémon TCG Pocket (`ptcgp`, `ptcgp.ts`) | Game8: portada del juego (expansiones: "has been released on October 28, 2026 at 6 PM PDT") y archives/483037 (eventos) | Expansiones como banners hasta la siguiente; eventos con imagen | Horas de los eventos (solo días: 06:00 UTC, "≈"). Códigos (no hay) |

**Fechas de Game8 comprobadas (TCG Pocket, 27 nov 2026)**: coinciden con los datos del juego de pokemon-zone (Vee Vee! Eevee 21 nov 06:00 UTC → 15 dic,
Winter Holidays 26 nov → 26 dic 06:00 UTC; Dual Fusion 29 oct 01:00 UTC = "6 PM PDT"). Serebii pone algunos un día antes (fecha de EE. UU.). Aun así los
eventos de Game8 van con "≈" y en Solo Leveling y Master Duel no se usa Game8 (desactualizado).

**pokemon-zone.com no se usa**: responde a curl pero pone un desafío de Cloudflare ("cf-mitigated: challenge") al cliente HTTPS de Node del proxy. No se
intenta saltar. Su calendario tiene horas exactas de misiones, tiendas y la próxima expansión; si algún día responde al proxy, sería el mejor complemento.
El calendario de Game8 (`/api/calendars/<id>.json`) exige la sesión de un navegador: tampoco se usa.

**Horas exactas e iconos (segunda pasada, 27 nov 2026, petición del dueño):**
- **TCG Pocket**: Game8 solo da días; la hora sale de la regla del juego, documentada en Bulbapedia ("began at 06:00 UTC on the specified start date and
  concluded at 05:59 UTC on the specified end date") y comprobada con los datos del juego de pokemon-zone en tres eventos. Recompensas con icono y
  cantidad de cada evento de Serebii (tcgpocket/events/<evento>.shtml); tiradas = Pack Hourglass/12 + sobres regalados. ptcgpocket.gg (calendario con
  horas UTC) no se usa: su robots.txt cierra el sitio a los rastreadores de IA. pokemon.com corta a los clientes automáticos ("Pardon Our Interruption").
- **Master Duel**: horas del texto de masterduelmeta si las da ("Oct 26 00:00 to Nov 1 00:00 EST", "12:59 JST"), su `countdownDate` (inicio) y el
  de otra noticia del mismo evento para el fin ("Top Decks! Planet Run" = fin de Planet Run); si no, la hora de Konami: 13:00 JST de apertura y 12:59
  JST de cierre (Planet Run 04:00 → 03:59 UTC, Duelist Cup hasta las 03:59 UTC, Nijisanji "12:59 JST", caducidad de los Selection Pack a las 03:59 UTC).
  Lo publicado tras el mantenimiento empieza con la salida de los packs de ese día. Konami no publica la hora del fin de los Tryout Duel: va la de cierre
  habitual (12:59 JST). Steam (appid 1449850) solo publica packs y parches, sin horas de eventos. Gems: icono de Yugipedia ("Gem-Master Duel.png");
  billetes de un pack: la imagen del pack.
- **Pokémon Masters EX**: lo que solo trae Serebii toma 06:00 → 05:59 UTC (Serebii dice "06:00 UTC" y los 20 avisos oficiales revisados van de
  10:00 p.m. a 9:59 p.m. PT). Sus scouts sin imagen llevan el retrato del destacado; los pares sin retrato en Serebii, el icono del entrenador.
- **Solo Leveling**: los avisos de mantenimiento salen cada 4 semanas y el tablón Notices mezcla idiomas: se leen hasta 5 páginas (12 avisos cada una)
  hasta tener los 2 últimos (el del 22 oct estaba en la 4.ª). Nombres de objetos limpios para la wiki ("[Legendary] Skill Rune Chest" →
  "Legendary Skill Rune Chest", sin "(Limited Time)").
- **Solo Leveling, imágenes**: los avisos solo traen la cabecera genérica "Events" (.gif) y la miniatura genérica del tablón; la única imagen propia es
  la del cuerpo en los avisos de banner (el arte del cazador que debuta, "_d.jpg"), que se usa para ese banner y sus eventos. El resto: el arte oficial
  de cada cazador y los artes principales del juego de la API de contenidos de su web (cms-api.netmarble.com/api/content/234, categorías 1120 y 1189,
  la que usa sololeveling.netmarble.com; 1 consulta de ~60 KB, caché de 24 h). Ninguna fuente tiene arte propio de cada evento (DotGG copia las mismas
  imágenes del foro; su Fandom no tiene páginas de eventos ni los "<Cazador> Rate Up Banner.png" de los banners de nov 2026). Los cazadores aún sin arte
  en la web (Agnes Rivera, 27 nov) salen con su retrato de la wiki.
- **Dragon Ball Legends**: destacados de todos los banners vigentes (hasta 12 páginas por ciclo, caché de 24 h); arte de portada, la imagen para
  compartir de su web oficial (dble.bn-ent.net/shared/img/ogp.png). Los de "100x Ticket" y los gratuitos no tienen destacados ni en la fuente.

**Lo que sigue sin icono o sin destacado (no existe en ninguna fuente permitida)**: Solo Leveling, cofres y objetos de evento que su Fandom no tiene
("Legendary Skill Rune Chest", "Legendary Blessing Stone Chest", "Core Selection Chest", "Upgraded Wheel Event Tickets", "Seals of Unity", "Polish of
Change"); Master Duel y TCG Pocket, sin destacados en los packs/expansiones (son cartas, no personajes); Pokémon Masters EX, los Variety Scout (no tienen
destacado).

**Sin añadir:**
- **Aether Gazer** (Yostar, global): la web oficial es una aplicación sin noticias legibles, la wiki de Fandom no existe en inglés (solo la china) y la de
  Biligame es del servidor chino. Solo hay códigos (PocketGamer). Salida: seguir su Discord oficial (discord.gg/aethergazerglobal) con el bot propio.
- **SAO Integral Factor**: sigue activo, pero las webs oficiales son imágenes y la única fuente con texto es Steam (appid 2371630), con 4–5 avisos al año
  (pisos nuevos, colaboraciones) y sin scouts ni horas.

## Revisión de juegos con pocas fuentes y Granblue Fantasy (30 nov 2026)

Pedido del dueño: revisar los juegos con menos datos, horas exactas y añadir juegos. Medido con las copias publicadas de la rama `data`
(elementos vigentes por juego, cuántos "≈", cuántos banners sin destacado) y una pasada offline del recolector con la caché del proxy
(`.cache/snapshot-proxy/proxy-cache.json`, sin peticiones) antes y después de cada cambio, en los 46 juegos.

**Errores corregidos (lector de Discord, `discord.ts`)**, comprobados con los mensajes reales de los 17 canales (solo cambian estos):
- Títulos con el nombre entre corchetes al principio: «[Parallel Pixel World] is about to start!» (Trickcal) salía «[Parallel Pixel World] is about to»
  y «[Rosanna - Veiled Peony] is coming soon via Costume Gacha!» (NIKKE) salía con la frase entera. Ahora el nombre es lo de los corchetes (`tidyName`),
  y un nombre todo entre corchetes ("[Pick Up Apostle Selection] Start!") pierde los corchetes. Así se unen con el aviso de la web (Bilibili en Trickcal).
- «📅 Limited Pick Up Period» (NIKKE) daba un evento con ese nombre en vez del banner de Quiry/Bready: `LABEL` admite tres palabras delante de "Period".
- "Pick Up" con espacio ("Pick Up Apostle Selection") cuenta como banner, como "Pick-Up".
- El traje presentado en un aviso y su gacha en otro, con el mismo nombre y periodo (Rosanna), quedan como un solo banner.

**NIKKE (`nikkegg.ts`)**: las notas del 3 dic 2026 llaman al banner "Limited-Time Recruitment duration" (antes, "Special Recruit duration"): Bready,
Diesel, Brid y Quiry salían como eventos y sus banners solo con la hora "≈" de Prydwen. Ahora son banners con la hora oficial. Comprobado: Quiry acaba
el **31 dic 23:59:59 KST** según las notas oficiales y su tuit; Prydwen decía 30 dic 04:59 KST. Además `similar` (index.ts) une nombres con una errata
de hasta 2 letras en palabras largas ("Rudolph" oficial / "Rudolf" de Prydwen), siempre con el mismo periodo (±1 día).

**Horas "≈" que siguen (sin fuente que dé la hora; no se inventan):**
- Onmyoji (todo): la tabla de la wiki solo da días y no hay aviso con la hora del mantenimiento (la web oficial dejó de publicar en 2020).
- Trickcal: "(after maintenance)": los avisos de Bilibili dan el inicio del mantenimiento (11:00 UTC+9) pero no su fin.
- AFK Journey: cada servidor cambia a su medianoche local (no es una hora única).
- DNA y MHO: lo que solo trae Game8/gacha.gg (días). Honkai 3rd: el inicio "tras la actualización".

**Granblue Fantasy (`granblue`, `src/sources/granblue.ts`)**, añadido: **gbf.wiki** (robots.txt cierra `api.php`, `rest.php` y las acciones de
edición/historial, no las páginas; el proxy solo deja la portada y páginas de artículo sin parámetros ni espacio de nombres, 3 s entre peticiones).
- Portada (1 petición, 3 h): "Current Events" y "Upcoming Events" con inicio/fin Unix (`localtime data-start/data-end/data-time`), "Draw Promotions"
  (fin de la gacha, sus destacados con retrato `Npc_s_…jpg`) y "What's New?".
- Página de cada evento vigente (≤4, 12 h): su cabecera manda en la hora. **La portada daba A Farewell to Idolatry desde las 08:00 UTC (17:00 JST) y su
  página desde las 10:00 UTC (19:00 JST)**, la hora habitual de GBF; se usa la de la página.
- Gacha: fin exacto (18:59 JST; coincide con el arte oficial "Until 6:59 p.m., Dec 3 (JST)"); el inicio no lo da la wiki: el día de "New Characters"
  a las 19:00 JST, marcado "≈". Con un personaje "(Grand)" se llama Premium Gala.
- Sin recompensas (las páginas las reparten en cajas de fichas, insignias y honor, sin total sumable) ni códigos (no hay públicos). Tiradas: 300 Crystals;
  Premium Draw Ticket = 1, 10-Part = 10; spark a las 300.

**Lo que sigue sin mejorar (revisado en pasadas anteriores, sin fuentes nuevas):** Sword Master Story (0 eventos: solo Discord/Steam, que no publican),
BLEACH (solo Discord), RE Survival Unit (semillas a mano + Discord), Suikoden y Horizon Walker (pocos eventos en sus avisos).

### Granblue Fantasy completo, horas de mantenimiento y Love and Deepspace (30 nov 2026, segunda parte)

**Granblue Fantasy, lo que faltaba:**
- Recompensas de cada evento vigente (`gbfRewards`), solo lo que se puede sumar sin suponer nada: "Daily Mission" (Crystal ×50 cada día del periodo
  de la misión), "Event Missions" (Crystal y Premium Draw Ticket de cada misión: 4 billetes por reiniciar las cajas 1–4) y el SSR Ticket del evento
  ("Notable Rewards", solo la lista de cabecera; lo de "Items Received from Gifts" es al azar). Iconos de la wiki (`Crystal_icon.jpg`…).
  A Farewell to Idolatry: 400 Crystals + 4 billetes = 5,3 tiradas. Descripción: el texto del tráiler (`<blockquote>`).
- Rotatorios: Unite and Fight, Dread Barrage y Proving Grounds van como desafíos con descripción propia (`d.gbfUnf`, `d.gbfDread`, `d.gbfProving`).
- Lo próximo: la página "Future Updates Timeline" (`User:Umikin/Timeline`, enlazada desde la portada, avisos de Cygames en JST): colaboraciones y
  eventos nuevos con día (Shaman King, 15 ene 2027), estimados a las 19:00 JST y sin fin. No las mejoras, canciones ni productos fuera del juego.
- Calculadora (`ECON.granblue`): Daily Bonus del calendario de nov 2026 (página "Daily Bonus"; desde ago 2025 cambia cada mes pero ronda lo mismo):
  900 Crystals los días 2/9/17/20/27 y un Premium Draw Ticket los días 4/8/12/15/19/26; Co-op Daily Missions, 1 billete cada 14 días (opcional,
  contado como medio por semana: un modo "cada N días" genera reinicios estimados en la línea de tiempo y se contaba dos veces).

**Horas "≈" revisadas con los mantenimientos:**
- `maintenanceEnds` (discord.ts) entiende también «Update Complete Notice: The update during 11/19 11:00(UTC+9) is completed» y el nuevo
  `scheduledMaintenanceEnds`, el fin PREVISTO del aviso ("Maintenance period: 2026/11/19 11:00-17:00(UTC+9)", "update at [2026/11/26 11:00 - 12:00(UTC+9)]").
  Se aplican en `syncSource` a todos los juegos de `MAINT_TZ` (HI3, Trickcal, NIKKE, Blue Archive, Stella Sora): el fin real quita el "≈"; el previsto
  corrige la hora pero lo deja. Trickcal: 5 elementos del 19 nov pasan de "≈ 02:00" a 07:33 UTC (16:33 KST, tuit de fin).
- Aniimo: lo que solo trae Game8 (días) empieza al fin del mantenimiento del aviso de Steam de ese día ("Aniimo-Americas 2026/11/12 02:00 ~ 07:00
  UTC-4"); Whisperwake Isles Expedition, 08:00 → 11:00 UTC (sigue "≈": el aviso dice que puede durar más o menos).
- Onmyoji: su web oficial (en.onmyojigame.com) sigue parada en 2020, pero sus avisos y los de Facebook dan siempre el mantenimiento de 02:00 a
  04:00–06:00 EST y eventos "After the update" hasta las 23:59 EST. Antes empezaban a las 00:00 EST (antes del mantenimiento); ahora a las 05:00 EST, "≈".
- Sin cambio (no hay fuente con la hora): MHO (ya usa la hora del aviso oficial, 03:00 → 14:59 UTC), DNA y NTE (lo de Game8, hasta que salgan las
  notas de la versión), AFK Journey (medianoche de cada servidor).

**Love and Deepspace (`lads`, `src/sources/lads.ts`)**, añadido: **loveanddeepspace.wiki.gg**. Su robots.txt permite `/wiki/` y cierra `api.php`,
`index.php` y `rest.php` a los robots genéricos, así que solo se leen páginas (el proxy no deja otra cosa: regla `lads-page`).
- Portada (3 h): un bloque por banner y evento vigente con su tipo, banner, recuerdos destacados (icono y rareza) y el fin por región en UTC
  (`data-jst-time`; el script `ext.gadget.timer` de la wiki lo lee con `Date.UTC`, comprobado).
- Página de cada bloque (≤10, 12 h): el periodo en hora del servidor ("2026-11-25 05:00 (Server Time) — 2026-12-05 04:59 (Server Time)"; en la del
  banner original también sus reposiciones) y las recompensas por día de los logins. La zona de cada región sale de comparar ese fin con el de la
  portada: América UTC-7, Europa UTC+2, Asia UTC+8 (las tres van en `servers`, como Aniimo; selector en servers.ts).
- Códigos: página "Redemption Codes" (código, plazo UTC+8 y recompensas). Tiradas: 150 Diamonds; Deepspace Wish (y Limited, Time Wish: Limited) = 1;
  Empyrean Wish no cuenta (solo banners permanentes). Pity 70. Sin diarias en cifras en ninguna fuente: las pone cada jugador.
- Lo próximo: solo las temporadas de Hunter Contest (ver "tercera parte"); la wiki no anuncia banners ni eventos.

**Candidatos revisados el mismo día:** Cookie Run: Kingdom, Tower of Fantasy y Honkai: Nexus Anima tienen wiki de Fandom activa, pero sin lista de
eventos con fecha (pendiente de mirar a fondo); Ash Echoes (wiki.gg) tiene tabla Cargo `Events` (última edición 22 nov); Snowbreak, Seven Knights
Re:BIRTH y Counter:Side, wikis paradas.

### Love and Deepspace mejorado y retratos que faltaban (30 nov 2026, tercera parte)

**Love and Deepspace (`lads.ts`), con más de su wiki (loveanddeepspace.wiki.gg, solo páginas, como antes):**
- **Hunter Contest**: la página "Hunter_Contest" (1 petición más por ciclo, regla `lads-page`, 12 h) tiene la tabla "Senior Hunter Contest Season
  History" con el día de inicio y fin de cada temporada de dos semanas, **también las siguientes** (hasta la 26, 11 ene 2027). Van como desafíos la
  vigente y las dos siguientes: es lo único próximo que publica la wiki. Cambian a las 05:00 hora del servidor (la del resto del juego; la wiki solo da
  el día) y las tres regiones salen de la zona medida en los bloques de la portada (si no hay, Asia +8, Europa +2, América −7). La 23 de 2026 figura
  hasta el 30 nov, el día en que empieza la 24: se corta al empezar la siguiente.
- **Descripción** de cada evento: la frase destacada de su página (`lads-callout-content`: "Explore Fort Lymbo with him…") o el primer párrafo del
  correo oficial ("Related Mail"), salvo si ese correo es un aviso de cierre ("…will end in Nov. 30 at 04:59", el de las reposiciones).
- Revisado sin uso: Events/Archive y Wish/Archive (Cargo; se actualizan con días de retraso y solo traen lo pasado), Game_Version (parada en la 5.0),
  Abyssal Chaos (ciclos de dos semanas sin fechas), Deepspace Trial (horario semanal de órbitas, no es un evento), Illusio (solo historial).
  Siguen sin códigos vigentes (el último caducó el 23 jul 2026) y sin banners ni eventos anunciados.

**Retratos e iconos (`ICON_FILES` y `withItemIcons` en `src/collector.ts`)**, comprobados archivo a archivo en cada wiki:
- NIKKE: "BreadyS.png" / "Bready (Frosty Bite)S.png"; un traje sin archivo propio ("Bready: Santa Stollen", "Quiry: Blind Rudolph") usa el de la Nikke.
- SoC: "Beryl-icon.png"; las variantes ("Beryl [I] The Magician", "Tarot Beryl") usan el del personaje. Shams y Heshan aún no tienen archivo.
- MONGIL: también "M.A.D.PortraitL.png" (los nuevos llevan "PortraitL"). Rue e Irrepressible Explosion Junkie aún no tienen archivo.
- HI3: "<set> Stigma Option" → "<set> (T) (Icon).png".
- Buscados y **sin archivo en su wiki** (se quedan sin icono): CZN (Sig, Vivian, Edelyn y sus objetos), Epic Seven (billetes, cofres, Covert Service),
  Blue Archive (Credit Points, informes, piedras), GFL2 (Gift Box), PtN, Reverse: 1999, SLA, NTE (trajes y Dice), Infinity Nikki (los nombres de sus
  banners no son personajes), FGO (Zhuge Liang (El-Melloi II)), WuWa (Event Sigil), PGR (Assessment Manual Shard Choice).
- Sin cambios en los juegos sin fuente con fechas (Sword Master Story, BLEACH, RE Survival Unit, Suikoden, Horizon Walker): en esta pasada no se
  volvieron a buscar fuentes; siguen como en la revisión anterior (ver arriba).

### Retratos que quedaban y arreglos (30 nov 2026, cuarta parte)

- **`withFeaturedIcons`, paso 3** (Fandom e iopwiki): si no hay archivo ni página con el nombre exacto, la búsqueda de la wiki (primer resultado,
  con todas las palabras del nombre, como mucho dos de más y sin subpáginas; ≤6 por juego y ciclo). Resuelve "Zhuge Liang (El-Melloi II)" →
  "Zhuge Liang (Lord El-Melloi II)" (FGO) y "Echoes On Hold" → "Echoes on Hold" (NTE). Probado: "Sig" daba "Beryl" en CZN y se descarta.
- **`bannerArtAsFace`** (último recurso): un banner de un solo destacado sin retrato usa el arte del propio banner, como BLEACH. Cubre los Partners
  nuevos de CZN (Sig, Vivian, Edelyn: Prydwen aún no tiene su `_icon.webp`, 404), Rue e Irrepressible Explosion Junkie (MONGIL), Scarlet (StarSavior)
  y Dotted Horizon (NTE). Queda sin retrato "Covert Service" (Epic Seven): comparte banner con Cecilia y no se sabe de quién es el arte.
- **MONGIL**: un aviso sin línea de "Rewards" listaba el bloque entero como recompensas ("Attempts", "Details" en Bonus Time Event). Ya no.
- **Lector de Discord, revisado con los 17 canales** (mensajes reales, recolector completo): ninguna fecha imposible ni título roto. Fuera tres avisos
  que salían como evento: "Update Notice (2026/11/27)" (MHO; sus eventos ya salen uno a uno), "Lingering Crystal Item Adjustment and Related Pack
  Release Delay" (Infinity Nikki) y "Costume Introduction" (NIKKE). Vuelto a pasar: MHO, Infinity Nikki y NIKKE pierden solo ese; Stella Sora y SoC igual.
  Siguen sin avisos los canales de Blue Archive, HI3, RE SU y Sword Master (0 elementos de Discord ese día).

### Juegos flojos, otra pasada con fuentes internacionales (30 nov 2026, quinta parte)

Medido con las copias publicadas (rama `data`), no con las locales (que estaban viejas: Suikoden parecía tener 3 elementos y tenía 6 con recompensas).
Buscado en inglés, japonés, coreano y chino.

- **Horizon Walker (arreglo)**: gacha.gg nombra ahora la tienda por su moneda («Larina's Thumbs-Up Token shop») y no por el evento («Larina's Dopamine
  Channel!»), así que el evento salía sin recompensas. Si el nombre no casa, vale la tienda que cierra el mismo día (KST) que el evento y empieza por
  la misma palabra (`until` de `hwShops`); nunca para logins, bingos ni "Growth Support". Resultado: 10 recompensas con icono.
- **Suikoden (fuente nueva, `gamewith-jp`)**: la lista de eventos de **GameWith Japón** (gamewith.jp/suikoden-star-leap/571628, robots.txt sin
  restricciones, 1 página, 6 h) solo por los bonus de inicio de sesión largos que Kaiden no lista (`gwLogins`): «Anime Collab Login Bonus» hasta el
  1 abr 2027 11:59:59 JST, 300 Fantasy Stones (2 tiradas) + SSR Nanami. El inicio no lo da ("開催中"): el del evento en curso de la misma página, "≈".
  - **Discrepancia sin resolver**: GameWith da el fin de «志は光輝に満ちて1» (Radiant Aspiration) el **15 dic 11:59 JST** con las fases 2–4 en
    "12月上旬/中旬/下旬"; Kaiden, el 29 dic 11:59 (su "Boost period"). No hay aviso oficial en web (solo X @GensoSuikodenSP): se deja Kaiden.
  - Kaiden pone a veces el nombre japonés en una pieza («リリュウ想いの元気少女 Piece», la de Nanami).
- **RE Survival Unit, sin arreglo posible por fechas**: Game8 Japón (game8.jp/biohazard-survivalunit/735260) confirma que es un 4X con calendario
  **por mundo** («ワールドによって開催日程は異なる»): Alligator Hunt cada 2 días, Vaccine Lab, Barry Burton, Alliance Unity y SAINT VALE cada 2 semanas,
  T.A.C y Umbrella Security Center cada semana. No hay fecha común que publicar. Los eventos globales (aniversario, colaboraciones) salen en prensa
  japonesa (Famitsu, Dengeki; índice en gamepedia.jp) sin fin exacto. Sigue con semillas + Discord.
- **Sword Master Story, nada nuevo**: el Naver Lounge `Sword_Master_Story` tiene 3 publicaciones de usuarios; swordmasterstory.com no es del juego;
  la wiki japonesa de Gamerch (gamerch.com/sms) es de la versión de 2020, cerrada. Sigue solo con Steam/Discord, que no publican.
- **BLEACH, nada nuevo**: playbleachsr.com sigue sin noticias; la guía de LDShop es de agosto; no hay guía japonesa ni china de esta versión
  (las que salen son de Brave Souls, Soul Rising o 境·界 刀鳴, otros juegos). Sigue pendiente reenviar al canal `bleach` los tuits de @BleachSRgame.
- **Horizon Walker, Naver Lounge coreano** (`horizonwalker`, API `comm-api.game.naver.com`, robots.txt lo permite): 587 avisos, pero es el servicio
  coreano, que va por delante del global (2.º aniversario frente al 1.º): sus fechas no valen para el global. No se usa.

## Azur Promilia (añadido el 30 nov 2026)

`src/sources/azurpromilia.ts`. Manjuu (Yostar en Japón, Nexon en Corea); salió el **26 nov 2026 a las 11:00 JST** en Japón, Corea, Taiwán y China.
Global (inglés): beta abierta prevista para el verano de 2027, así que **no hay fuentes en inglés**: todo sale de sitios japoneses. `title` guarda el
nombre japonés (lo usan el deduplicado y los cruces); la app muestra una **traducción no oficial** por idioma (`GameEvent.tr`, mapa `TITLES` de
`azurpromilia.ts`, a mano) con la marca "trad." / "transl." / "译" delante y el original en el aviso y en la ventana del evento (`evTitle`, `TrMark`).
Un nombre nuevo que no esté en `TITLES` sale en japonés sin marca: añadirlo al salir cada banner o evento. Las descripciones, con `⟦d.ap*⟧`.
Portada: el arte clave de azurpromilia.jp ("poster", 1920×1080 sin texto; las capturas de la App Store japonesa son verticales). Se quitó de `upcoming.ts`. Horas en **JST**. Selector de servidor
(`servers.ts`): Japón/Corea (UTC+9, base) y China/Taiwán (UTC+8; FAQ de PlayPark y r/AzurPromilia, aportado por el dueño): se supone que allí todo
cambia a la misma hora LOCAL (1 h más tarde), sin aviso oficial que lo confirme. 4 páginas por ciclo, dos reglas
nuevas en el proxy:
- **`azurpromilia-wiki`** (azurpromilia.wikiru.jp, solo `/`, 3 h; robots.txt con "Disallow:" vacío): la portada trae el calendario de eventos como
  JSON (`var d=[{"s","e","st","et","n","c"}]`), con la **hora exacta** de inicio y fin de cada banner (`gacha`), evento (`event`), evento web
  (`webevent`, sin hora: "≈" y `minor`) y la salida (`release` → versión 1.0). El personaje entre paréntesis ("桃花の契り（塗山小玉）") es el destacado.
  Manda en fechas y nombres. El arte de cada evento, del enlace "イベントNNN_<título>" de la misma portada.
- **`game8-jp`** (game8.jp, solo `/azurpromilia/845666|845667|847880`, 6 h, 5 s entre páginas):
  - 845667 (ガチャのおすすめ): banners en curso con arte, periodo y retrato del 5★ (los de **Anima** no salen en el calendario de la wiki: solo aquí) y el
    aviso de lo siguiente («12月17日のメンテナンス後からは、…星弦の観測「焔心を秘めし刀」と、絆心の観測「孤剣は鞘へ」が開催されます»). El de Anima
    anunciado sin destacado va como `estimated`, con la hora y el fin del banner de personaje que abre ese día.
  - 847880 (ガチャスケジュール): banners anunciados con arte, periodo y retrato.
  - 845666 (シリアルコード一覧): **códigos** (`input.a-clipboard__textInput`) con sus recompensas.
  Game8 da el inicio solo con el día: se usa la hora de un banner de la wiki que empiece ese día (11:00 la salida, 05:00 tras mantenimiento); si no
  hay, 05:00 y "≈". Nombres que no coinciden (wiki «焔心を秘めし刃», Game8 «焔心を秘めし刀»): se cruzan por el destacado.
- **Retratos**: de Game8 (mismas imágenes en banners y en los eventos de ese personaje). Sin wiki para `withFeaturedIcons`.
- **Recompensas de los eventos: sin fuente.** La página de cada evento de la wiki tiene el "星灯り交換所" con "????" y Game8 no tiene páginas de evento
  (solo dice que los eventos limitados dan ~600 秘虹晶 en total). Revisar cuando la wiki rellene la tabla (`イベント001_花逢ひの縁契りて`).
- **Tiradas**: 160 秘虹晶 (o 星虹, la de pago) por observación (Game8: 80 tiradas = 12 800). Pity 90 (personaje) y 80 (Anima), sin 50/50, se
  hereda al siguiente limitado. Calculadora sin ingresos diarios (ninguna guía los da en cifras).
- Descartadas: AppMedia (solo días), gameplayerzx (copia de AppMedia). La web oficial (azurpromilia.com/jp) no se ha revisado aún como fuente.

- **Añadido el 30 nov 2026 (segunda parte)**: nombres de personajes romanizados (`NAMES`: 塗山小玉 → Tushan Xiaoyu, 源千代 → Minamoto Chiyo, 花ノ舞 →
  Hana no Mai; `Featured.tr`, `featName`, con la marca "trad." en la ventana del evento) y el rotatorio semanal **危機討伐** (Crisis Subjugation):
  las 5 晶鍵石 de los cofres de los jefes se recargan cada lunes a las 05:00 (Game8 "デイリー作業"). Diarias: Game8 no da cifra de 秘虹晶 por día
  (solo la recarga de estamina con 秘虹晶): la calculadora sigue sin ingresos fijos.

## Etheria: Restart (añadido el 30 nov 2026) y candidatos descartados

`src/sources/etheria.ts`. XD, global. Sin fuentes nuevas en el proxy: la API de noticias de Steam (`steam`, app 2084970), una página más de
`prydwen` (`/etheria-restart/characters`) y `pocketgamer` (`etheria-restart`). 1 + 1 + 1 peticiones por ciclo.
- **Notas de parche de Steam** («Patch Note | SS6.4», cada 3 semanas, miércoles 03:00 UTC-5, ~2 h de mantenimiento): cada «◆ \[Nombre] …» trae su
  periodo exacto: «Available Period: 2026/11/04 03:00 - 2026/12/02 02:59 (UTC-5)» (a la vez en todo el mundo) o «Event Period: 11/12 04:00 - 11/19 03:59
  (SVT)» (hora de cada servidor). Banners: «◆ New Animuses» con una línea por personaje («New Apex SSR Thalos (Constant)», «New Anima SSR: Danvery (Odd)»),
  reposiciones («\[Ashen Dirge - Kethos & Luvia] Rerun Banner») y «Apex Targeted Summon»; imagen, la cabecera de la nota. Temporadas y modos
  (Summit Arena, Union Championship, The Heuristic Pit, Hyper Colosseum, Cage Rumble) → desafíos. Compras, recargas y el pase → menores.
  Los títulos llevan espacios de no separación («Patch Note | SS6.4») y negritas en mitad de la frase del mantenimiento: se limpian antes de leer.
- **Servidores**: Global (UTC-5), Asia (UTC+8), Europa (UTC+1), deducidos de las aperturas de servidores nuevos (10:00 locales) porque ningún aviso
  ni guía los publica. Cada evento guarda las tres horas (`servers`).
- **Retratos**: cartas de Prydwen (`<slug>_card.webp`); las variantes («Danvery (Odd)») se buscan como «Danvery [Odd]» y, si no, el personaje base.
- **Versiones**: SSx.y del título; la siguiente, estimada al cerrar el banner del personaje nuevo (SS6.5, 2 dic 2026).
- **Códigos**: PocketGamer, cortando en el primer código de temporada caducado (su lista "Active" tenía 61, con los de Navidad de 2025). Puede quedar
  alguno antiguo: no hay otra fuente con fechas.
- **Recompensas**: las notas no dan cifras («rewards such as …»): sin tiradas por evento. Tiradas: 300 Hydra Crystals (banners Apex), pity 80, pase 100/día.

**Web oficial de Etheria (1 dic 2026)**: etheria.xd.com publica las notas de parche un día antes que Steam (SS7.1, la colaboración con Guilty Gear,
salió el 1 dic para el parche del 2 dic). La web pide la lista a poster-api.xd.com (bloque `etheria-website-news-global`, `language=en_US`; con `en` sale
vacía) y cada aviso a website.xdcdn.net (`/xindong/form/2080001.com/news/<id>_en_US.json`, HTML + `cover`). Reglas nuevas `xd-etheria` y `xdcdn-etheria`.
Manda la web (con su portada como arte de los banners); de Steam solo entra lo que la web no trae. Nombres nuevos: «New Kinetic Animus: Sol Badguy (SSR)».

## The Seven Deadly Sins: Origin (añadido el 1 dic 2026)

`src/sources/sevendso.ts`. Netmarble, global, un servidor (UTC). Regla nueva `7origin`: la sección de noticias de 7origin.netmarble.com (robots.txt
"Allow: /") pide al foro de Netmarble `/api/data-list?forumId=7dso_en…` (2 páginas de 12) y `/api/data-article?forumId=7dso_en&id=…&menuSeq=…`.
- **Un aviso por banner y por evento** (menú 8), con imagen propia y periodo: «November 25 (Wed) 07:00 - December 16 (Wed) 06:59:59 (UTC)» o «After the
  November 19 (Thu) Maintenance - Until the December 9 (Wed) Maintenance (UTC)». Los bloques «[Melascula Pick Up - Soul Glutton]» y «✦ Hero Melascula
  Trial Event» de un aviso son elementos aparte.
- **Mantenimientos**: el aviso «Version 2.4 Maintenance Schedule» (menú 2) da la hora real («01:00 - 09:30 (UTC)»; las tachadas van pegadas: vale la
  última). Sin aviso, los de versión empiezan hacia las 01:00 y acaban hacia las 09:00 UTC (2.0–2.4): "≈".
- **Recompensas** con cifra («- Star Fragment x300», «Hero Pick Up Draw Ticket x5») → tiradas: 300 Star Fragments o 1 Hero Pick Up Draw Ticket.
  Pity: SSR a las 80 y el destacado como mucho a las 120 («120th Draw Bonus»).
- **Aviso de versión**: versión y nombre («「The Truth Beneath the Water」 Version 2.4»), temporada de ranking, jefe de ranking, sectores semanales de
  Timespace Junction (miércoles 07:00 UTC) y **códigos** (tabla «Coupon Code | Reward», con su caducidad). La siguiente versión, estimada en el
  mantenimiento con que acaban los Pick Up (2.5, 9 dic).
- **Retratos**: la miniatura del aviso «Hero ‘[SSR] Melascula’ Details»; si no, la imagen del banner. Los objetos de las recompensas, sin icono.
- Steam (3679080) publica los mismos textos sin imágenes: no se usa.

## HATSUNE MIKU: COLORFUL STAGE! / Project Sekai EN (añadido el 1 dic 2026)

`src/sources/pjsk.ts`. Regla nueva `sekai-db`: events, gachas (~44 MB), cards (~30 MB), gameCharacters y eventCards de la base de datos maestra del
cliente EN (raw.githubusercontent.com/Sekai-World/sekai-master-db-en-diff, la que usa Sekai Viewer). Como `akgamedata`, se descarga entera cada 12 h
y el proxy guarda solo lo reciente (`sekaiShrink`: 40 eventos, gachas que acaban después de hace 30 días, 500 cartas). Horas exactas (ms) y lo ya
cargado aunque no haya empezado (5.º aniversario: gachas del 7 dic visibles el 30 nov). Los eventos «Test Event» y los gachas permanentes, de principiante
y de regreso no se listan; los gratis, de selección, garantizados y COLORFUL+, menores.
- **Imágenes**: storage.sekai.best (Sekai Viewer) no respondía el 1 dic 2026; se usa el espejo público asset3.pjsekai.moe (arte de carta 630×360 para los
  banners, icono de carta 128 px para los destacados, banner del evento 488×208). Si deja de responder, los elementos se quedan sin imagen.
- **Sin códigos** (la versión EN casi no los usa) ni **recompensas por evento** (resourceBoxes pesa 30 MB y no se relaciona con el evento sin más tablas).
  Tiradas: 300 Crystals; canje a las 300 en los gachas con "ceil".
- Probado: GitHub Pages admite `Range: bytes=-N` (los últimos N bytes) por si hace falta no bajar los 44 MB.

**Descartados (30 nov y 1 dic 2026)**, buscadas más fuentes para cada uno:
- **Snowbreak: Containment Zone**: Steam sin avisos desde enero; su web oficial (snowbreak.amazingseasun.com) sigue anunciando la actualización del 29 de enero
  (el juego estuvo cerrado del 2 mar al 8 may 2026 y no la han puesto al día). Sin fuente con fechas.
- **Tower of Fantasy**: Steam solo resume cada versión (sin horas de eventos desde marzo de 2026) y el servidor nuevo ("Warp") quitó el gacha. **Añadido el 6 dic 2026** con su wiki de Fandom (ver «Yu-Gi-Oh! Duel Links y Tower of Fantasy»): el servidor estándar conserva el gacha.
- **Heaven Burns Red (global)**: ni Steam ni sección de noticias en su web (heavenburnsred.yo-star.com: solo un carrusel); los avisos salen en X.
- **Ash Echoes (global)**: cerró el 18 jun 2026.
- **Cookie Run: Kingdom**: la wiki (cookierun.wiki) da el día del parche sin horas y su robots.txt cierra el sitio a varios robots; sin otra fuente.
  **Añadido el 10 dic 2026** (ver «Cookie Run: Kingdom (añadido el 10 dic 2026)»): los robots que cierra son los de IA; la página de Gacha da el fin
  exacto de cada banner en UTC.

## BanG Dream! Girls Band Party! y Seven Knights Re:BIRTH (añadidos el 1 dic 2026)

**BanG Dream! (servidor EN, `bandori`, `src/sources/bandori.ts`)**. Regla nueva `bestdori`: la API de Bestdori (bestdori.com, base de datos de la
comunidad; su robots.txt es la propia aplicación, sin reglas), cuatro archivos por ciclo (6 h): events/all.5, gacha/all.5, cards/all.5 (~1,5 MB) y
characters/main.3. Cada evento y gacha trae sus horas EXACTAS por servidor (`[jp, en, tw, cn, kr]`, ms): se usa EN. Imágenes del cliente EN en Bestdori
(banner del evento, banner del gacha, icono de carta `card000NN_rip/<recurso>_normal.png`). Los gachas permanentes (fin en 2100) no se listan; los
gratis, de billetes y de milagro, menores. Sin códigos (EN no los usa) ni recompensas por evento (pendiente: Bestdori las da en otra API por evento).

**Seven Knights Re:BIRTH (`sk7rebirth`, `src/sources/sk7rebirth.ts`)**. Regla nueva `netmarble-sk7`: el foro de Netmarble `sk_rebirth_gl` (juego
`tskgb`; la API pide un User-Agent de navegador, el del proxy vale). Tablón "Ongoing Events" (15): un aviso por evento y por banner, con imagen y bloques
«◆ Bael Rate Up Summon» con «📍 … Schedule: 11/26 (Thu) After Maintenance - 12/10 (Thu) Before Maintenance (UTC +0)». Tablón "Notices" (10): los
mantenimientos («11/25 (Wed) 21:00 - 11/26 (Thu) 03:00 (UTC +0)») dan la hora real de «After/Before Maintenance» (sin aviso: 03:00 / 21:00 del día
anterior, "≈"). Recompensas de las tablas → tiradas (cada «… Summon Voucher/Ticket» = 1). Retratos: lista de personajes de GameWith (regla
`gamewith-net`, página 70396). **Sin códigos**: PocketGamer no tiene página y el foro solo enlaza al canje. Versiones: cada actualización de los
miércoles, por fecha (no publican número). Algunos héroes de los «Seven Knights of Old» (Gelidus, Melia, Juri…) no tienen icono con ese nombre en GameWith.

**Evaluados y descartados el 1 dic 2026**: Mecharashi (Steam sin avisos desde el 9 sep), MementoMori (Steam sin avisos), Echocalypse (Steam abandonado).

## Códigos viejos de PocketGamer y otras mejoras (1 dic 2026)

- **`staleCode` (codes.ts)** reconoce más códigos caducados que las listas "Active" de PocketGamer mantienen: fechas dentro del código de hace más
  de 60 días (MMDD «NIGHTISCOMING0702», «ETHERIA0408»; o AAMM si el mes no vale: «2601_DEVN0TE», «DeVN0Te2606»), temporadas escritas con números
  («APR1LF00L5», «WH1TEDAY», «Hoppychuseok») y meses escritos enteros a 2–9 meses de distancia (SoC «SUPERJULY7»). Solo Leveling pasa a cortar la
  lista en el primero viejo (de 66 a 8 códigos); Etheria, de 21 a 4.
- **Etheria**: los eventos sin imagen propia llevan la portada de la nota de su versión (de 3 a 24 con imagen).
- **7DS Origin sin iconos de objetos**: ni los avisos oficiales ni GameWith (solo imágenes de artículos) ni Game8 los publican. Queda así.
- **Descartados**: Dragon Ball Z Dokkan Battle (dokkan.fyi y dokkaninfo.com publican reglas de uso restrictivas para herramientas automáticas y uno va tras
  Cloudflare), MementoMori (la web de noticias da 404 y Steam no publica avisos).

## Revisión de los juegos con pocos elementos (1 dic 2026)

Comparado lo que trae cada fuente con lo que hay en curso (copias publicadas del 30 nov frente a la consulta del 1 dic):
- **Love and Deepspace (11), MONGIL (8), Stella Sora (9), Master Duel (8), TCG Pocket (8), Horizon Walker (6)**: la copia publicada tenía menos porque
  varios eventos acababan de terminar; lo que traen ahora cuadra con lo anunciado. «Pika Pika! Pikachu Event» (TCG Pocket) dura de oct 2026 a oct 2027
  a propósito (evento de fondo, menor). MONGIL: los eventos y banners acaban el 1 dic; los nuevos llegan con el aviso del foro (Rue, estimado).
- **Granblue Fantasy (4 → 6)**: la portada de gbf.wiki traía dos cosas que no se leían:
  - «Redemption period» de un evento ya terminado (Unite and Fight: tienda de canje hasta el 4 dic) → `… : Treasure Exchange` (menor, `gbfCurrent.redeemEnd`).
  - «Holiday Characters … available until December 25» en "Draw Promotions" → banner «Holiday Characters (seasonal)» (`gbfSeasonal`); la wiki no da el
    inicio: el último día con personajes nuevos de "What's New?" ("≈").
- **BLEACH, RE Survival Unit, Sword Master Story**: buscadas otra vez fuentes con calendario (1 dic 2026); siguen sin aparecer (BLEACH: solo guías de
  tiendas de recargas y prensa de la versión japonesa).

### Auditoría de todos los juegos (1 dic 2026)

Revisado con las copias recién publicadas (`.cache/snapshot-out/snapshots`, ciclo de las 12:27) y una recolección completa con el código nuevo.
- **Pokémon TCG Pocket**: la portada de Game8 pasó a "Dual Fusion (C1) Available for Trading" (sin fecha) y a "Legend of the Silver Ocean (C2)
  Releases December 15th" con la fecha en ordinal ("December 15th, 2026 at 5 PM PST"): no salía ninguna expansión y el banner de C1 solo seguía por
  la copia anterior. `game8Expansions` admite el ordinal y el nuevo rótulo, y C1 toma su salida conocida (`KNOWN`, 28 oct 2026 6 PM PDT).
- **Descripciones por tipo** (`typeDescriptions` en `src/sources/index.ts`, claves `d.t*`): lo que llega sin texto recibe una frase breve según el
  título (tirada gratis, garantizada, Secret/Selection Pack de Master Duel, inicio de sesión, incursión, historia, tienda, aspecto, PvP, colaboración,
  cumpleaños, vuelta) o "Banner de personaje" si tiene destacados. Solo rellena lo vacío; lo que no se reconoce se queda sin descripción.
- **Calculadora**: ingresos fijos nuevos en `ECON` (`src/pullPlan.ts`): Solo Leveling 110/día + 250/semana, Love and Deepspace 50/día + 150/semana,
  Master Duel 140/día + 30 los días 10 y 20, PMEX 80/día, PJSK 100/día, PTCGP 2 sobres al día (stamina, como billetes). BanG Dream! tiene regla
  en `RULES` (250 Stars por tirada; Gacha Ticket = 1). Pase mensual por defecto: Arknights 200 Orundum, Endfield 200 Oroberyl y Uma 50 Carats al día.
- **Sin cambios, y por qué**: Sword Master Story (Steam sigue sin avisos; las notas del CDN no tienen índice y la versión de la App Store, 20.0.7, no
  corresponde a su nombre de archivo), RE Survival Unit (sin gacha de pago, sin web de avisos), BLEACH (solo Discord; ninguna guía publica el
  calendario). MHO y los demás "una fuente no respondió" del log eran avisos de Discord que salieron de la ventana del canal, no fallos de red.
- **Sin cifras fiables de ingresos diarios** (la calculadora se queda con los campos propios): DNA, Onmyoji, StarSavior, Horizon Walker, FEH,
  DB Legends, Azur Promilia, Etheria, 7DS Origin, BanG Dream!, Seven Knights Re:BIRTH, Sword Master Story. RE SU no tiene gacha: usa la economía genérica.

**Calculadora, segunda vuelta (1 dic 2026).** Pase mensual por defecto en NIKKE (100), R:1999 (90), PGR (100), NTE (90), CZN (90), Persona 5X (100),
Infinity Nikki (90) y SoC (80), cada uno con dos fuentes que coinciden (detalle en `ECON`). BD2: semanales 200 Dia. Campos propios para lo que paga
según el puesto: NIKKE (Solo Raid, Union Raid, Arena; sus desafíos llegan con 0 tiradas, así que no se cuentan dos veces) y HI3 (Superstring Abyss).
MHO no lleva campo: sus Monster Challenge ya llegan como desafíos con sus tiradas. Sin dos fuentes, y por eso sin pase por
defecto: Blue Archive, GFL2, HI3, Stella Sora, BD2 y MONGIL. Siguen sin semanales conocidas NTE, Infinity Nikki, PtN y MONGIL (las guías confirman
que existen, pero no dan la cifra).

**Tercera búsqueda (1 dic 2026), sin cambios en la calculadora.** Revisadas también fuentes en japonés y chino (Game8 JP, appmedia, GameWith,
taptap, 18183). Ninguna da dos cifras que coincidan:
- Stella Sora, 星巡り定期券: appmedia y una página de Game8 dicen 90 星ノ欠片 al día; otra de Game8, 150. Sin decidir.
- HI3, tarjeta mensual: solo gameranbu (servidor japonés: 280 al comprar + 60 al día). Falta una segunda fuente.
- BD2: el Standard Monthly Package (60 al día) dejó de venderse; los "Monthly Dia PACKAGE 1/2" actuales no publican cifras.
- Blue Archive y GFL2: ninguna fuente da el diario del pase. NTE semanales: 105–200 o 500 según la guía. MONGIL: sin semanales aparte
  (las Adventurer Quests se acumulan 7 días). PtN e Infinity Nikki: sin cifra total semanal.

## Morimens, Madoka Magica Magia Exedra y CookieRun: OvenBreak (añadidos el 3 dic 2026)

**Morimens (`morimens`, `src/sources/morimens.ts`)**. Global, un servidor; todo abre y cierra a las 09:00 (UTC+8), el reinicio diario (lo dicen el
aviso de la 2.7.0, las fichas de Kaiden y morimens.rest). Fuentes:
- Kaiden.gg (regla `kaiden`, ampliada con `/morimens/events/` y `/morimens/banners/`): una ficha por evento y por banner con imagen, «Ran: November
  30, 2026 — January 4, 2027», tipo y destacados (retrato `/img/morimens/awakeners/<slug>/fullHead.webp`, Ruedas del Destino). Kaiden da el día; la
  hora (01:00 UTC) es exacta por la regla de las 09:00. Lo permanente («Since…», «Always available») no se lista. Los banners de pago (Faded Legacy,
  Astral Reign) y los pases (Ex Stellis, Homecoming Stars, Turntable) son menores; End of the Astral Sea, desafío.
- Steam (app 3052450, regla `steam`): «V2.7.0.0 Maintenance Announcement» da la versión («maintenance on 11/30 from 08:00~12:00 (UTC+8)»: sale al
  acabar) y las recompensas de cada evento entre comillas; los «Version Outlook» completan. Se quitan las líneas de pago (Premium Archives, Silver
  Prime, USD). La siguiente versión se estima al cierre del banner de personaje en curso (unos 28–35 días).
- Códigos: morimens.rest/codes (regla nueva `morimens-rest`, wiki independiente; robots.txt sin restricciones): tabla «Code / Reward / Status»,
  solo las filas «… active».
- Calculadora: 200 Silver = 1 Luminous Core = 1 tirada (Ethereal Core también); SSR a las 30 y destacado como mucho a las 90. Por versión: Mythag
  16 núcleos, mantenimiento 200 Silver + 5, prueba del personaje 40 Silver + 1. **Sin cifra publicada de las diarias** (ni la wiki de Fandom ni
  morimens.rest ni las guías la dan).
- Iconos de objetos: la wiki de Fandom (morimens.fandom.com, URL fijas en `MORIMENS_ICONS`). **Sin icono en ninguna fuente**: Ethereal Core,
  Dreamspark, Dreamshard y Mimetic Crystal (ni Fandom, ni Kaiden, ni morimens.rest los publican).

**Madoka Magica Magia Exedra (`exedra`, `src/sources/exedra.ts`)**. Global, un servidor, UTC+9. Fuentes:
- Magia Exedra Wiki (regla nueva `exedra-wiki`, solo artículos `/wiki/<página>`; robots.txt prohíbe `/w/`, que no se usa salvo imágenes, y las
  páginas especiales quedan fuera de la regla): `/wiki/Fate_Weaves` y `/wiki/Events` (350–420 KB) con inicio y fin al minuto en hora del juego
  (comprobado con Steam: «From 11/30 (Mon) 12:00 (UTC+9)»). «TBA»/«None» = sin fin. Hasta 8 páginas de evento por ciclo para las recompensas
  (campañas, bonos e historias; los de clasificación pagan por puesto). Las páginas con «/» (Link Raid/…, Tower/…) no pasan por la regla: son
  clasificatorios y no se leen.
- Steam (app 2987800): «vX.Y.Z Update» → versión X.Y con la fecha del primer aviso; una cada dos semanas, la siguiente estimada.
- **Sin códigos**: la versión global no ha publicado ninguno (PocketGamer, Game8 y la propia wiki, 5 nov 2026). No hay fuente que añadir.
- Calculadora: 300 Magica Stones por tirada; 200 Kioku Medals canjean el destacado (pity 200). Diarias 50, semanales 150. Exedra Crisis (día 1–8)
  por puesto (Top 150.000 500 … Top 10 4500). Witch Tower y Player Match, campos propios.

**CookieRun: OvenBreak (`ovenbreak`, `src/sources/ovenbreak.ts`)**. Global, un servidor, GMT+9. Fuentes:
- Cookie Run Wiki (regla nueva `cookierun-wiki`: solo `/w/List_of_Updates_(OvenBreak)/<año>` y `/w/Patch_Notes_(OvenBreak)/<Mes>_<d>,_<año>`):
  la lista da cada actualización grande (nombre, imagen, fecha, Galletas y Mascotas nuevas, enlaces a las notas); las dos notas más recientes dan
  cada apartado con su periodo al minuto («Event Period: November 27, 04:00 - December 30, 02:00»). La hora es GMT+9 salvo que la página diga otra
  zona. La siguiente actualización se estima al cierre del «Title Event» (así ha sido en todas las de 2026). Versiones: el juego no publica número;
  se usan año.mes (26.11) con el nombre de la actualización.
- Ya no hay gacha de Galletas (se desbloquean con Cristales: Épica 2900, Legendaria 9900): las Galletas nuevas salen como banner sin fin y los
  «Draw» de trajes, gominolas y glaseados como banners con los trajes destacados.
- Códigos: PocketGamer `/cookie-run-ovenbreak/coupon-codes/` (cabecera «The latest … coupon codes»: `pocketGamerCodes` acepta ahora «latest»).
- Calculadora: Cristales, 2900 = una Galleta Épica. **Sin ingresos fijos publicados** (eventos y modo historia, variables): sin fuentes.

## Petit Planet (añadido el 4 dic 2026)

`src/sources/petitplanet.ts`. HoYoverse; salió el **4 dic 2026 a las 09:00 (UTC+8)** en PC, iOS y Android, a la vez en todo el mundo. Se quitó de
`upcoming.ts`. Cuatro servidores como los demás de HoYoverse (América UTC-5, Europa UTC+1, Asia UTC+8, TW/HK/MO UTC+8; FAQ oficial del lanzamiento),
reinicio diario a las 06:00 de cada uno (`servers.ts`, `petitplanet: HOYO`). Fuentes:
- **Avisos oficiales de HoYoLAB**: la misma API pública que ya usaba HI3 (regla `hoyolab`, ampliada): cuenta oficial `gids=10`, lista de "Notices"
  (type=1, hasta 20) y hasta 8 avisos por ciclo con `getPostFull` (caché 6 h, 3 s entre peticiones). El texto está en `structured_content`
  (formato Delta: texto e imágenes); `content` llega vacío. Un aviso por banner («Limited-Time Starsea Call: The Astral Dreamseeker and Galactic
  Dreamseeker outfits…») y por evento («"Seven Cups of Tea Beneath the Boughs" Event Details»), con su imagen y «⭐Event Period⭐»:
  - «After launch on 2026/12/04 – 2027/01/13 05:59:59 (Server Time)» → hora del servidor de Asia, que `servers.ts` desplaza a los demás.
  - «… (UTC+8)» → el mismo instante en todos los servidores (se guarda en `servers`).
  - «Available after launch on December 4, 2026» → sin fin (`open`): los de novato acaban al reclamarlo todo.
- **Gacha (Starsea Call)**: sin personajes. «New Curios» (limitados, Curio Sea Whistles) dan trajes y muebles; «Seasonal Picks» (Sea Whistles) dan Yarn o
  Blocks para canjear el conjunto de temporada. Un aviso con dos trajes son dos banners (cada uno con su contador). Destacado = el conjunto; su retrato,
  el arte del aviso (`bannerArtAsFace`).
- **Códigos**: Game8 (`Petit-Planet/archives/636577`, `GAME8_CODES`). `game8Codes` acepta ahora «×» además de «x» («Lucasprout ×60»).
  PocketGamer no tiene página (redirige a la del juego).
- **Tiradas**: Curio Sea Whistle y Sea Whistle = 1; 80 Starberries por Curio Sea Whistle. Los Lucasprouts no se canjean por silbatos en la versión de
  lanzamiento (outputlag, 3 dic 2026), así que no cuentan. Calculadora: Starberry, 80 por tirada, al menos una pieza del conjunto cada 10 llamadas
  (pity 10). El pase mensual da Lucasprouts: pase 0. **Sin cifra publicada de las diarias.**
- **Lo próximo**: HoYoverse no ha publicado aún avisos de la 1.1 ni de los banners siguientes. **Season of Snowfall** (temporada con pase, 11 dic 2026 –
  22 feb 2027) solo sale en guías (outputlag, la cuenta atrás del juego): va como evento estimado (`KNOWN`) y se descarta solo cuando un aviso oficial
  la nombre. La 1.1 se estima al cierre de Floradise (24 feb 2027 05:29:59 UTC+8, antes de un mantenimiento) + 5 h; un aviso «Version X.Y … Update»
  con hora (UTC+8) da la real.
- **Iconos**: la wiki de Fandom (petit-planet.fandom.com) guarda los objetos en .webp y el buscador del recolector solo prueba .png: van en
  `PETIT_ICONS` (Curio Sea Whistle, Starberry, Bestie Star-Light, Blissful Floral & Fruit Tea). **Sin icono en ninguna fuente** (4 dic 2026): Sea
  Whistle, Lucasprout, Sproutling Outfit, Bazaar Jellies, Red Star Firework y Sweet Special (ni la wiki ni Game8 los tienen aún).
- **Descartados**: meowdb.com (calendario de eventos) exige permiso por correo y bloquea herramientas que piden más de una página cada 10 s;
  petitplanet.wiki.gg responde "Not authorized".


## Yu-Gi-Oh! Duel Links y Tower of Fantasy (añadidos el 6 dic 2026)

**Yu-Gi-Oh! Duel Links (`duellinks`, `src/sources/duellinks.ts`)**. Regla nueva `duellinksmeta`: la API pública de duellinksmeta.com, la misma que la de
Master Duel (mismo equipo; robots.txt solo cierra /cdn-cgi/). Dos consultas fijas por ciclo (3 h, 3 s entre peticiones):
- `/api/v1/sets?sort=-release&limit=20`: las cajas (Main Box, Mini Box, Selection Box, Structure Deck, Deck Build Box) con su salida exacta en UTC (fin del
  mantenimiento: «2026-12-01T07:30:00Z»), el arte y la carta destacada (su imagen, `s3.duellinksmeta.com/cards/<id>_w100.webp`, es el retrato). Las cajas no
  caducan: cada una dura hasta la siguiente del mismo tipo o queda abierta. Las de Rush Duel llevan «[RUSH]». Mazos y Deck Build Box, secundarios.
- `/api/v1/articles?sort=-date&limit=30`: eventos (categoría `event`) y torneos del juego (KC Cup, «Goha Rush Festival», categoría `tournament` con
  contador). **El `countdownDate` de un evento es su FIN exacto** (2026-12-11T04:59Z, 13:59 JST, el cierre de Konami; comprobado con Lukeman, Bingo y
  GR Festival). El inicio: el contador del «Advance Notice» o la salida de una caja de como mucho 12 h antes de la noticia (fin del mantenimiento); si no,
  el reinicio diario (05:00 UTC, "≈"). Los torneos de la comunidad (Quantum, Meta Weekly…) no tienen contador y no se listan.
- Recompensas: el primer bloque «… Rewards» con objetos («1050 Gems», «9 UR/SR GR Festival Tickets», «1st Sheet - 10 Gems»). Tiradas: 50 Gems = 1 sobre.
- Calculadora: Gem, 50 por sobre, sin garantía (una Mini Box son 100 sobres). Ingresos del «November 2026 Gems Report» de duellinksmeta (cada Gem del mes):
  inicio de sesión mínimo 260/mes, Street Replay 150/mes (≈ 5/día), misiones semanales 150/mes (≈ 35/semana) y Ranked Duels acumulado 810/mes (modo de
  dificultad). El informe se deja de publicar tras noviembre (su autor lo dice): si Konami cambia las cifras, revisarlas a mano.
- **Sin códigos** (Konami no los usa en Duel Links) ni **versiones** (el juego no numera actualizaciones). **Sin icono de las Gems ni de otros objetos**:
  Yugipedia solo tiene el de Master Duel y duellinksmeta no publica iconos de objetos (6 dic 2026).

**Tower of Fantasy (`tof`, `src/sources/tof.ts`)**. Servidor estándar (el «Warp» de nov 2025 no tiene gacha). Steam dejó de publicar los avisos de eventos
en la 6.2 (ago 2026), así que la fuente es su **wiki de Fandom** (toweroffantasy.fandom.com, regla `wiki` ya existente, caché 12 h) + Steam para la versión:
- Un generador `categorymembers` con el texto de las páginas: Category:Event (40 últimos) y Category:Weapon_Special_Orders (12 últimos). Cada página lleva
  `{{Event}}` o `{{Special Order}}` con `time_start`/`time_end`. Una consulta más para las armas destacadas (`|simulacrum = Painter`, su versión: las de
  versiones anteriores son reposiciones) y otra a Steam: 4 por ciclo.
- **Horas** (comprobado con 265 periodos de los avisos oficiales de Steam 2025–2026, que van en UTC: 248 cierran a las «21:00 (UTC+0)», los inicios son
  «After update» o «04:00»): la wiki escribe la hora de Asia (GMT+8) salvo el inicio tras la actualización, que copia el fin del mantenimiento en UTC.
  `10:00` de inicio = 10:00 UTC; `12:00` = 04:00 UTC; `05:00` de fin = 21:00 UTC de la víspera; `21:00` de fin (algunas páginas) = 21:00 UTC de la víspera
  (la hora UTC con la fecha de Asia). Un solo instante para todo el mundo.
- Banners: los de arma limitada, con el simulacro como destacado (retrato «Icon Simulacrum X.png»; el arma en la etiqueta). Los de matrices van a la par y
  no se listan. Los gachapones de trajes (15 tiradas con precio creciente) van como banners secundarios. Pase, tienda, recargas y Order Gift, secundarios
  y sin recompensas (son de pago o por tirar).
- Recompensas: `{{Card|…|x=N}}` / `{{Item|…|x=N}}` de las secciones de recompensas, hitos y objetivos (no las de precios ni pesos). Iconos de las monedas
  («Icon Currency X.png», `TOF_ICONS`); el resto, el buscador del recolector (todos encontrados el 6 dic 2026). Tiradas: Red Nucleus = 1, Dark Crystal 150.
- Versiones: «Ver.6.5 "…" Update Announcement» de Steam con «Update Time / November 24, 06:00 - 10:00 (UTC+0)» (las cuatro últimas: Steam da 20 avisos y
  faltan versiones antiguas). La siguiente, estimada al cierre de la Season Updates (21:00 UTC) + el mantenimiento: 10:00 UTC del día siguiente.
- Lo próximo: la wiki crea las páginas en cuanto se anuncia («Supply Run/2026-12-15»). Sin simulacros anunciados sin fecha (6 dic 2026).
- Códigos: «Promotional Codes» de la wiki (`PAGES` de codes.ts): pestaña «|-|Active Code=» hasta «|-|Expired Code=» y recompensas `{{Item|X|x=N}}`.
- Calculadora: Dark Crystal, 150 por tirada (Red Nucleus), meta 120 (120 Flame Gold canjean el arma; SSR seguro cada 80), pase mensual 100/día,
  7-Day Sign-In 20/semana y compensación de mantenimiento 400 por versión (avisos de la 6.4 y 6.5). Sin cifras publicadas de Activity Missions ni Crews.
- El CDN de Fandom (static.wikia.nocookie.net) responde 403 a Node: las imágenes se comprueban en el navegador, donde cargan.

**Calculadora (los dos)**: `PARTIAL_PULL_APIS` de `src/logic.ts` (suma las tiradas de los eventos pendientes). El objetivo por defecto (`Planner.tsx`) prefiere
ahora los banners principales a los secundarios y, si los vigentes son todos de tienda sin fin (cajas de Duel Links), el más reciente.

## Endfield: respaldo con los avisos oficiales de Gryphline (9 dic 2026)

- **Caso**: la API de wiki.gg cayó (`api.php` daba 502 o no respondía en 30–60 s, también desde el PC y en Brave: página de Cloudflare con
  "Host: Error"). La portada de la wiki seguía cargando porque salía de la caché de Cloudflare (`CF-Cache-Status: HIT`). Endfield dependía
  solo de la wiki (gachafocus apagado) y se quedaba con la copia anterior.
- **Fuente** (`src/sources/gryphline.ts`): la web oficial (endfield.gryphline.com, robots.txt `Allow: /`) pide sus avisos a una API JSON sin claves,
  `web-news.gryphline.com/api/bulletin` (lista, máx. 20, `tabs[]=notices`) y `/api/bulletin/<cid>` (el aviso, HTML en `data.data`). Se usan **2
  peticiones por ciclo**: la lista y las "Version Update Notes" de la versión en curso, que traen todos los banners de operador y de arma de la
  versión y todos sus eventos con hora de servidor de América/Europa (UTC‑5). Proxy: fuente `gryphline` (3 h de caché, 3 s entre peticiones).
- **Lo que no se inventa**: los banners de arma que "terminan tras 3 Chartered Headhunting" y lo que solo da inicio quedan fuera. Lo que acaba
  "Before version update and maintenance" (o "Throughout the version") lleva un fin estimado (`≈`): inicio de la versión + `patchCycleDays` − 6 h.
- **Sin duplicados**: la wiki manda (`withEndfieldNews` en `src/sources/index.ts`): de lo oficial solo entra lo que ella no tenga. Mismo elemento
  = mismo tipo (banner o no), periodos que se solapan y, en banners, el mismo destacado; en lo demás, nombre igual, contenido o casi igual
  (`similar`: "Workers' Guards: Roll Call" / "Workers' Guard: Roll Call"). No se exige el mismo fin: "Monumental Revelation: Tyranny" acaba el
  9 dic en la wiki (fase) y el 23 dic en el aviso (evento). Los banners oficiales se titulan como los de la wiki (el destacado; el arma sin su tipo).
- **`carryOver` (src/collector.ts) ahora también**: reconoce como el mismo evento uno de nombre casi igual o de periodo solapado (antes solo
  "uno contiene al otro" y fin a ±2 días: con la wiki caída se habría arrastrado el de la wiki junto al oficial); completa lo nuevo con lo que la
  copia anterior (de menos de 24 h) ya sabía del mismo evento (imagen, recompensas, retratos, horas de Asia, descripción y, si lo nuevo es
  estimado, las fechas exactas); y conserva las versiones de la copia anterior si el ciclo no trae ninguna (`patchesSeen`, hasta 3 días).
- Probado con la wiki caída (collect real + `carryOver` contra la copia anterior) y simulando la wiki viva (la copia anterior + las notas): sin
  duplicados; con la wiki viva solo se añade "Sanity Supply" (2 tandas), que la wiki no lista.

## Revisión de los juegos débiles (9 dic 2026)

Con las copias del PC del 9 dic (vigentes por juego) se buscaron los huecos reales, no los recuentos bajos propios del juego (PJSK: un evento
cada ~9 días; Master Duel: packs).
- **The Seven Deadly Sins: Origin (6 → 17)**: los avisos de la 2.5 cambiaron de formato y el lector se saltaba todos los banners:
  - Periodo «After the December 9 Maintenance - **Before** the December 30 Maintenance»: la raya solo se partía ante una fecha, "Until" o "After".
    `span`/`point` (sevendso.ts) aceptan "Before" como "Until" (el inicio del mantenimiento).
  - Mantenimiento «December 9 (Wed) 01:00 - 10:00 (9 hours)», sin "(UTC)": `maintOf` lo exigía y sin él no había hora real ni versión 2.5.
    Ahora el fin es la última hora de la línea. Resultado: Seranox, Escanor y Merlin (con sus aspectos), la prueba, la temporada 9 y su jefe,
    desde las 10:00 UTC exactas; la 2.5 y la 3.0 estimada. Sin códigos: la 2.5 no trae tabla y los de la 2.4 caducaron el 8 dic.
- **Duet Night Abyss (0 → 2 banners)**: Game8 pasó a «Start Date December 1, 2026 End Date January 11, 2027» y «available from … until …»;
  `banners` (dna.ts) solo buscaba "released on"/"Release Date". Los aspectos destacados se leen de las celdas de la tabla "… Skin Drops"
  (en el texto salían pegados: «The Absolver Promise of Veiled Ocean»); el dueño del aspecto, de «features the X exclusive Y skin».
- **Path to Nowhere (1)**: cambió de versión el 8 dic con wiki.gg caída; la web oficial aún no ha publicado el aviso (el último, del 10 nov).
  El banner nuevo llegó por Discord. Se completa solo cuando vuelva cualquiera de los dos.
- **Epic Seven (1 banner)**: correcto. bannerhistory.app solo tiene el limitado vigente (Cecilia, hasta el 17 dic).
- **Sin fuente nueva**:
  - BLEACH: anigacha.com (robots.txt `Allow: /`) tiene artículos con las fechas de cada evento (aniversario: 20 nov 05:00 – 16 dic 04:59:59
    UTC-2), pero no un calendario: cada actualización es una página nueva y sus fichas de personaje no fechan el banner.
  - Onmyoji: su Steam (app 551170) no publica desde 2024. Sigue la wiki de Fandom.
  - Sword Master Story: solo la ficha de Google Play (actualizada el 2 dic), sin fechas.
- La caída de wiki.gg del 9 dic también tocó a PtN, Limbus, Arknights, SoC y GFL2 (el log lo deja como "una fuente no respondió"): todos
  conservaron lo anterior con `carryOver`; Arknights tiene además los avisos oficiales.

### Búsqueda exhaustiva de lo que faltaba (9 dic 2026, segunda parte)

- **Onmyoji: banner del shikigami nuevo (nuevo)**. "Events/Global" se editó por última vez el 27 nov y no tenía la convocatoria de **Sakuya**
  (salida global el 9 dic). La wiki sí estaba al día en otras páginas: "Template:Home/New" (los shikigami nuevos: «New SSR Sakuya!») y la ficha de
  cada uno (`|release = … *December 9th, 2026<sup>TW/JP/GL</sup>`). `newShikigami` (onmyoji.ts) crea "Memory Scrolls <nombre>" desde esa fecha con
  el fin estimado a 3 semanas (`SCROLL_DAYS`, como Iwanaga Hime: 11 nov – 1 dic), solo si la tabla no tiene ya una convocatoria suya solapada.
  Las páginas "<nombre>'s Memory Scrolls" tienen la fecha global en "N/A" hasta que alguien la rellena. 2 consultas más por ciclo.
  Descartado: "Updates/Global" (solo enlaces a Facebook, parada desde abril), en.onmyojigame.com (sin noticias desde 2020) y Steam (desde 2024).
- **BLEACH, sin fuente nueva** (buscado en inglés, japonés y chino):
  - La versión china (《境·界 刀鸣》, avisos oficiales copiados en 17173/TapTap) trae banners, eventos y recompensas con fecha, y el aniversario
    coincide con el global (20 nov 05:00 – 16 dic 04:59:59, Ichigo Full Hollowfication el 25 nov). **Pero el orden de personajes no**: Candice salió
    el 15 jul en global (gacha.gg) y el 23 sep en China. No vale para el global.
  - gacha.gg (/bleach-soul-resonance/banners) tiene el historial global, pero va atrasado (última actualización 28 oct; sin Ichigo FH).
  - bleachsoulresonance.wiki.gg: desafío de Cloudflare (403 también en el navegador durante la caída de wiki.gg); según el buscador, sin
    cambios desde enero de 2026.
  - anigacha.com: solo un artículo por evento grande (aniversario), no una serie regular.
  - X: el endpoint público de incrustación (syndication.twitter.com/srv/timeline-profile) devuelve tuits de 2023: no sirve.
  - Discord oficial EU&NA (1420365880218488834): el canal `bleach` ya sigue #game-news y #codes. Lo que falta sigue siendo del dueño: reenviar al
    canal los tuits de @BleachSRgame (como el "News Feed" de Stella Sora y Trickcal).
- **Sword Master Story, sin fuente nueva**: prensa coreana solo hasta el 4.º aniversario (dic 2024); el CDN de notas (swordmaster-cdn.supermembers.net)
  no tiene índice (403 o vacío en /next/, /next/notice/, /next/update_note/); Discord oficial (discord.gg/XhMYdjv) = canal `swordmaster`, ya seguido.
- **RE Survival Unit**: sin cambios; su calendario es por mundo (ver 20 nov 2026).

## Cookie Run: Kingdom (añadido el 10 dic 2026)

`crk`, `src/sources/crk.ts`. Devsisters; global, un servidor (GMT+9). Una actualización grande cada 4 semanas (miércoles) y otra de mitad de ciclo a
las 2 semanas. Sin fuentes nuevas en el proxy: se amplió la regla `cookierun-wiki` (la de OvenBreak) y la de `pocketgamer`.
- **Cookie Run Wiki** (robots.txt `Allow: /` para los robots que no son de IA), 3–9 páginas por ciclo, 12 h de caché:
  - `/w/List_of_Updates_(Kingdom)/<año>` (y la del año anterior en enero): nombre, imagen de título, «Release Date», número de versión (el de sus
    notas, «7.11»), Galletas nuevas con su retrato (`Crk_head_*.png`) y los eventos nuevos de la actualización y de la de mitad de ciclo.
  - `/w/Gacha_(Kingdom)`, «Featured Banners → Global»: cada banner vigente con su **fin exacto en UTC** (contador «December 30, 2026 12:00:00 AM
    UTC») y sus destacados (retrato y rareza; los «Selectable» de la Super Epic Party no cuentan). El gacha legendario de la actualización trae
    también el icono de su moneda de evento. Los banners de trajes van como secundarios. La sección «冲呀！饼干人：王国» (China) no se lee.
  - Páginas de los eventos de la actualización en curso (artículos sueltos: la regla admite `/w/<página>` sin espacio de nombres ni subpáginas;
    como mucho 6 por ciclo, primero los de mitad de ciclo): «It ran from November 18th to December 16th, 2026» y las recompensas de sus tablas
    (icono `crobIcon` con nombre y cantidad; se saltan las secciones de paquetes, tienda, gacha y probabilidades).
- **Horas**: la wiki da solo días para eventos y versiones. Lo que sí tiene hora (los banners de la actualización, «Featured Cookie» hasta el 15 dic
  21:00 UTC; el contador de la portada de la wiki para la siguiente versión) cambia a las **06:00 GMT+9** (21:00 UTC de la víspera), y los eventos
  duran 28 días justos: inicios y fines con esa hora y `precision: 'approx'`. Los fines de los banners son exactos; su inicio es el de la
  actualización en curso (aproximado).
- **Versiones**: la siguiente, estimada a las 4 semanas de la última (todas las de 2026 lo cumplen: 7.12 el 16 dic 06:00 GMT+9).
- **Lo próximo**: si la wiki ya añade la actualización siguiente a la lista (con fecha o «TBA»), sus Galletas nuevas salen como banner
  `precision: 'estimated'` desde esa fecha (o la de la versión estimada). Hoy (10 dic) no hay ninguna anunciada: el aviso oficial del 2 dic y el
  hub oficial (hub.cookierun-kingdom.com, avisos de actualización solo con días GMT+9) no adelantan la 7.12.
- **Códigos**: PocketGamer (`/cookie-run-kingdom/codes/`).
- **Tiradas** (`RULES`): Crystals 300 (Cookie Gacha), Magic/Special Cookie Cutter 1 y la moneda del gacha legendario de la actualización (cada vez
  con otro nombre: Clarion of the First Times, Light of Resolution…), 100 por tirada; `crk.ts` la reconoce por el icono del banner y la cuenta
  como «Legendary Gacha Token». Calculadora (`ECON`/`ODDS`): Crystal, 300 por tirada; pity 250 (copia garantizada de la Galleta legendaria cada
  250 tiradas) y 0,3006 % por tirada de la Galleta (tabla de «Clarion of the First Gacha»). El objetivo por defecto es el gacha legendario:
  `bannersOf` (pullPlan.ts) ordena ahora los banners que empiezan a la vez por la rareza del destacado.
- **Sin fuente** (comprobado el 10 dic 2026):
  - **Desafíos**: las temporadas de Kingdom Arena (28 días), Trials of the Nether Realm, Guild Battle y Super Mayhem no tienen calendario al día
    (la página de Nether Realm se paró en agosto; la de Arena no fecha las temporadas recientes) y los avisos oficiales solo fechan algunas.
  - **Ingresos fijos** de Cristales (diarias, Arena, pase): sin cifras publicadas.
  - **Arte de banner**: la wiki no guarda imagen por banner; se usa la imagen de título de la actualización.
  - Iconos: todos encontrados (`node scripts/check-icons.mjs`, 10 dic 2026).

## Heaven Burns Red (añadido el 10 dic 2026)

`hbr`, `src/sources/hbr.ts`. WFS / Key; servidor global en inglés de Yostar desde el 15 nov 2024, **UTC-7** (horas de sus avisos y de la wiki).
Fuente nueva en el proxy: `hbr` (12 h de caché, 3 s entre peticiones a heavenburnsred.yo-star.com).
- **Web oficial** (heavenburnsred.yo-star.com; sin robots.txt: la ruta devuelve la app; es de Yostar, como Azur Lane, y entra por la decisión del dueño del 25 nov 2026 sobre webs oficiales: consulta mínima y caché larga): **no tiene noticias**
  (portada, historia, personajes, fankit; su `/api/resource/banner` solo da un vídeo de 2024). Lo que publica son **micrositios de campaña**
  enlazados desde la portada (hoy `/2ndanniversary`). Cada micrositio es una app cuyo script (en `webusstatic.yo-star.com/heaven-burns-red/<proyecto>/
  prod/assets/index-*.js`) trae cada apartado como objeto (`{id, category, image, alt, period, copy:{titleLines, sections:[{paragraphs}]}, note}`).
  Se leen periodo («11/27/2026 post maintenance ~ 12/24/2026 23:59 (UTC-7)»), título, imagen, destacados («SS <Resonance> Admiral Memoria
  [A Promise Beyond Dawn] Nanami Nanase») y recompensas («Earn up to 1,000 Quartz», «obtain the Memoria S [Bound by Love] Satomi Kura»).
  «post maintenance» no da hora: inicio a las 00:00 UTC-7 de ese día, «≈». Lo que no tiene fin (Anachrony EX, Orb Bosses IV: contenido permanente) no entra.
  Peticiones por ciclo: portada + `main-*.js` + `Home-*.js` (donde está el enlace a la campaña) + página y script de cada campaña (máx. 3) = 5.
  Hoy da 9 elementos: el evento de historia «Communication Breakdown», el banner de Nanami Nanase, el del concurso de popularidad (18–31 dic; sus
  7 Memorias aún sin anunciar), bingo, 10 tiradas gratis diarias, login del aniversario y el pack de la tienda (menor).
- **X** (@hbr_official_en): los avisos de cada semana («Score Challenge #58 Preview 📅 Event Duration: 12/11 0:00 ~ 12/24 23:59 (UTC-7)», logins,
  banners). X no se puede leer desde el servidor. Mientras no haya canal de Discord, los avisos que la campaña no trae van a mano en `SEEDS`
  (hbr.ts; cada uno se apaga solo al acabar). **El tuit manda sobre la campaña**: el banner de Saki Tezuka sale en la web del 18 al 31 dic (script del
  24 nov) y en el tuit del 4 dic del 11 dic al 7 ene; se usa el tuit (`replaces: 'tezuka'`), con el arte del apartado de la web.
- **Discord**: pendiente de que el dueño siga el canal oficial (canal `hbr`, ver `docs/discord-bot.md`). El lector de avisos (`parseNotices`) ya lee
  bien las fechas de los tuits de HBR (probado con tres reales); `hbrPolish` (index.ts) pone nombre y destacado a los banners de tuit («2nd Anniversary
  Special Memoria [Hope's Dawn]Saki Tezuka, arriving…» → «Saki Tezuka [Hope's Dawn]») y deja uno si el mismo banner llega por dos lados.
  Score Challenge y Seraph Encounter Drill pasan a rotatorio (`RECURRING_MODES`).
- **Wiki** (heavenburnsred.fandom.com): sigue el contenido de JP y no registra eventos ni banners de global (la última edición de eventos es de
  oct 2026). Sí sirve para **iconos**: retratos «<Nombre> Icon.png» («Nanami Icon.png»; algunos por el apellido, «Asakura Icon.png»; `ICON_FILES`),
  «Quartz.png», «Regular_Recruitment_Ticket.png», «S-or-Above_Guaranteed_Recruitment_Ticket.png».
- **Tiradas y calculadora**: 300 Quartz por tirada (`RULES`; los billetes Regular / S-or-Above sacan del grupo estándar y no cuentan). `ODDS`:
  solo la garantía, **150 puntos de canje** (1 por tirada; Yostar lo bajó de los 200 de JP: RPG Site, «Localization Adjustments», nov 2024); los
  puntos se pierden al acabar el banner. La tasa del destacado no se publica fuera del juego. `hbr` entra en `PARTIAL_PULL_APIS` (logic.ts): el
  Quartz de los eventos cuenta en «Tiradas».
- **Sin fuente** (comprobado el 10 dic 2026):
  - **Códigos**: no hay lista para HBR EN (PocketGamer redirige a la portada del juego, game.guide y mobilematters dan 404, la wiki no tiene
    página; BlueStacks: «no active codes» desde 2024). Si Yostar publica alguno, llegará por Discord.
  - **Lo próximo sin fecha**: global no anuncia sus banners hasta una semana antes (va ~1 año por detrás de JP, pero con otro orden y banners propios).
  - **Score Challenge**: unas dos semanas cada uno pero sin ciclo fijo (#58 el 11 dic, 2 años después del lanzamiento): solo por aviso.
  - **Ingresos fijos** de Quartz (misiones diarias/semanales, Score Challenge): ninguna guía en inglés da cifras; van como campos a rellenar.
  - Iconos: falta «SS Memoria Selection Ticket» (la wiki solo tiene «SS Memoria Premium Coupon», que es otro objeto). Gachatracker.app tiene
    historial de banners de global pero está parado desde el 1 oct 2026 y su API está cerrada en robots.txt.

## Silver Palace (añadido el 15 dic 2026)

Elementa; lanzamiento mundial el 14 dic 2026 a las 11:00 UTC+8 (PC, PS5, iOS, Android). Fuente: `src/sources/silverpalace.ts`, fuente `silverpalace` del proxy.

- **Eventos y banners**: la API JSON de la web oficial que usa su propia sección de noticias (robots.txt `Disallow:` vacío):
  `/server/index.php/home/news_list?lang=en-us&page=1|2&size=10` y `/server/index.php/home/news_detail?lang=en-us&id=N`. Del detalle se lee
  "◇ Event Duration" ("From server launch until 2027/01/04 11:59:59 (server time)", "From the Version 1.0 update until … (UTC+8)",
  "Gifting Period: From Dec 15, 2026, at 10:00 (Server Time) until version update maintenance begins"), "◇ Rate-Up Characters/Motives"
  (destacados con rareza) y las recompensas. Como mucho 2 listas + 8 detalles por ciclo, caché de 6 h, 3 s entre peticiones.
  Limited-Time Repertoire = banner de personaje; Limited-Time Monologue = banner de Motive (el "arma"). Packs, "Starlight Gleaning" (sorteo de
  pago) y pase ("Truthfinder's Warrant"): eventos sin recompensas contadas (los dos primeros, menores).
- **Lo próximo**: el aviso "Version Calendar" (12 dic 2026) son dos imágenes. Lo que traen va a mano en `SEEDS`: banners de Red Rose
  ("The Rose Upon the Rood of Blood" + Motive "Wars of the Roses", 4 ene) y de Bunsen con la 1.1 "Of Bygone Dreams and First Snow"
  ("Twilight Morningstar" + "Neither Longing nor Belonging", 25 ene, fin estimado), eventos (Opening Sign In, Handbook to Short Jaunts, Daily
  Procurement, A Night in Full Bloom, Anipop's Adventures…) y las fases de **Brainstorm** (desafío, cada dos semanas). Cada uno desaparece solo
  cuando sale su aviso oficial (mismo nombre, o banner con el mismo destacado a ±2 días). Al salir el calendario de la 1.1, actualizar `SEEDS` y `SP_VERSIONS`.
- **Servidores**: cuatro (América, Asia, Europa, HK/MO/TW; FAQ oficial). "(server time)" se guarda en hora de Asia (UTC+8) y se desplaza;
  "(UTC+8)" es el mismo instante en todos. Ningún aviso oficial (inglés, japonés, coreano, chino, alemán, francés, español) da la zona de América
  ni de Europa: Europa UTC+1 la leyó en el juego tooltip.gg; América UTC-5 es la que dan todas las guías, sin confirmar en el juego.
- **Horas exactas confirmadas**: banners actuales hasta el 4 ene 11:59:59 (hora del servidor); mantenimiento de la 1.1 desde el 25 ene 06:00 UTC+8
  ("05:59:59 (UTC+8)", "06:59:59 (KST/JST)" en los avisos); banners de Red Rose del 4 ene 12:00 (servidor) al 25 ene 05:59 UTC+8 (guías; su Motive 5★,
  "The Bloodbath Mystery"). Sin hora: el fin de los banners de la 1.1 y los eventos del calendario (estimados).
- **Códigos**: game.guide (`/silver-palace-codes`) y, de respaldo, Game8 (`archives/642430`). Sin página en PocketGamer. Se canjean en la web oficial.
- **Retratos**: wiki de Fandom, "<Nombre> (Character Avatar).png" (`ICON_FILES`). Bunsen aún sin archivo: la imagen de su página.
- **Iconos de objetos**: los de la lista de códigos de Game8 (`SP_ICONS`). Sin icono en ninguna fuente (15 dic 2026): **Judgement Shot**,
  **Deduction Shot** y los **Motives** (ni la wiki ni Game8 los tienen); el Motive 5★ de un banner oficial usa la portada de su aviso.
- **Calculadora**: 160 Reactor Crystals por tirada, Judgement Shot = 1; 0,8 % de 5★ con 50/50 (0,4 % el limitado), limitado seguro en 100 y la
  cuenta pasa de banner (avisos oficiales de cada banner y Game8 "Gacha System Explained").
- **Sin leer**: Discord oficial (discord.gg/jgKn2T9jFW; canal `silverpalace` pendiente en `DISCORD_CHANNELS`) y X (@SilverPalace_EN).
- Quitado de "Próximos gachas" (`src/upcoming.ts`): ya está en el catálogo.

## Recompensas de Twitch, directos y códigos (15 dic 2026)

Pedido de una usuaria: avisar de las recompensas de Twitch (drops) y seguir los códigos que salen en los directos. Lo que se hizo y lo que no:

- **Twitch y directos: sin fuente permitida, no se añaden.** La API de Twitch (Helix) pide una aplicación registrada con su clave y token,
  y los drops ("Drops Inventory", campañas por juego) solo se ven con la sesión del usuario; la web de Twitch es una aplicación de JavaScript
  sin HTML que leer y sus condiciones prohíben el scraping. YouTube igual (API con clave y cuota). Meter una clave del servidor o consultarlo
  desde el navegador rompe las reglas de este documento (todo por `/proxy`, sin claves en el navegador, sin peticiones "por visita").
  Los códigos que se dan en los directos (los "Special Program" de HoYoverse y similares) **ya llegan** por las listas de códigos de siempre
  (`src/sources/codes.ts`, ennead para HoYoverse) en cuanto las wikis o guías los publican, normalmente el mismo día.
- **Cómo se cubre:** con los **temporizadores propios** (`src/timers.ts`, `src/TimersPanel.tsx`, en "Mis gachas"): el usuario apunta él mismo
  el directo o la campaña de drops (una vez, o repetido), y le llega el aviso a la hora. Todo queda en su navegador; no hay ninguna fuente nueva.
- **Códigos (sin fuentes nuevas):** se pueden marcar como usados a mano (✓, también deshacerlo), los que caducan en menos de 3 días llevan
  "Caduca en…" y un ⌛ en el chip de la tarjeta, y los avisos (notify.ts) avisan de un código nuevo y de uno sin usar que está por caducar
  (con la misma antelación que los eventos). Usa lo que ya se descargaba (`codeSeen`, el «Until …» de cada código).
- **Eventos que distorsionan las tiradas** (sorteos, invitaciones, "New Federation Encounters" de WuWa): `autoSkip` en `src/sources/pulls.ts`
  los marca por el título (o, si invitan a amigos o a jugadores que vuelven, por la descripción) y quedan "Omitido": fuera de "tiradas antes de
  que acabe" y de la calculadora, a la vista en Tiradas → "Omitidos" con su botón "Contar". El usuario puede omitir cualquier otro (`AppState.skipped`).

## Eventos repetidos y recompensas contadas varias veces (17 dic 2026)

Revisadas las copias de los 63 juegos a raíz de "Act or Die (Rerun)" de Arknights, que salía dos veces.

- **Arknights** (`imivi.ts`): los eventos de imivi se emparejaban solo por fecha (±2 días). Ahora también por título (mismo nombre, ambos reposición o
  ninguno, a menos de 45 días); valen las fechas de la wiki. El banner que solo trae imivi se conserva con el inicio de la wiki. Si la wiki da
  recompensas pero ninguna de tiradas (Ato), se suman las de imivi.
- **GFL2 y Reverse: 1999** (`carryOver`, collector.ts): las partes de un mismo evento ("Iliad", "Iliad - Part 2"; "… I", "… II") heredaban de la copia
  anterior la recompensa de otra parte. Ahora la lleva una sola. Iliad: 42 tiradas → 14; login de la 4.0 de R:1999: 60 → 20 (el aviso dice "x20 in total").
- **Trickcal y Daphne** (`dedupeEvents`): mismo título exacto en dos avisos con hasta 1 día de diferencia en inicio y fin = un solo evento.
- **PMEX** ("Super Sparring No. 26", "The Hottest Present 2026" de Serebii) y **Persona 5X** ("New battle mode: Harmonious Gallery" / "Harmonious Gallery
  Event"): se comparan sin número, año ni rótulo.
