# Skins del sitio (prototipo, 9 nov 2026)

Botón con un pincel en la cabecera, al lado del idioma: "Original" o una skin de gacha que cambia **todo** el aspecto
(cabecera, pestañas, botones, filtros, paneles, línea de tiempo, ventana del evento, tipografía, fondo y cursor).

- `skins.ts`: lista de skins (`SKINS`), guardado (`localStorage`, clave `whengacha:skin`) y `data-skin` en `<html>`.
- `SkinPicker.tsx` + `skins.css`: el botón y su menú.
- `SupporterBadge.tsx`: insignia dorada **"Premium"** junto al nombre de la web, solo con el desbloqueo de apoyo (mismo estado que las skins).
  En `App.tsx` va dentro de `.brand`, marcada con `{/* skins */}`.
- `wuwa.css` (2.ª versión, 10 nov 2026): la skin **Wuthering Waves**. Solo aplica con `<html data-skin="wuwa">`. La 1.ª era carbón y
  dorado con las piezas negras de la interfaz antigua; esta sigue la interfaz ACTUAL del juego (capturas del dueño: "Upgraded", formación
  de equipo, Cadena de Resonancia): fondo de noche azul petróleo con niebla dibujado en CSS (estrellas tenues, rombos fantasma y la línea
  de horizonte con brillo), paneles de pizarra translúcida con borde blanco fino, texto blanco y el dorado pálido solo en destellos
  (estrella de cuatro puntas con halo en títulos, pestaña activa, "hoy", eventos en curso y pie), títulos con separador punteado,
  cápsulas de cristal como botones (el principal sigue siendo `ui/btn-main.png`), chip activo blanco con texto oscuro, lo seleccionado
  con contorno blanco, barras de pizarra con el canto de su tipo (banner dorado, evento agua, desafío blanco) y retratos de destacados en
  **arco** como los huecos del equipo. El nombre "WhenGacha" va sin mayúsculas (se confundía con las pestañas). Ya no usa `ui/btn.png`,
  `chip*.png`, `row.png`, `title.png`, `emblem.png` ni `star.png` (se dejan en `public/` por si se vuelve atrás).
- `genshin.css` (prueba): la skin **Genshin Impact**, con el estilo de los menús del juego (barras pizarra, paneles y filas crema con texto
  gris azulado, tarjetas tipo objeto con fondo naranja y franja crema, contadores arena, botón principal amarillo). Fondo animado propio en
  CSS (motas de luz y brillo), sin vídeo. `public/skins/genshin/`: cursor, destello y fondo de ranura, de la carpeta de Drive "UI Assets" que
  aportó el dueño; sin arte de personajes. `bg.webp`: el fondo de los menús del juego (Backgrounds de skowt.cc, asset oficial
  "Non-commercial fan use only"; añadido el 10 nov 2026 por decisión del dueño), oscurecido bajo el brillo y las motas.
- `zzz.css` (prueba, 10 nov 2026): la skin **Zenless Zone Zero**, con el estilo "callejero" de los menús del juego (capturas del dueño):
  paneles negros con borde gris grueso, pestañas en cápsula con la activa amarilla y el borde inclinado, etiquetas oscuras con el texto
  de color (como INQUIRY / POST / INTEL), títulos blancos muy gruesos (".TÍTULO" fuera de los paneles, "- TÍTULO -" dentro), franjas
  diagonales amarillas en el fondo y el amarillo del juego **#FFDD00** (muestreado de sus imágenes).
  - **Fuente**: la del juego, 印品鸿蒙体 (inpin hongmengti, © 上海萌言文化创意有限公司 / 印品字库; de pago para uso comercial), con el
    archivo que aportó el dueño (10 nov 2026). `public/skins/zzz/zzz-font.woff2` es un recorte solo latino (8,9 KB; el original pesa 1,9 MB):
    en el original las tildes, la ñ, «…», «→» y «≈» tienen ancho completo como un carácter chino y se veían separadas («L í nea»), así que
    el recorte les pone el ancho de su letra base. Se regenera con `scripts/skin-font.py` (necesita `pip install fonttools brotli`).
    El chino y lo que no cubre caen en Rubik (Google Fonts). En móvil, la fuente es más ancha: hay un bloque `@media` al final de `zzz.css`.
  - `public/skins/zzz/`: `scene.webp` = viñeta de cómic Scene OVA00_03_03_01 de skowt.cc (fondo, oscurecida) y `live.webp` = IconEmoji01
    (carita en los eventos en curso), assets oficiales marcados "Non-commercial fan use only" (derechos de miHoYo); el dueño decidió usarlos.
    `cursor.png` (32 px) y `cursor@2x.png` (64 px) = el cursor del juego, recortado del `.cur` que aportó el dueño (traía 3×3 copias sobre fondo de cuadros: se tomó una, sin fondo y con contorno oscuro). Punta en (2, 2).
  - Las pegatinas chibi se probaron y se quitaron (no gustaron).
- `hsr.css` (3.ª versión, 10 nov 2026): la skin **Honkai: Star Rail**. La anterior (carbón y dorado) se parecía demasiado a WuWa; esta
  usa la paleta del arte del juego (índigo y violeta, lavanda y celeste de acento, dorado solo para lo destacado) y el motivo de la **vía**:
  galaxia dibujada en CSS como fondo (nebulosas + estrellas que titilan), paneles de cristal esmerilado azulado con marcas de esquina
  (en un `::after`, para no confundir a `skin-contrast.js`), títulos con estrella + vía hasta un nodo, filas como estaciones (punto a la
  izquierda), botón principal crema y dorado con anillo interior, pestaña activa con estrella dorada sobre una vía corta, barras de la
  línea de tiempo índigo con el color del tipo, y fichas de destacados con fondo de rareza dorado, haz diagonal y franja azul noche.
  `public/skins/hsr/`: `star.webp` (Star of Honor), asset oficial de skowt.cc (`bg.webp`, de 1024×442, ya no se usa y se borró)
  marcados "Non-commercial fan use only" (el dueño decidió usarlos); `cursor.png` = el cursor del juego, convertido del `.cur` que aportó el dueño (punta en 4, 4).
  Fuente: la del juego en inglés es **DIN Next** (Monotype, de pago): se usa si el visitante la tiene instalada; si no, **Barlow** (OFL).
- `nikke.css` (prueba, 10 nov 2026, rehecha con capturas del juego: Squad, Outpost Defense, Nikkepedia, Reset Level, lobby): la skin
  **NIKKE**. Paneles y ventanas **claros** (gris muy claro / blanco, texto casi negro) sobre el fondo oscuro; cabeceras en degradado
  azul con el título en blanco ("Outpost Defense": cabecera de cada juego, ventana de apoyo, y el arte del evento se funde en azul bajo
  su título); títulos "| STAGE CLEAR COUNT" (mayúsculas con barra azul); botón principal azul lleno ("Claim") y secundario blanco con
  borde azul ("Wipe Out"); chips oscuros cuadrados con el activo en azul ("ALL / I / II / III"); fichas de destacados y retratos como
  las de Squad (marco azul, franja oscura con el nombre). Azules: `#1aa3f0` para adornos, `#0b72c4` y `#075aa0` donde va texto (≥ 4.5:1).
  Dentro de los paneles claros se redefinen `--text/--muted/--warn/--good/--bad`; las tarjetas de banner (`.bcard`, texto sobre el arte)
  los vuelven a poner claros con clase doble (la regla de paneles incluye `.plist li` y pesa más).
  - **Botones como los del juego** (rehechos el 10 nov 2026; antes eran paneles de cristal que giraban todos y se veían raros):
    pestañas (2.ª versión, 11 nov 2026; la 1.ª, en abanico 3D sobre negro, al dueño le pareció fea) como las de los menús del juego
    ("Reward / Mission" del pase): tira gris clara (`#e3e7eb`, texto `#3d4650`) con una línea azul debajo y la esquina superior derecha
    cortada; la activa, rellena de azul (`#0f77c2` → `#0b67ab`) con trama de puntos (en `::after`, para no aclarar el fondo del texto),
    texto blanco en negrita y su propia esquina cortada; retratos en cuadrado con esquinas cortadas, como las fichas. Botones de la barra = oscuros translúcidos con borde fino (los de
    recursos, correo y menú); Filtros y "Ver todos" = como "CAMPAIGN"; en las ventanas, planos: "Claim" en azul lleno (`#0f77c2`, el azul
    más claro que llega a 4.5:1 con texto blanco; el del juego, `#1fa3f2`, se queda en 2.8:1) y "Wipe Out" blanco con borde azul fino.
    Chips como "I / II / III": gris oscuro, el activo azul.
  - La **línea de tiempo** tiene el marco OSCURO y un poco transparente (62 %, para que se vea el live wallpaper detrás; con el marco claro se veía demasiado blanca) y los eventos como filas blancas; los
    paneles van en gris claro (`#e2e7ed`) con bordes más marcados para que contrasten con las tarjetas blancas.
  - **Fuente**: la del juego, **Futura Condensed Bold** (© Adobe 1987, marca de Neufville; licencia comercial), el `.otf` que aportó el
    dueño, pasado a `public/skins/nikke/nikke-font.woff2` sin recortar (12 KB, ya es solo latina). Lo que no cubre cae en Saira Semi Condensed.
    Sus contornos son CFF sin hinting y en Windows se ven borrosos a tamaño pequeño: desde el 10 nov 2026 va solo en títulos, pestañas,
    cabeceras y cifras; el resto del texto, en Saira Semi Condensed.
  - `public/skins/nikke/` (web oficial nikke-en.com, página Art, © SHIFT UP / Proxima Beta; el dueño decidió usarlos): `bg.webp` /
    `bg-m.webp` = wallpaper "KEEP OUT" (fondo fijo, versión de 960 px en móvil); `live-<n>.mp4` + `live-<n>.webp` = **siete live
    wallpapers** (Sin Editor, Coins in Rush, Phantom Thief vs Detective, Enter Heaven, Absolute, Unbreakable Sphere, Arcane Archive),
    sacados de sus .zip oficiales y pasados a 960 px, 24 fps, sin audio (20–25 MB → 0,2–1,2 MB cada uno; con el ffmpeg de `pip install
    imageio-ffmpeg`). Cada visita a la línea de tiempo muestra el siguiente (se recuerda en `whengacha:live:nikke`; ver `LiveWallpaper.tsx`).
    En desarrollo, el StrictMode de React avanza dos de golpe; en producción, uno.
  - **Retratos de NIKKE** del zip `goddess-of-victory-nikke-icons` que aportó el dueño (149 iconos `si-cXXX` del juego, los cuadrados
    de Squad): uno en cada pestaña con marco azul (`nav-timeline` = `si-c010`, Rapi; `nav-mine` = `si-c012`; `nav-patches` = `si-c013`)
    y el de Rapi junto al título de la ventana de apoyo. El zip solo trae retratos, no piezas de la interfaz.
  - Sin cursor propio (no hay archivo del juego). No se encontró ningún repo con la interfaz extraída del juego.
- `uma.css` (prueba, 10 nov 2026, ajustada con capturas del juego: Menu, Star Unlock, Training): la skin **Umamusume**. Tema **claro**
  con el fondo lila facetado del juego; paneles blancos redondeados con borde lila. Botones = rectángulos blancos con el "labio" gris de
  abajo y texto marrón (Inventory, Profile); principal verde y apoyo rosa con texto blanco; etiquetas de sección ("Trainer", "Other") =
  barra verde con el final en diagonal; cabeceras ("Menu", Parches, ventana de apoyo, menú de skins) = barra verde con texto blanco; lo
  urgente en cápsula rosa ("Closing in 5d"); × roja redonda del juego. El lima (`#7ecc08`) y el rosa (`#ff6194`) del juego no llegan a 4.5:1
  con texto blanco (en el juego lo salva un contorno): donde hay texto, el degradado empieza más oscuro (`#3b8200`, `#c8336c`).
  - **Pestañas como la barra inferior del juego**: baldosa blanca con labio, con la chica de cada una asomando por arriba
    (`nav-timeline` = `utx_ico_home_umamusume_03`, `nav-mine` = `utx_ico_home_umamusume_04` (Oguri Cap), `nav-patches` = `utx_ico_menu_28`
    (Tazuna)); la activa con su color (verde, rosa como "Enhance", azul como "Home"). Sincronizar lleva las flechas naranjas
    (`utx_ico_charachange_00`) y "Apoyar el proyecto" el apretón de manos rosa (`utx_ico_shop_103`).
  - `public/skins/uma/`: del zip "Umamusume UI sprites" que aportó el dueño (1631 PNG extraídos del cliente por un tercero, © Cygames;
    el dueño decidió usarlos): `bg.webp` = `vertical_bg_6001_00000`; `btn-rect` = `utx_btn_s_02_sl`; `btn-pink` = `utx_btn_s_04_sl`;
    `chip` = `utx_btn_toggle_00`; `close` = `utx_btn_close_00`; `hdr-fx` = el enrejado de rombos de `utx_frm_dialog_hdr_00` sacado como capa blanca translúcida (va encima del verde de las barras y cabeceras); `panel-bg` = `utx_frm_underwindow_listbase_00` (fondo de las filas) y los
    iconos de arriba. `cursor.png` (32 px) / `cursor@2x.png` (64 px) = el cursor del juego, convertido del `.cur` que aportó el dueño
    (24 bits con máscara AND; Pillow lo abría sin transparencia, así que se leyó a mano). Punta en (10, 6).
  - Sin fondo animado. Fuente: M PLUS Rounded 1c (Google Fonts, OFL); la del juego (FOT-Rodin) es de pago y no se aportó.
    Texto normal en peso 500 (en 700 se empastaba) y títulos de tarjeta con interlineado 1,34 (se cortaban la g y la y).
  - Las tarjetas de banner (`.bcard`) y la cabecera de "Mis gachas" (`.gcard-hero`) llevan el texto sobre el arte: ahí se vuelve a blanco.
- `arknights.css` (3.ª versión, 13 nov 2026): la skin **Arknights**. El dueño la quiere más trabajada que ninguna y que cambie **todo**;
  la 2.ª (paneles claros) se parecía demasiado a NIKKE. Esta usa piezas REALES de la interfaz, de la extracción del cliente que aportó el
  dueño (`D:\descargas\OOT\Nueva carpeta\export_apk`, atlas `UI_HOME` y `UI_COMMON_DIALOG`; el alfa viene en un `_alpha.png` aparte):
  pestañas y botones = baldosas blancas del menú (`tile-small`) con el icono original de cada una de marca de agua (`ic-missions`,
  `ic-squads`, `ic-base`, `ic-recruit`) y un subtítulo en inglés (TIMELINE, SQUADS…); la activa en azul PRTS `#0a72a6`. Paneles = los
  diálogos del juego (`dlg-darkpanel`, cabeceras sobre `dlg-dark`, lo urgente sobre `dlg-red`, esquina `dlg-head` en la ventana del evento);
  logo dentro del anillo de nivel (`ring`), cinta de advertencia (`hazard`, rayas pasadas a blanco: en el atlas son negras), rótulo
  BREAKING NEWS (`news`) en "Termina en las próximas 72 h", emblema triangular de Rhodes Island (`ri-emblem`) en el margen derecho del
  fondo (oculto con menos de 1720 px, porque quedaba tapado por la línea de tiempo) y ficha de operador con `elite.webp` (de Aceship).
  La interfaz no usa arte de personajes (el atlas trae la silueta del Doctor: no se usa); los personajes van en los fondos (abajo).
  - Recortes del atlas: se limpian los restos de las piezas vecinas (componentes que tocan el borde del recorte y son finos o pequeños);
    sin eso salían líneas sueltas junto a los iconos.
  - **Fuentes del juego** (de la misma extracción, recortes solo latinos): Novecento Wide Bold/Medium (`ak-nove-*.woff2`, rótulos) y
    Bender (`ak-bender*.woff2`, cifras y etiquetas). El Bender grueso no trae tildes: su `@font-face` va con `unicode-range` ASCII.
  - **Efecto giroscopio** (`akTilt.ts`): cada botón/baldosa se inclina levemente según dónde esté el ratón sobre él (pone `--ak-tx/--ak-ty`
    en el propio elemento). `--ak-gyro` se declara en los elementos y no en `<html>`: una variable que usa otras se resuelve donde se declara.
    Solo con ratón, pantallas anchas y sin "reducir movimiento".
  - **Trampa**: las cabeceras de cada juego también son `<header class="gsec-head">` (sticky). Las reglas de la cabecera del sitio van
    con `.app > header`; con `header` a secas se volvían `position: relative` y bajaban 76 px encima del arte (pasó en Parches).
  - **Línea de tiempo** (3.ª vez, 13 nov 2026): sigue la lista de misiones del juego (atlas `UI_MISSION_2.0`): placas gris carbón lisas
    con una línea fina de color abajo (banner amarillo, evento azul, rotatorio gris claro) y la esquina inferior derecha apenas cortada;
    el arte del evento muy apagado y solo a la derecha; secciones solo con texto en Bender y un cuadradito del color del tipo; carriles
    lisos con canto blanco fino; rejilla casi invisible. Se descartaron: la textura de diálogo detrás de los juegos, los rótulos en bloque
    de color (destacaban demasiado), la luz que parpadeaba y las rayas animadas. Títulos de barra en Barlow (Novecento los recortaba).
  - Ronda del 13 nov 2026: sin la cinta de advertencia bajo la cabecera, en los títulos ni en el pie (separadores finos); la etiqueta
    "PRTS // RHODES ISLAND" va en el flujo del `h1` (absoluta se metía bajo la primera pestaña); en móvil el anillo dorado se sustituye por
    un borde amarillo en el propio logo (a 54 px fijos quedaba descentrado). Botones = placa clara con esquina cortada y filo oscuro (sombra
    en `filter`, porque `clip-path` recorta `box-shadow`). **Efecto 3D al pasar el ratón**: inclinación hacia el ratón, `scale(1.04)` y
    sombra al lado contrario (`--ak-drop`); también en las barras de la línea de tiempo (giran menos en Y) y en las tarjetas.
  - **Fondos con personajes** (13 nov 2026, el dueño cambió de idea: ahora SÍ lleva arte): 12 vídeos de MoeWalls en `FONDOS.arknights`
    (elegidos por el dueño; los ultrapanorámicos Mon3tr y Amiya Midnight Blue City, recortados al centro en 16:9 con `crop169` de la app
    de fondos). Como la pantalla principal del juego: el operador detrás, grande, y la interfaz encima en cristal. El vídeo se oscurece
    poco (brillo .68) y una capa fija (`body::after`, sobre el vídeo y bajo el contenido) apaga solo la izquierda, arriba y abajo, con la
    trama de líneas del HUD; la línea de tiempo es cristal oscuro (`rgba(16,17,20,.58)` + desenfoque 7 px) con las barras casi opacas y
    el eje/columna de juegos opacos. Lo que va suelto sobre el vídeo lleva sombra, y "Termina en las próximas 72 h" y el pie, una franja
    de cristal (sobre el fotograma blanco de Kal'tsit se perdían). Todo con `body:has(> .skin-live)`: sin vídeo, la skin sigue igual.
    Contraste revisado también simulando un fotograma claro (fondo del `body` a gris 125 durante la auditoría).
  - **4.ª ronda** (13 nov 2026): el fondo sale en **todas las pestañas** (`liveAllTabs: true` en skins.ts; SkinPicker lo monta siempre y el
    vídeo sigue al cambiar de pestaña). Paneles y tarjetas **sin la textura negra** de los diálogos: cristal carbón translúcido con
    desenfoque (`--ak-glass`), filo de 1 px y el canto blanco + azul; las ventanas, opacas (`--ak-solid`); dentro de un panel (versión
    actual / próxima de Parches) placas lisas sin segundo cristal. Títulos y textos sueltos sobre el vídeo, con franja de cristal. Sin el
    rótulo BREAKING NEWS. **Botones**: todos con la esquina cortada y una línea fina de color siguiendo el corte (`--ak-ln8` / `--ak-ln6`,
    degradado a 315° que empieza donde acaba el corte), filo de 1 px por dentro y foco de teclado por dentro (el `clip-path` se comía el
    contorno); variantes `ghost`/`soft` en cristal, `discord` morado; `.ztag` y `.fold` ya no son redondos.
  - **Giroscopio en móvil** (`akTilt.ts`): con pantalla táctil, `deviceorientation` inclina a la vez baldosas, botones y tarjetas (pone
    `--ak-tx/--ak-ty` y `data-ak-gyro` en `<html>`; CSS en `@media (hover: none)`; sin las barras de la línea de tiempo, por rendimiento).
    El centro es la postura con que se sujeta el móvil y se recalibra despacio. Se escucha siempre; en iPhone el permiso se pide con el
    primer `click` (no se espera la respuesta: Chrome trae `requestPermission` y en escritorio contesta "denied"). Probado con eventos
    simulados en la vista móvil; falta probarlo en un teléfono de verdad.
  - **Marca de sección**: el emblema de Rhodes Island (`ri-emblem`, invertido a blanco con halo azul) en vez del cuadradito blanco.
  - Sin cursor propio.
- **Vista previa de skins** (`SkinPicker.tsx`): cambia al MOVER el ratón por una fila y se quita al salir del menú entero. El menú tiene
  posición fija (medida al abrirlo) y las mismas medidas y fuente con cualquier skin (bloque final de `skins.css`): antes cambiaba de tamaño
  en cada vista previa y saltaba bajo el ratón (parpadeo con ZZZ). Una skin nueva NO debe tocar las medidas del menú, solo sus colores.
- **Fuentes de los juegos** (10 nov 2026, archivos aportados por el dueño; recortes solo latinos con `scripts/skin-font.py`, que también
  arregla los signos de ancho completo):
  - Genshin: **HYWenHei-85W** (`zhcn.ttf` del cliente, © Beijing Hanyi Keyin) → `public/skins/genshin/genshin-font.woff2` (16,7 KB).
  - ZZZ: **印品鸿蒙体** → `public/skins/zzz/zzz-font.woff2` (ver abajo).
  - WuWa: **Sora** (Google Fonts, licencia libre OFL), la más parecida a Cocogoose Pro tras compararlas una al lado de la otra.
    Cocogoose no se usa: el archivo aportado es la versión de prueba de Zetafonts, cuya licencia (dentro del .ttf) prohíbe usarla como
    fuente web, y además trae los números sustituidos por un bloque de relleno.
- `public/skins/wuwa/`: sus recursos. `btn.png`, `bg.jpg` y `glow.png` son de la web oficial (wutheringwaves.kurogames.com,
  arte de Kuro Games, copiados el 9 nov 2026). `cursor.png` (48 px) y `cursor@2x.png` (96 px) son el cursor del juego, del `Aki.zip`
  del cliente que aportó el dueño (`Content/Aki/Cursor/CursorNor*.png`; los estados Hi y Pre son la misma imagen). Punta en (3, 3).
- `public/skins/wuwa/ui/`: piezas de la interfaz del juego, del repo `TomyJan/WutheringWaves-UIResources` (rama 3.7, `UIResources/Common`;
  sin licencia, extraídas del juego por un tercero). `btn`/`btn-hold` = `T_BtnStyleA2Nor/Hold` (botones), `btn-main`/`btn-main-hold` =
  `T_BtnStyleA1Nor/Hold` (botón principal), `chip`/`chip-hold` = `T_BtnStyleCNor/Hold` (chips y filtros), `row` = `T_TogListNor` (filas de
  lista), `title` = `T_ShopTitleBg` (títulos), `star` = `Cursor/T_PcStarB` (destello) y `emblem` = recorte del emblema dorado de
  `Atlas/Button/T_TPI_Common_Button1_UIAtlas`. Se usan con `border-image` en el bloque "Piezas de la interfaz del juego" de `wuwa.css`
  (cortadas dejando una franja central: si se cortan justo por la mitad, el botón muestra una raya horizontal).

- `LiveWallpaper.tsx`: fondo animado de la **línea de tiempo** (no sale en "Mis gachas" ni en "Parches"), si la skin tiene `live` en `SKINS`
  (un vídeo, o una lista: entonces cada visita a la pestaña usa el siguiente).
  WuWa usa el vídeo de la portada de su web oficial (`public/skins/wuwa/live.mp4`, arte de Kuro Games: sin bandas negras, 960 px, sin audio,
  24 MB → 2,3 MB) y un fotograma fijo (`live.jpg`) para móvil, "ahorro de datos" y "reducir movimiento". Se pausa con la pestaña oculta.
  Para quitar solo el vídeo: borra `live` de la entrada de WuWa en `skins.ts` y los dos archivos.
- En la skin, el color de cada juego (`--c`/`--c2`) se sustituye por el dorado y carbón de WuWa en tarjetas, carriles y barras.

Antes hubo temas ("Negro OLED", "Colores") y opciones de fondo/acento/cursor; se quitaron.

## Fondos de la línea de tiempo (rotan en cada visita)

Todas las skins traen una lista de fondos en `live` (`skins.ts`); cada visita a la línea de tiempo muestra el siguiente (se recuerda en
`whengacha:live:<skin>`). Un fondo con `video` se reproduce en bucle; uno con solo `poster` (fondo fijo, `still-*.webp`) hace un
recorrido de cámara suave de 60 s (clase `kb`) y lleva encima la capa `.skin-live-fx` (motas de luz tenues que suben despacio, con el
color de la skin en `--live-fx`), todo en `skins.css`. Antes solo se acercaba un 7 % en 48 s y en producción parecía una imagen quieta
(10 nov 2026); solo NIKKE, con todo vídeos, se veía animada. Hubo también un haz de luz que cruzaba: se quitó por raro.
Con el fondo de la skin puesto se oculta el arte del juego de la vista Cuadrícula (`.wall`): con el fondo semitransparente de Uma se veía
a través (el arte de Lynae de WuWa detrás de Uma). En móvil, "ahorro de datos" o "reducir movimiento", fotograma fijo sin movimiento.
Los marcos de la línea de tiempo son algo transparentes para que se vea el fondo; el eje de meses y la columna de juegos siguen OPACOS
(se quedan fijos al hacer scroll y, transparentes, dejaban ver los eventos por debajo; pasó en NIKKE).

Origen (webs oficiales, 10 nov 2026; arte de cada estudio, el dueño decidió usarlo). Vídeos a 960 px, 24 fps, sin audio; fondos a 1600 px:
- **NIKKE**: 7 live wallpapers de la página Art (ver arriba).
- **WuWa**: `live.mp4` (portada de la web, ya estaba) + `still-kv` (ilustración de la versión) + `still-land` (paisaje) + `bg.jpg`.
  El "bg-wave" de la web es una franja de 1920×180 y no sirve.
- **Genshin**: `live-hour.mp4` (portada de la versión "Hour of Ruin", 3 s) + paisajes de las páginas de región: `still-mond`,
  `still-mond-dusk`, `still-liyue`, `still-inazuma`, `still-sumeru`.
- **ZZZ**: `live-v33.mp4` (portada de la versión 3.3, 13 s) + `still-agents`, `still-shards`, `still-sofa`, `still-party`.
- **HSR**: la portada no tiene vídeo; 4 fondos fijos de la web (`still-v46`, `still-pink`, `still-radio`, `still-pool`). Las tres últimas son imágenes de evento: se les recortó el marco beige que traían (22 px por lado). `still-mech` (el robot) se quitó a petición del dueño.
- **Umamusume**: sin vídeo; `still-kv`, `still-stadium`, `still-race` de umamusume.com. Como es una skin clara, el fondo va aclarado
  (`opacity: .45`) detrás del marco lila.
**Según la versión (automático):** el servidor mira cada 12 h el vídeo/imagen de portada de las webs de Genshin, ZZZ y WuWa
(`server/skin-live.mjs`, `GET /data/skin-live.json`) y `liveFeed.ts` lo pone el primero de la lista si es nuevo (si coincide con uno de
los fondos de la skin, por su campo `official`, no se repite). El vídeo se reproduce desde el CDN oficial y solo si pesa ≤ 12 MB; si no
(WuWa, 23 MB), se usa su imagen de portada como fondo fijo. Si ese fondo falla (el vídeo da error o no arranca en 10 s, o su imagen no carga), `LiveWallpaper.tsx` lo cambia por uno de los de la skin (un vídeo si lo hay). Sin servidor propio no hay fondo de versión. Detalles: `docs/fuentes-y-proxy.md`.
Cuando salga una versión nueva y se quiera su vídeo comprimido en la skin (más ligero), se convierte y se añade a la lista con su `official`.

### Fondos en R2 (11 nov 2026)

**App de fondos (lo más cómodo; solo en el equipo del dueño, no se sube a GitHub: `scripts/fondos/` está en `.git/info/exclude`):**
doble clic en `scripts/fondos/abrir.cmd`, o `node scripts/fondos/server.mjs` → http://localhost:5199 (solo en este
equipo). Muestra los fondos de cada skin (pasando el ratón se ve el vídeo), deja reordenarlos (el orden es el de la rotación) y quitarlos,
y añade uno nuevo en tres pasos: el vídeo (post de MoeWalls, que rellena solo el título y el autor de Steam; archivo del PC; o enlace
directo), convertir (con vista previa y peso) y publicar (sube a R2, copia el póster, lo añade a `FONDOS` y su crédito a `acerca.html`).
"Subir a la web" compila, hace commit de esas rutas y push. Código: `scripts/fondos/server.mjs` (Node, sin dependencias; usa el ffmpeg
de `imageio-ffmpeg` y `npx wrangler`) e `index.html`. Edita solo el bloque `// <fondos>` de `skins.ts` y las líneas `<li data-fondo="…">`
de los créditos; si se tocan a mano, hay que mantener ese formato.

El despliegue tiene un **límite de 20 MB**, así que **ningún vídeo de fondo va en `public/`**: todos se sirven desde **Cloudflare R2**,
bucket `whengacha-fondos` de la cuenta del dueño, servido desde su **dominio propio `https://fondos.whengacha.site`** (`LIVE_CDN` en `skins.ts`, sin `/`
al final; conectado el 27 nov 2026 en R2 → bucket → Configuración → Dominios personalizados, registro CNAME `fondos` creado por Cloudflare). La lista de
qué vídeo va en cada skin es `FONDOS`, en el mismo archivo. Antes se usaba la URL pública `r2.dev`, que tiene un límite de velocidad, no pasa por la
caché y Cloudflare la presenta como algo para pruebas: sigue activa (no la uses en código nuevo). Con el dominio propio los vídeos se cachean en
Cloudflare (`cf-cache-status: HIT`) y no hay coste: R2 no cobra la salida.
- **Copia local de lo que hay en el bucket**: `../fondos-skins/r2/<skin>/live-<n>.mp4` (65 vídeos, ~128 MB). El bucket tiene las mismas
  rutas (`<skin>/live-<n>.mp4`). Los `.webp` (fotograma fijo, ~45 KB) están en `public/skins/<skin>/`, que es de donde se leen
  (póster, fondo con "ahorro de datos" o "reducir movimiento", y reserva si R2 falla; desde el 13 nov 2026 el móvil reproduce el vídeo).
- **Subir un vídeo** (con `npx wrangler login` hecho en este equipo):
  `npx wrangler r2 object put whengacha-fondos/<skin>/live-<n>.mp4 --file <ruta> --content-type video/mp4 --cache-control "public, max-age=31536000, immutable" --remote`
  (sin `--remote`, wrangler 4 lo guarda en local). Como la caché es de un año, un vídeo que cambie lleva **nombre nuevo**.
- **Calidad** (11 nov 2026, el dueño los vio "low res" a 960 px / CRF 29): H.264, 24 fps, sin audio, `-tune animation`, `+faststart`,
  con el ffmpeg de `imageio-ffmpeg`. **NIKKE y ZZZ `live-v33`**, desde los originales (1080p–4K): **1920 px, CRF 26** (~2–5 MB;
  `goninjathief` a CRF 29 por su movimiento). **MoeWalls**: su vista previa ya es de 1280×720, así que **1280 px, CRF 27** (~1–4 MB).
  Más no se puede sin la descarga completa, que pasa por anuncios. Script: `../fondos-skins/trabajo/conv-hq.sh <entrada> <salida-sin-ext> <ancho> <crf>`.
  Los de 960 px quedan en `../fondos-skins/r2-960/`. Los pósters `.webp` siguen a 960 px (se ven poco y cuentan en el límite del deploy). Índice de MoeWalls con su número, título y vista previa: `../fondos-skins/trabajo/moe-indice.json`.
- Qué hay (elegido por el dueño):
  - **NIKKE**: los 24 live wallpapers oficiales de nikke-en.com/art.html.
  - **WuWa** (9), **Genshin** (11), **HSR** (11), **ZZZ** (9): de **MoeWalls** (arte de fans, casi nada oficial; se descartaron los
    que parecían hechos con IA, salvo los que el dueño quiso). Se usa la **vista previa** del post (webm 1280×720, ~15 s, enlace directo
    `/wp-content/uploads/preview/<año>/<slug>-preview.webm`); la descarga a resolución completa pasa por anuncios y no hace falta.
    Al repetirse el bucle puede notarse un pequeño salto.
  - ZZZ conserva `live-v33` (portada oficial de la 3.3, ahora también en R2) y `still-sofa`. **Uma** sigue con sus fondos fijos (el dueño busca vídeos).
  - Los fondos anteriores (paisajes y fijos de WuWa, Genshin, HSR y ZZZ) se quitaron de `public/` y se guardan en `../fondos-skins/antiguos/`.
- **Créditos** (petición del dueño): sección "Créditos de los fondos de las skins" al final de `public/acerca.html` (es/en/zh).
  Salen de `../fondos-skins/trabajo/creditos.json`: el enlace "Source" de cada post de MoeWalls (base64, casi siempre una ficha del
  Steam Workshop) → `GetPublishedFileDetails` de la API de Steam → nombre del creador. Si la descripción nombra al ilustrador
  original, se añade. Sin fuente (Astral Express de HSR, Sumeru de Genshin): "autor no indicado" con enlace a MoeWalls.
  **Todo fondo nuevo de fans lleva su línea ahí.** Ojo: "Bride Furina" (Genshin) lo hizo su autor con ayuda de IA (lo dice en Steam).
- Los vídeos de R2 son "de fuera" para `LiveWallpaper.tsx`: si uno da error o no arranca en 10 s, se queda su póster local como
  fondo fijo que se mueve. Para reproducirlos no hace falta CORS (un `<video>` normal).

## Pestaña "Tiradas" (calculadora, `src/Planner.tsx` + `src/pullPlan.ts`, 10 nov 2026)

Usa las clases de siempre (`.psec`, `.gsec-head`, `.stats`, `.list`, `.progress`, `.seg`, `.pull-list`), así que cada skin la pinta sola.
Lo que hubo que tocar por skin, en un bloque "Pestaña Tiradas" al final de su CSS:
- **Genshin**: total, "~N✦" y "¡Llegas!" en colores oscuros (en el crema no se leían) y el segmento "Que empiece / Que termine" sobre
  la barra pizarra (su texto es blanco).
- **NIKKE** y **Uma**: el total en su color de texto (azul / verde oscuro).
- **Pestaña nueva en la barra**: NIKKE lleva el **Advanced Recruit Voucher** del juego (`nikke/nav-pulls.webp`, icono `5200` de
  static.dotgg.gg, recortado a 96 px; antes, una gema dibujada); Uma, el sticker
  `nav-pulls.webp` = `utx_ico_home_umamusume_06` del zip "Umamusume UI sprites" (la chica con la Carat), activa en naranja.
- En móvil, "Línea de tiempo" se acorta a "Línea" (`.tab-short`, App.css) para que quepan las cuatro pestañas con cualquier skin.
- **Probabilidad del destacado** (10 dic 2026, `src/odds.ts`): bajo el veredicto, la probabilidad de tener al destacado (o N copias) con las
  tiradas que tendrás, calculada exacta (programación dinámica) con el sistema de cada juego: tasa base, pity suave y duro, 50/50 y garantía,
  canjes (`spark`, una vez o repetible, con puntos que pasan de banner o no). Campos nuevos en la ficha: "Pity que llevas" (o "Puntos de
  canje"), "Perdí el 50/50" y "Copias del destacado". En los juegos que no publican tasas solo se dice con cuántas tiradas es seguro.
  Clases `.plan-odds*` en App.css, con variables de tema (cada skin la pinta sola).

## Chip de servidor en "Mis gachas" (12 nov 2026)

El selector de servidor de cada juego (`ServerChip` en `Views.tsx`, `src/servers.ts`) va al pie de su tarjeta, junto al de códigos, y usa
sus mismas clases (`codes-chip`, `cc-ico`, `cc-txt`, `cc-chev`) más `srv-chip`: así cada skin lo pinta como su chip de códigos sin reglas nuevas.
Es un `<select>` nativo transparente encima del chip (menú del sistema, también en móvil); sus opciones van siempre oscuras sobre blanco.
El chip solo dice el nombre ("Servidor · America"); la zona va en la lista y en el título. Revisado con `skin-contrast.js` en las 7 skins,
escritorio y 375 px: sin avisos. **ZZZ**: con su letra ancha no cabía junto al de códigos; en esa skin el pie es algo más compacto y el
servidor elegido va en amarillo. En móvil, en las skins de letra ancha, los dos chips se apilan.

## Solo para WhenGacha Premium

Las skins (y la insignia) son de **WhenGacha Premium**: se consigue apoyando en Ko-fi (enlazado desde el pincel) y se entra con el correo
(enlace de un solo uso), así que no hay nada que se pueda publicar. "Original" siempre está disponible. Configuración, variables y
gestión (`npm run premium -- add|revoke|check correo`): **`docs/premium.md`**.

- `premium.ts`: sesión (token firmado por el servidor, `whengacha:session`, revalidada cada 12 h), enlace del correo (`?acceso=…`) y configuración del apoyo.
- `SupportDialog.tsx`: ventana de apoyo (pasos y enlace a Ko-fi; el pago y el alta los hace el webhook de Ko-fi).
- Sigue siendo posible activar una skin a mano tocando el código de la web (el CSS y las imágenes siempre se pueden descargar); lo que
  ya no se puede es compartir un acceso.
- Los códigos `WG-…` anteriores ya no existen.

## Vista previa en móvil: la barra flotante (10 dic 2026)

En pantallas táctiles o de ≤ 600 px el menú de skins tapa casi toda la página, y la vista previa solo vivía con el menú abierto: no se veía la
skin. Ahora, sin Premium, tocar una skin recoge el menú en una barra abajo (`.skin-dock`, `SkinPicker.tsx`; estilos al final de `skins.css`):
icono y nombre corto (tocarlo vuelve a la lista), ‹ › para pasar de skin, ♪ para quitar o volver a poner la música de muestra (arranca sola,
como en el menú, y sigue con el límite de 30 s), Desbloquear y ✕. La página se puede desplazar para mirarla, pero no usar
(dueño: que no se navegue gratis con la skin): mientras está la barra, `.app` lleva `inert` (sin clics, toques ni teclado); la barra, el reproductor
y la secretaria están en portales al `<body>` y siguen funcionando. Sigue siendo temporal: no se guarda, se acaba al recargar o a los 3 minutos (`DOCK_MS`). Mientras está, el reproductor y la
barra de la secretaria de Azur Lane suben por encima. En escritorio no cambia nada (vista previa al pasar el ratón dentro del menú).

## Añadir otra skin

1. `public/skins/<id>/` con sus imágenes.
2. `src/skins/<id>.css` con todas las reglas bajo `html[data-skin="<id>"]` (usa `wuwa.css` de modelo) y añádela a `SKIN_CSS` en `skins.ts`
   (las hojas se cargan bajo demanda desde el 4 dic 2026: la de la skin puesta y, al abrir el menú, todas para la vista previa; **no la importes
   en `SkinPicker.tsx`**, o volvería al CSS principal que descarga toda visita). Lo que use el menú o el reproductor va en `skins.css`.
3. Una entrada en `SKINS` (`skins.ts`).
4. **Revisión de legibilidad (obligatoria antes de subirla)**: ver abajo.

## Regla: toda skin se revisa campo por campo antes de subirla

La hoja base (`App.css`) fija muchos colores claros pensados para el fondo oscuro (`#fff`, `#ddd`, `#ccd`, `#fcd34d`…: nombres de
parches, "Caduca…", `.desc`, `.prec`, `.stars`, `.cur-name`, texto de las barras…). Si la skin pone paneles claros, esos textos
desaparecen aunque se cambien `--text`/`--muted`. Pasó con Genshin (10 nov 2026). Por eso, con la skin puesta:

1. En la consola (con `npm run dev`):
   `eval(await (await fetch('/@fs/C:/Users/PC/Documents/Whengacha/app/scripts/skin-contrast.js')).text()); __skinAudit()`
   (o pega `scripts/skin-contrast.js` en la consola). Devuelve cada texto visible por debajo de **4.5:1** (3:1 si es grande).
2. Pásalo en **todas** las pantallas: Línea de tiempo (vista Líneas y Cuadrícula), Mis gachas (con los códigos desplegados),
   Parches, ventana de un evento, Filtros, menú de idioma, menú de skins, ventana de apoyo; en escritorio **y** en móvil (375 px).
3. El resultado debe quedar vacío, salvo falsos positivos que se revisan a ojo: texto sobre degradado o imagen (marcado `IMG:`,
   p. ej. el botón de donar) y adornos (estrellas, ✦).
4. Además, captura de pantalla de cada vista: el script no ve texto encima del arte (barras de la línea de tiempo, títulos sobre
   imágenes), ni campos/botones del mismo color que su panel (un input crema en un panel crema "no se ve" aunque su texto pase).
5. Nada de `opacity` para apagar texto (barras pasadas, etiquetas): baja el contraste por debajo del mínimo; usa colores o `filter`.

## Regla: los destacados de un banner se ven como en el juego

Cada skin da su propio estilo a los retratos de la ventana del evento (`.featured .portrait`: imagen, nombre y `small` opcional) y a las
cabeceras de sección dentro de los paneles (`.modal-body h3`, etc.), en lugar del círculo y la barra rectangular de la base:

- **Genshin**: ficha de objeto del inventario (fondo naranja de rareza + franja crema con el nombre); la cabecera pizarra se difumina a la derecha.
- **ZZZ**: ficha de agente (borde gris grueso, brillo amarillo, nombre en blanco grueso sobre línea amarilla); la cabecera no lleva bloque: texto centrado entre guiones ("- DESTACADOS -"), como en el juego.
- **WuWa**: ficha de resonador (tarjeta oscura con esquina cortada, brillo dorado desde abajo, franja con línea dorada); la cabecera usa `title.png`, que ya se desvanece.

Una skin nueva debe traer su versión de ambos (bloque "Destacados" de su CSS) y probarse con un banner que tenga retratos
(p. ej. uno de Uma, que desde el 10 nov 2026 los trae de umapyoi.net, o de Genshin/HSR/ZZZ).

## Cómo quitarlas del todo

1. En `src/App.tsx`, borra lo marcado con `// skins` o `{/* skins */}`: los `import` de `SkinPicker` y `SupporterBadge`, `<SkinPicker … />` y `<SupporterBadge />`.
2. Borra esta carpeta (`src/skins/`) y `public/skins/`.
3. Si también quitas Premium: `server/supporter.mjs` (+ `.d.mts`), `server/support/`, `scripts/premium.mjs`, el script `premium` de
   `package.json`, las líneas de `/api/` en `server/index.mjs` y `vite.config.ts`, `docs/premium.md` y el apartado de Premium de `public/privacidad.html`.
4. `npm run build:prod` y subir `dist/` como siempre.

## Música de cada skin (`SkinMusic.tsx`, 13 nov 2026)

Botón 🎵 a la izquierda del pincel (mismo tamaño y línea), solo con una skin puesta. Abre un mini-reproductor flotante de YouTube
(`youtube-nocookie.com`) del mínimo que permite YouTube, 200×200; empieza cerrado y al cerrarlo la música para. Normas de YouTube que obligan a
este diseño: el reproductor tiene que verse mientras suena y no se puede ocultar ni quedarse solo con el audio.

Dos modos (selector "Todas | Populares" bajo el título, con iconos propios en el color de cada skin; se recuerda):

- **Toda la banda sonora** (por defecto; ampliada el 14 nov 2026). `all.lists` de cada skin: listas de YouTube con su número de vídeos, una por
  álbum o versión. Al abrir, y cada vez que acaba una canción (o falla, o se pulsa "siguiente"), suena otra pista al azar de entre todas
  (`pickTrack`: cada pista pesa lo mismo). Si es de la misma lista, `playVideoAt`; si es de otra, se recarga la ventana con esa lista y luego
  `playVideoAt`. **`loadPlaylist` con otra lista no sirve**: la ventana se queda en la primera lista y solo mueve la posición (era el fallo de
  "en HSR solo suenan EP", 14 nov 2026). Al acabar una canción la lista pasa sola a la siguiente sin avisar de "terminado": se detecta por el
  cambio de `playlistIndex`.
  - **Canciones nuevas**: el número de cada lista en `MUSIC` solo vale hasta que se carga; luego manda el tamaño real que da la ventana
    (`learnSize`, guardado en `whengacha:music-sizes`). Así lo que se añada a una lista de menos de 200 entra solo. Los álbumes nuevos que se
    suban como lista aparte hay que añadirlos a mano.
  - **Límite de YouTube**: la ventana solo carga las **200 primeras** de cada lista (comprobado: pedirle la posición 1500 o poner `index=` en la URL
    vuelve a la primera). Por eso la música va repartida en listas pequeñas (las de más de 200 cuentan como 200).
  - Fuentes, por orden de preferencia: listas oficiales del estudio, álbumes de pistas "- Topic" (el audio que YouTube genera de la distribuidora;
    NightBunny8 sube cada álbum como lista: Genshin, HSR, ZZZ, NIKKE, Arknights, aniversarios de Blue Archive), y si no hay, recopilaciones de
    canales alternativos (WuWa: Omen Cat, Gud, yuriwaves; Uma: 荻風 y otras; Blue Archive: MO2, porque su música no está en "- Topic").
  - Pistas alcanzables (suma de las listas, con algunas repetidas entre ellas): Genshin 2148, Arknights 1295, Uma 1213, NIKKE 1199,
    Blue Archive 1015, HSR 895, WuWa 785, ZZZ 583.
  - Para buscar más: `youtube.com/results?search_query=…&sp=EgIQAw%3D%3D` (solo listas). Comprobar que la lista se puede insertar con
    `https://www.youtube.com/oembed?url=https://www.youtube.com/playlist?list=…` (200; 401 = inserción desactivada).
- **Populares**: las 15 subidas oficiales más vistas (13 nov 2026), en `top`.
- **Botón "Otra canción"** (▶|, `.tv-next`, 14 nov 2026): fuera del vídeo, junto al título o a los demás botones según la silueta (área `nx` de
  cada rejilla; lleva también `.tv-eject`, así toma el estilo de botón de cada skin). En "Todas" salta a otra pista al azar de toda la banda
  sonora (también desde la última pista cargada, donde el "siguiente" de YouTube no hace nada); en "Populares", `nextVideo`.
  En Genshin y HSR el título lleva `contain: inline-size` para no ensanchar el aparato (si no, el vídeo quedaba descentrado).

## Fondos animados: en movimiento o estáticos, y bucle sin saltos (13 nov 2026)

- **Selector "Fondos animados: Auto | Siempre | Estáticos"** en el menú de skins (solo con una skin que tenga fondos; `liveMode.ts`, se guarda en
  `whengacha:live-mode`). **Auto** (por defecto) mira la conexión (Network Information API): estáticos con ahorro de datos, datos móviles
  (`type: cellular`) o conexión lenta (2g/3g); si el navegador no informa (Safari/iPhone, Firefox), estáticos en móvil y en movimiento en
  escritorio. "Reducir movimiento" los deja siempre estáticos. Estático = solo el póster (~45 KB), sin descargar el vídeo. Cambia al momento.
- **Bucle con fundido** (`LiveWallpaper.tsx`): muchos fondos no cierran el bucle limpio y al volver a empezar se veía un salto. Hay dos `<video>`
  con el mismo archivo (el segundo sale de la caché) dentro de UN contenedor `.skin-live` (el que atenúa cada skin: con la opacidad en cada vídeo se sumaban las dos capas y el tono cambiaba en cada vuelta); 0,8 s antes del final el otro arranca desde 0 y se funde (máscara `--live-b` en
  `skins.css`, no `opacity`, que ya usa cada skin). Medido: el vídeo estaba entero en memoria y la parada al reiniciar era de 2 ms, así que el
  salto era el corte del propio vídeo, no la red.
- La comprobación "el vídeo de fuera no arranca en 10 s → cambiarlo" se hace una sola vez y solo si nunca llegó a reproducirse (antes se
  reiniciaba en cada redibujado y podía cambiar el fondo por su imagen fija a media reproducción).

## Ronda del 15 nov 2026: PGR, NIKKE, reproductor de WuWa y fondos por pestaña

- **Fondos en todas las pestañas, en todas las skins** (antes solo Arknights y Blue Archive): `SkinPicker` monta `LiveWallpaper` siempre, con la
  pestaña en la `key`, así cada pestaña muestra el siguiente fondo de la lista. Se quitó `liveAllTabs`. Revisado con `skin-contrast.js` en las
  cuatro pestañas: solo quedan avisos de texto sobre imagen (los de siempre). Los fondos nuevos los sube el dueño con Wallpaureka.
- **`pgr.css`** (skin **Punishing: Gray Raven**): carbón y blanco, el rojo de "Punishing" de acento (`#e0303c` en adornos, `#ff6b72` en texto,
  `#c4202c` en botones con texto blanco) y el cian de los escenarios. Pestañas en paralelogramo con un retrato de Gray Raven (Lucia, Lee, Liv,
  Karenina; `rolehead*1` del juego), la activa blanca con la barra roja; títulos con barra roja y el rótulo "// GRAY RAVEN"; paneles de cristal
  carbón con marcas de visor (blanca arriba a la izquierda, roja abajo a la derecha); botones con dos esquinas cortadas, el principal rojo con "›";
  barras de la línea de tiempo con el canto de su tipo (banner rojo, evento cian, desafío blanco); "fallo de señal" rojo/cian al pasar por el nombre.
  - **Recursos** (`public/skins/pgr/`): del explorador público de **assets.huaxu.app** (`/browse/glb/image/…`, la base de datos de Huaxu, ya
    extraída hasta la 4.9). La herramienta que la genera, `pgr-assets` (`huaxu-app/pgr-assets`, la sugirió el dueño), está instalada en
    `../herramientas/pgr-venv` (Python 3.13; su dependencia `pycricodecsex` ya no está en PyPI y se instaló del wheel con el hash de su
    `uv.lock`). Desde la 4.9.1 falla: el `XBuildConfig` trae un texto nuevo ("Release"), arreglado en `../herramientas/pgr.py`, y el índice de
    parches del CDN de Kuro da 404 con la ruta que conoce; hasta que la actualicen, se usa el explorador.
    `barcode.webp` = `logo/commonlogo`; `nav-*.webp` = retratos recortados a 96 px; `bg.webp`/`bg-m.webp` = `bgui/bgfightloading60`;
    `still-login.webp` = `uiloginbg/loginbg` (fondo de las pestañas mientras `FONDOS.pgr` esté vacío).
  - **Reproductor**: el terminal de comunicaciones de Gray Raven (código de barras, "BABYLONIA // COMMS" con un punto que parpadea, medidor de
    señal de LED rojos en la columna derecha). **Música**: lista oficial de Vanguard Sound Studio + recopilaciones grandes (oEmbed 200).
- **NIKKE, pulido**: línea de luz azul bajo la barra superior y en el pie, paneles con canto azul arriba, trama diagonal en la esquina y
  muesca azul abajo a la derecha, cabeceras azules con el rayado de "Claim" (en `::after`), botón principal con destello al pasar, barras con
  relieve y el brillo que corre en las que están en curso, eje de meses azul noche, viñeta sobre el fondo. **Armas** (las miras del juego,
  `icn_weapon_*` de static.dotgg.gg, en `ret-*.webp`): cursor con la mira del AR (la del SR sobre lo que se pulsa), cada clic deja un **impacto
  de bala** que se desvanece en 2,6 s (`nikkeShots.ts`, capa `.nk-shots`), la mira del SR se fija sobre los retratos al pasar el ratón, y los
  títulos de la línea de tiempo llevan la mira de un arma (banners RL, eventos AR, desafíos SR).
- **WuWa, reproductor nuevo**: el sintonizador de **Frecuencia** (`UiFrequency` del repo de TomyJan): placa del carrete de fondo
  (`ui/freq-console.webp`), silueta biselada con una pestaña arriba y el emblema dorado, y la **cinta de frecuencia** (`ui/freq.svg`): nueve
  hebras doradas (#ffe670 del atlas) que ondulan, como el hilo de luz de la frecuencia del Vagabundo en la cinemática de inicio (referencia del
  dueño). El SVG se generó con un script de Node (por hebra, suma de dos ondas viajeras; 12 fotogramas; curvas Catmull-Rom): si se rehace, el
  bucle debe avanzar la fase 2π exactas para que no salte. El dueño pidió que no se salga del aparato.
- **PGR, 2.ª capa** (mismo día, "usa más assets"): Black Card en la pestaña Tiradas (`nav-pulls.webp`, iconcurrency/iconconsumegem; también es
  ahora el icono de la moneda de PGR en la calculadora, `public/icons/pgr-black-card.webp`, en todas las skins); el triángulo "GR" de Gray Raven
  (`gr-emblem.webp`, common/commontaskmbdc sin la barra central) en los títulos y de marca de agua en la cabecera de cada juego; la etiqueta
  "▲ In Event" del juego (`inevent.webp`, common/uibrawbg) en las barras en curso; el destello naranja del reclutamiento (`flare.webp`,
  uichouka/uichoukaguang1) en el botón principal y bajo el título de la ventana del evento; el código de barras en la esquina del arte; el logo
  del Gobierno Mundial (`wg-logo.webp`, uitask/taskicon en blanco) en el pie; franja de código de barras en la esquina de los paneles; "salto de
  señal" del retrato al elegir pestaña y barrido de escaneo rojo al cambiar de pestaña; la línea de "ahora" en rojo.
  La **Jaula del Dolor Fantasma** lleva arte propio en todas las skins: tres tarjetas de jefe del juego (`public/icons/pgr-pain-cage.webp`,
  uifubenbosssingle/bosssingletab53, 54 y 34), solo de ambiente: los jefes de cada semana no se conocen.
- **PGR, 3.ª ronda**: **21 fondos animados** elegidos por el dueño (MoeWalls, WallpaperWaifu, DesktopHut y MotionBGs), publicados con la cola de
  Wallpaureka (`/api/queue/add`, `kind: 'whengacha'`, nombres limpios sin el nombre del juego); los de DesktopHut/MotionBGs desde el original
  4K a 1920 px. Tres pesan 6–8,5 MB (selena-lunar-elegance, bianca, nirvatia): si hace falta, recodificarlos a CRF 28–29 con nombre nuevo.
  **Tarjetas con forma de ficha de PGR** (Mis gachas, cuadrícula, "Termina pronto", próximos, retratos): dos esquinas cortadas (`--pg-cut`),
  filo blanco en el corte de arriba y rojo en el de abajo, franja de rango roja, destello al pasar, cabecera de arte con rayado rojo y código de
  serie. **Cursor**: el `.cur` que aportó el dueño (el cliente no trae cursor), redibujado en vectorial y renderizado a 32/48/64 px.
  **Fuente "Punishing Virus Language"** (aportada por el dueño, `pgr-virus.woff2`): es el alfabeto cifrado del juego, ilegible a propósito; solo
  en rótulos de adorno ("// GRAY RAVEN", código de serie, cabecera del reproductor, inscripción del pie). El texto real sigue en Rajdhani/Barlow
  (la fuente de la interfaz del juego no está en el explorador de Huaxu: `pgr-assets` no extrae fuentes). "Salto de señal" rehecho por fases.
- **PGR, 4.ª capa** ("se parece a las otras skins cuadradas"; capturas del menú principal y de Research que aportó el dueño): pestañas como tiles de
  DOS líneas (título en Barlow Condensed + subtítulo SCHEDULE / MEMBERS / NEWS / RESEARCH, la elegida blanca con subrayado rojo); botones de la
  cabecera como los cuadrados azules "+" de la barra de recursos, inclinados como ella (`skewY(-4deg)`); sincronizar = el reloj con batería; lo
  elegido en blanco con punta de flecha ("Arrival Construct"); botón principal como "Research x1" (losa negra, triángulos grises, filo rojo y
  punta de flecha); texto fantasma gigante "PUNISHING" sobre el fondo. **Descartado**: girar la barra de pestañas en perspectiva como el HUD del
  juego (doblada se veía rara) y la etiqueta azul de coste en el botón principal (quedaba básica).
- **PGR, marco de la línea de tiempo** (solo el marco, no las barras): ventana de operación con dos esquinas cortadas, filo rojo arriba,
  esquina roja abajo, regla de marcas en el borde derecho, rejilla de puntos de HUD y el triángulo GR de marca de agua (`tl-watermark.webp`,
  ya con 13 % de opacidad en el archivo: un fondo no admite opacidad por capa); todo en el fondo del propio `.tl`, que con scroll se queda quieto.
  Placa "SCHEDULE / OPS // GRAY RAVEN" en `.tl-corner` (en móvil, solo el triángulo); meses en Barlow Condensed con corchete y "//" rojos,
  regla de marcas bajo el eje; columna de juegos como fichas de miembro numeradas (número fantasma 01, 02…) con el marco de mira del juego en el
  avatar (`tl-target.webp`, uiareawarstagekuang08); rejilla discontinua, línea de mes roja, rótulos de sección en placa con corte.
- **PGR, reproductor (2.ª versión)**: el reproductor de música del juego (cdplayer/uimusicplayer): la caja del CD (`pl-case.webp`) con el vídeo en
  la bandeja, el disco con la portada de "Crossing Eternities" (`pl-cd.webp`) que sale por la derecha y gira, el brazo del tocadiscos
  (`pl-arm.webp`) que baja y se mece, y el dial en arco (`pl-dial.webp`) con aguja roja. Animaciones con curvas suaves, sin `steps()`.
  Sustituye al terminal con medidor de LED.
  El disco lleva la **miniatura del vídeo que suena** (`--tv-thumb`, de `SkinMusic.tsx`: la ventana de YouTube manda `videoData.video_id` en sus
  mensajes; `i.ytimg.com/vi/<id>/hqdefault.jpg`) con el aro del CD encima (`pl-cd-ring.webp`); si no hay, la portada de "Crossing Eternities".
  El dial ya no tiene aguja (oscilando parecía un metrónomo): sus marcas se encienden en rojo en una franja que lo recorre (máscara con el dial).
  Parte de abajo: compacta, una fila de mandos sobre la base curva (`pl-base.webp`). El dial en arco se quitó a petición del dueño (alargaba el
  reproductor y con los modos redondos al lado parecía una carita feliz); `pl-dial.webp` sigue en public/ por si se recupera.
  Después: modos redondos en la fila de mandos y, en lugar del dial, un pulso rojo que recorre la parte de abajo (línea brillante en el borde
  y halo detrás de los mandos; con la base como máscara no se veía).
- **Fondo propio por pestaña** (`tabLive` en `SkinDef`; `fixed` en `LiveClip` = sin recorrido de cámara ni motas): PGR usa en "Mis gachas" el arte
  de la pantalla de inicio de sesión del juego (`still-login.webp`), quieto; las demás pestañas siguen rotando sus vídeos.
  "Mis gachas" no lleva fondo animado en ninguna skin (`NO_LIVE_TABS` en SkinPicker): se ve el fondo propio de cada una; PGR, su `tabLive`.

## Skin Fate/Grand Order (16 nov 2026)

- **`fgo.css`**: paneles azul noche de cristal facetado con filete dorado y rombos en las esquinas, cabeceras de la ventana del evento como la
  barra blanca con el laurel de Chaldea (`crest-r.webp`, ya desvanecido por la izquierda en el archivo: con la cabecera entera se veía el corte
  donde empezaba la imagen), botones de perla ("決定"), pestañas hexagonales con los rombos del menú principal (編成, マイルーム, 強化, 召喚),
  barras de la línea de tiempo con el dibujo de su carta de comando (banner = Buster, evento = Arts, desafío = Quick, con el logotipo en el
  rótulo de sección), retratos de destacados como carta de servant (marco dorado `frame.webp` con border-image y placa negra con el nombre en
  dorado) y el círculo de invocación girando de marca de agua. Fuentes Cinzel y Noto Sans JP.
- **Recursos** (`public/skins/fgo/`): del Drive de assets de FGO que aportó el dueño (carpetas "User Interface", "Servant Cards" y
  "Background/Chaldea"). `HS.png` de ese Drive es de Hearthstone: no se usa.
- **Fondos**: 22 animados elegidos por el dueño (16 nov 2026; MoeWalls y WallpaperWaifu a 1280 px porque solo dan la vista previa, DesktopHut y
  MotionBGs a 1920), publicados con Wallpaureka. Si `FONDOS.fgo` se vaciara, quedan los fijos de Chaldea (CHALDEAS, Rayshift, pasillo, taller
  de Da Vinci, exterior). "Mis gachas": My Room quieta (`tabLive`). La vista previa empieza con 「色彩」 (`first` en `MUSIC.fgo`).
- El planeta del reproductor gira despacio (`.tv-side::before`, 90 s, solo transform). Aros con volumen: 11 capas 3D por aro (5 en móvil, menos memoria gráfica).
- **Reproductor** (`.tv-fgo` en skins.css; 2.ª versión, la 1.ª era una carta de Craft Essence y "se veía muy rara"): CHALDEAS, redondo y
  siempre azul. El aparato es el globo (esfera azul con meridianos y paralelos de luz) con el vídeo inscrito como ventana cuadrada: no se
  recorta en círculo (YouTube no deja tapar ni recortar el vídeo), por eso el globo mide su diagonal (`--g`: 290 px, 284 en móvil). Alrededor,
  tres anillos gruesos de metal (bandas de 11–13 px con brillo metálico y, detrás, su canto oscuro desfasado para que de canto tengan grosor)
  giran DETRÁS del vídeo; debajo, un pedestal pequeño con el título y los mandos de cristal holográfico (22×20 px) (el modo elegido se enciende en cian). Se probaron y se quitaron, porque no gustaron: el modo rojo con
  "Populares", una animación de invocación al empezar cada canción y una cúpula con las paredes de franjas de la sala detrás. Música (17 nov 2026): "Populares" son las 50 canciones oficiales más vistas de TODO Fate (FGO juego/anime/películas y las otras
  series: UBW, Heaven's Feel, Zero, Apocrypha, Prisma Illya, strange Fake, El-Melloi…), sin las dos de milet (al dueño no le gustan ahí; siguen
  en "Todas"). "Todas": la banda sonora de FGO (OST I–III, orquesta, recopilaciones) y una lista por cada otra serie de Fate.
- Revisada con `skin-contrast.js` en las cuatro pestañas, Cuadrícula, ventana del evento y menú de skins, escritorio y 375 px: sin avisos
  (salvo los juegos "wip" desactivados de la base y la cabecera blanca, que el script marca como imagen).

## Skin Persona 5: The Phantom X (27 nov 2026)

- **`persona5x.css`**: el estilo de los menús de Persona 5. Rojo puro, negro y blanco (rojo de adorno `#e5202e`, `#d41420` con texto blanco = 5,4:1,
  `#ff4d58` como texto sobre negro = 6,4:1). Pestañas y botones como bloques inclinados (`skewX(-9deg)`) con filo blanco; lo elegido, rojo con la
  sombra negra desplazada y un poco girado; paneles negros con filo blanco y la sombra ROJA desplazada; títulos en Anton con una estrella roja y
  un tajo rojo; el nombre de la web con la primera letra recortada (`::first-letter`); la insignia Premium como un recorte blanco girado (solo
  color y giro: en móvil no se tocan sus medidas ni las de la marca, que `sobrio.css` deja en una fila de 94 px). Fuentes Anton y Archivo (OFL).
- **Destacados**: retrato en un estallido recortado (clip-path de 16 puntas) sobre rojo con trama de semitono, con un filo blanco detrás y el
  nombre en un recorte blanco girado; cada ficha se inclina a un lado. **Cabeceras de la ventana del evento**: cinta roja inclinada con sombra negra.
- **Recursos** (`public/skins/persona5x/`): de la web oficial persona5x.com y su **Fan Kit** (fondo de estrellas, placa roja rasgada, iconos
  redondos de personajes, seis fondos de pantalla como fondos fijos de las pestañas mientras `FONDOS.persona5x` esté vacío; el dueño decidió
  usarlos). Spriters Resource tiene la interfaz extraída de P5 pero pide verificación anti-bots: no se usó. Los rótulos en letras recortadas
  (`rn-*.webp`: TAKE YOUR TIME, SCHEDULE, STEAL YOUR HEART) son propios, hechos con un script de Pillow y fuentes de Windows (cada letra en su
  recorte, con otra fuente, girada y con sombra).
- **Reproductor** (`.tv-persona5x` en skins.css; 2.ª versión el mismo día, con capturas de P5 del dueño): la app de mensajería **IM** del juego
  sujeta por una mano. Móvil inclinado de pantalla roja con marco blanco grueso, logo IM (CSS), el título como mensaje recibido (bocadillo negro
  con el avatar de Lufel en su recuadro amarillo), el vídeo recto y sin nada encima, y los modos como la respuesta (tira blanca con la opción
  elegida en rojo). La mano (`hand-l.webp`, el pulgar por el canto izquierdo) está recortada de la captura del dueño, con la punta en pico; los dedos de la
  derecha se probaron y se quitaron (no combinaban). Medido: ni la mano ni su filo blanco tocan el vídeo (escritorio y 375 px). En móvil, todo lo de alrededor más pequeño.
  **Música**: como FGO, tres modos: Todas (banda sonora de P5X, P5, Royal, Strikers, Tactica y Dancing), Populares (solo P5X: sus pocas pistas
  oficiales sueltas y la OST que sube "P5X Archives", de más a menos vistas) y "Todo P5" (lo más visto de toda la saga, de los "- Topic" oficiales).
- **CHALDEAS en móvil** (mismo día, "un poco grande"): el globo no puede bajar de 284 px (la diagonal del vídeo), así que el título sube al
  casquete inferior del globo, los mandos quedan pegados debajo y el aro ecuatorial sobresale menos: ~40 px menos de alto.
- Revisada con `skin-contrast.js` en las cuatro pestañas (Línea y Cuadrícula), ventana del evento, menú de skins, reproductor, escritorio y 375 px:
  sin avisos. **Pendiente del dueño**: los fondos animados (Wallpaureka ya tiene el id `persona5x`).

## Título de la canción en los reproductores (27 nov 2026)

- Todos los reproductores muestran en su título la **canción que suena** en vez del nombre del juego: la ventana de YouTube la manda en sus
  mensajes (`infoDelivery` → `videoData.title`, junto al `video_id` que ya se usaba). Mientras no llega, sale el nombre de la skin (o su `short`).
- Si no cabe, el texto **va y vuelve despacio** (`Marquee` en `SkinMusic.tsx`, ~22 px/s con pausa en cada extremo; `.mq` en `skins.css`); con
  "reducir movimiento" se queda quieto con puntos suspensivos. Va en `<bdi>`, no en `<span>`: las reglas de cada skin para `.tv-slot span`
  (prefijos como "CHALDEAS · ", inclinaciones, recortes) no deben alcanzarlo. `.tv-slot` lleva `contain: inline-size` para que un título largo no
  ensanche el aparato (pasó: el de Persona llegó a 359 px).

## Nombre de la web e insignia Premium por skin (27 nov 2026)

Cada skin le da a "WhenGacha" un rasgo del logo de su juego y a la insignia Premium la forma de una pieza de su interfaz (bloque final de cada
CSS, "Nombre de la web e insignia Premium"). Los adornos van en `::before`/`::after` con posición absoluta y no ocupan sitio: en móvil no se
tocan tamaños ni rellenos (la cabecera sigue en una fila; comprobado en las 11 skins a 375 px).
- WuWa: degradado blanco a dorado y la **frecuencia** bajo el nombre (la cinta dorada animada del reproductor, `ui/freq.svg`); insignia de cristal con filo dorado y puntas.
- Genshin: degradado crema a dorado con contorno oscuro y el destello de cuatro puntas sobre la W; insignia crema con filete dorado.
- ZZZ: inclinado, con sombra amarilla y la cinta de rayas amarillas y negras debajo; insignia amarilla inclinada.
- HSR: degradado blanco, lavanda y dorado y un **planeta con anillo** detrás de "Gacha" (el Expreso Astral sobre la vía se probó y se quitó);
  insignia azul noche con filete dorado.
- NIKKE: en cursiva, con la raya azul y la mira del AR sobre la W; insignia azul "Claim" con la esquina cortada.
- Uma: rosa con contorno blanco y sombra verde, como su logo; insignia en cápsula rosa.
- Arknights: ya tenía el anillo y "PRTS // RHODES ISLAND"; insignia amarilla de PRTS.
- Blue Archive: degradado azul en cursiva con el halo flotando encima; insignia azul inclinada.
- PGR: separación roja y cian tenue y "// WHENGACHA" en la lengua del Punishing (solo escritorio); insignia carbón con franja roja.
- FGO: dorado en Cinzel con el doble filete y el rombo de Chaldea; insignia azul noche con filete dorado.
- Persona 5X: Anton con la primera letra recortada (nota de rescate); insignia como recorte blanco girado.
`skin-contrast.js` entiende ahora el texto con degradado (`background-clip: text`): mide el tono del degradado con menos contraste contra el
fondo real (antes tomaba el degradado como fondo y daba 1:1).

## Skin Arknights: Endfield (1 dic 2026)

- **`endfield.css`**: la interfaz de la AIC tal como se ve en el juego, a partir de capturas que aportó el dueño (Ajustes, Manual operativo,
  Simulación, ficha de operador, el reloj del menú). Una primera versión con paneles claros "de papel" se descartó el mismo día.
  - **Filas y paneles:** gris translúcido con filo claro de 1 px y curvas de nivel. La hoja de Filtros es la ventana de Ajustes.
  - **Cabeceras de sección:** barra amarilla + texto amarillo + línea fina que remata en la tira del juego; títulos con "// ".
  - **Botones y desplegables:** píldoras blancas. Chips y segmentos como el interruptor ON/OFF de Ajustes.
  - **Pestañas:** la elegida es un bloque amarillo a toda la altura. Las teclas Q/E se probaron y se quitaron (dueño).
  - **Avisos:** el rombo naranja; "Terminan pronto" como la tarjeta de misión (grafito + tramo amarillo con la cuenta atrás + rótulo ENDFIELD).
  - **Retratos:** cabezas redondas con la barra amarilla debajo.
  - **Ventana del evento:** banda amarilla con ENDFIELD en vertical y el aspa de cerrar en un círculo blanco.
  - **Cinta transportadora:** en el borde de arriba del pie de página. Bajo la cabecera distraía (dueño).
    - Vista desde arriba como las de la fábrica: raíles, listones, las flechas de dirección del juego (`logisticdevice/deco_machine_arrow`) y la carga con su sombra.
    - Todas las capas a 24 px/s: la primera versión movía la carga y los tacos a velocidades distintas.
  - **Cursor:** no hay cursor propio. El repo no trae el de Endfield, y la flecha de `guide/sprite_pointer` es la del Arknights original.
- **Recursos** (`public/skins/endfield/`): del repo público github.com/555me/EndfieldAssets (cliente CN 1.7, © Hypergryph); lista completa en
  la cabecera del CSS y en el bloque del reproductor de `skins.css`. Fuentes: Saira, Noto Sans y JetBrains Mono (OFL).
- **Reproductor** (`.tv-endfield`, 5.ª versión): una cápsula redonda (330 px) gris plomo con píldoras blancas, cristal abombado y TODO dentro
  del círculo.
  - Arriba, "// DIJIANG RADIO" y la píldora del título con el ecualizador (diez barras moradas y cian).
  - En el centro, el vídeo entero, plano y sin nada encima, hundido en su marco como un CRT. La curva va alrededor, no en el vídeo: deformarlo o recortarlo choca con las normas de YouTube.
  - Abajo, el interruptor ON/OFF (Todas / Populares) y tres botones pequeños: otra canción, cambiar de lado y cerrar.
  - Medido: cada fila cabe en la cuerda del círculo a su altura y deja ≥ 5 px libres alrededor del vídeo.
  - Versiones descartadas el mismo día por el dueño: tocadiscos con carátulas, ventana rectangular, el reloj del mapa completo (con sus aros, baldosas y botones curvos de `sprites/watch`) y una cápsula con botones laterales.
  - **Música:** "Metal Scar Radio - Topic" (el sello de Endfield), los EP del canal oficial y el MV de OneRepublic; listas de NightBunny8.
- **Menú de skins con desplazamiento** (`skins.css`): con 12 skins no cabía en pantallas bajas. Ahora se desplaza por dentro hasta el borde de la pantalla (todas las skins).
- **Revisión:** `skin-contrast.js` en Línea, Cuadrícula, ventana del evento, Mis gachas, Parches, Tiradas y Filtros, escritorio y 375 px. Sin avisos
  salvo los marcados `IMG` (texto sobre arte) y la "×" del botón de cerrar (transparente a propósito: el aspa va en una máscara).
  - **Cambio en `skin-contrast.js`:** si la primera capa de fondo es un adorno de tamaño fijo en px y el elemento tiene color de fondo, mide contra ese color.
- **Pendiente del dueño:** fondos animados con Wallpaureka (id `endfield` ya en `SKIN_NAMES`); mientras, cuatro pantallas de carga del juego.

## Skin Reverse: 1999 (1 dic 2026)

- **`reverse1999.css`**: la interfaz del juego. Cuero oscuro y latón, papel crema mecanografiado y sellos de lacre (latón de adorno `#c9a45c`,
  latón como texto `#e0bf78` = 9,4:1, papel `#ebe0c7` con tinta `#2a1f14` = 12,6:1, lacre `#8c2a22` con texto crema = 7,6:1). Fuentes Playfair Display
  (títulos), Lora (texto) y Special Elite (máquina de escribir: fechas, etiquetas, sellos), de Google Fonts (OFL).
  - **La lluvia que sube** (el fenómeno de "La Tormenta"): sustituye a las motas de `.skin-live-fx` sobre los fondos fijos y va en `.aurora::before`
    sin fondo; tres rejillas de 220, 330 y 165 px (dividen 660) que suben 660 px por vuelta con transform. Encima, grano de película (SVG en línea) y viñeta.
  - **Pestañas**: carpetas de expediente con el icono de línea del menú del juego (máscara, toma el color del texto); la elegida, papel crema con un punto de lacre.
  - **Paneles**: doble filete de latón (`--r9-frame`). **Títulos**: rombo de latón y filete que se apaga. **Lo urgente**: sello de goma rojo torcido.
  - **Línea de tiempo**: "1999" en la esquina; barras con el canto de su tipo (banner latón, evento papel, desafío lacre); lo transcurrido es una película
    perforada; rótulos de sección como etiqueta de papel mecanografiada.
  - **Destacados**: fotos antiguas con paspartú crema, cinta adhesiva arriba y el nombre a máquina en el margen; cada una inclinada a un lado.
    **Cabeceras de la ventana del evento**: etiqueta de papel con el ojal. Cerrar: botón de latón redondo.
  - **Pie**: la película perforada de un cine de los años 20 en el borde de arriba. **Al cambiar de pestaña**: el destello parpadeante de un proyector.
  - **Nombre de la web**: Playfair cursiva del crema al latón con el filete y el rombo del logo; **insignia Premium**: entrada de cine con los bordes troquelados.
- **Recursos** (`public/skins/reverse1999/`): del repo público github.com/myssal/Reverse-1999-CN-Asset (cliente CN, © Bluepoch; el dueño decidió usarlo).
  El repo pesa ~34 GB: se exploró con la API de árboles de GitHub y se bajaron solo las piezas (scratchpad `r99/tree.mjs`). Lista en la cabecera del CSS:
  iconos del menú principal (`ic-*.webp`), fondos de inicio de sesión, de la Maleta y la calle de neón (`still-*.webp`, 1600 px, recortados a 16:9).
  En "Mis gachas", la sala de la Maleta, quieta (`tabLive`).
- **Reproductor** (`.tv-reverse1999` en skins.css): una radio de capilla de los años 20 (nogal con veta; en el arco, la tela del altavoz tras
  listones de nogal y una placa de latón "1999"), el vídeo en su marco de latón, debajo el **casete** del menú de música del juego (el juego
  guarda cada canción en una cinta: `bgmtoggle_spriteset/1011001_2`) metido en la pletina: su carátula está vaciada y por ahí asoma la
  **miniatura de la canción que suena** (`--tv-thumb`, con un velo sepia; sin ella, la carátula original), los carretes giran en sus agujeros y el
  título va a máquina en una etiqueta de papel pegada. Los modos son teclas de marfil (la elegida hundida y de lacre) y hay tres mandos de
  baquelita. Por detrás asoma una **bocina de gramófono renderizada en 3D** (`horn.webp`, `scripts/skin-r1999-horn3d.py`: superficie
  de revolución con labio enrollado, luz cálida, contraluz fría, brillo especular y metal cepillado; necesita numpy) que solo se balancea
  un poco (1,2° en 4 s) y suelta notas que suben con una curva (`.tv-grille`). ~230 × 390 px más la bocina; en móvil, margen derecho de 62 px para que la bocina acabe en el borde de 375 px.
  - Versiones descartadas el mismo día (dueño): una bocina SVG propia ("se veía como flash"); la bocina del aparato de música del juego
    (`bgmtoggle_mechine`: desenfocada y, sobre todo, cortada por arriba en el original); un abanico de rayos de latón en el arco ("parecía un
    sol"); un casete hecho en CSS; el casete real pegado encima de la madera ("se ve superpuesto", con el corte de abajo atravesando la
    pieza inferior de la cinta): ahora va dentro de una ventana de pletina de 192×96 con marco de latón, sombra interior y reflejo de cristal,
    cortado tras la franja de la etiqueta; y un latido con destello en la bocina ("se ve muy IA"). En el repo no hay otro gramófono nítido (se miraron los atlas `v1a3_radio` y `v1a4_dustyrecords`).
  **Música**: el audio oficial está en "The 1999 - Topic", pero sin listas por álbum que se puedan cargar. "Todas": recopilaciones de _Merui (la grande, cuyas
  200 primeras llegan de la 4.1 a la 2.4, y las de cada versión 2.0–2.8), la del juego base (Jonooit) y la lista "EP" del canal oficial. "Populares": los 20 EP
  oficiales más vistos (Vertin EP "Unexpected Storm", 2,4 M). Todas con oEmbed 200.
- Revisada con `skin-contrast.js` en Línea, Cuadrícula, ventana del evento, Mis gachas (códigos desplegados), Parches, Tiradas, Filtros, idioma, menú de skins
  y ventana de apoyo, a 1366, 1000 y 375 px: sin avisos. A 1000 px la cabecera pasa a dos filas, igual que Persona y FGO.
- **Letrero de "Hoy"** (también en Persona 5X, 1 dic 2026): la hoja base lo centra en la línea con `transform: translateX(-50%)`; un `transform`
  con solo el giro lo pisaba y el letrero quedaba corrido medio ancho a la derecha. Ahora `translateX(-50%) rotate(…)` con el giro desde la punta,
  y la flechita del color del letrero. Una skin que gire o incline el letrero tiene que conservar el `translateX(-50%)` (como ZZZ).
- **Pendiente del dueño**: fondos animados con Wallpaureka (id `reverse1999` ya en `SKIN_NAMES`).

## Lo animado de los reproductores sigue a la música (1 dic 2026)

El ecualizador de Endfield se movía aunque no sonara nada (dueño). Un espectro de verdad no es posible: el audio va dentro de la ventana de
YouTube (otro origen) y el navegador no deja analizarlo. Lo que sí manda YouTube en sus mensajes es el estado (`onStateChange`, o `playerState`
en `infoDelivery`: 1 sonando, 2 pausa, 0 terminado, 3 cargando) y el volumen (`volume` 0–100, `muted`). `SkinMusic.tsx` lo pasa al aparato:
`data-playing` solo mientras suena y no está en silencio, y `--tv-level` (0–1) con el volumen.
- **Endfield**: las barras solo se animan con `data-playing` y su altura va con el volumen (`scaleY(.35 + .65 × nivel)`); en reposo, sin animación,
  iguales y aplastadas en una línea tenue (transición de .45 s).
- **Reverse: 1999**: los carretes del casete se paran y las notas de la bocina desaparecen cuando no suena.
- Comprobado con órdenes a la ventana (`pauseVideo`, `playVideo`, `setVolume 40`, `mute`, `unMute`): cada cambio se refleja en ~1 s.
- Una skin nueva con algo animado "de música" debería engancharse igual (`.music-dock.tv-<id>[data-playing]`). Pendiente: el disco de PGR y el
  globo de FGO siguen girando en pausa.

## Regla: la cabecera no se quita de `sticky` (1 dic 2026)

Arknights le ponía `position: relative` a `.app > header`. Con la página desplazada hacia abajo, al pasar por su vista previa la cabecera se
iba hacia arriba y, como lleva `backdrop-filter` (que la convierte en la referencia de los `position: fixed` de dentro), el menú de skins se iba
con ella fuera de la pantalla: no se podía elegir la siguiente skin (Arknights → Blue Archive). Con un F5 la página vuelve arriba y no pasaba,
por eso parecía aleatorio. Ahora es `sticky` como la base, que también sirve de referencia a los adornos con `position: absolute`.
Una skin puede cambiar el fondo, los bordes o los filtros de la cabecera, pero no su `position` ni su `top`.

## Skin Project SEKAI (1 dic 2026)

- **`pjsk.css`**: la interfaz CLARA del juego (HATSUNE MIKU: COLORFUL STAGE!). Blanco y lavanda, el cian de Miku y el rosa del logo, y la franja de
  los colores de las seis unidades (cabecera, pie, paneles exteriores). Colores medidos sobre blanco en la cabecera del CSS: cian de adorno `#33ccbb`,
  como texto `#00786f`, con texto blanco `#087c8b`; rosa `#ff77aa` / `#c0185a` / `#c62a68`. Fuentes Fredoka (rótulos, cifras) y Zen Kaku Gothic New (texto), OFL.
  - **Línea de tiempo = partitura**: cada barra es una nota del juego de ritmo (cápsula clara con el filo de color, brillo y los dos cuadraditos de
    los extremos): banner = nota de deslizar rosa, evento = nota normal violeta con el canto cian, desafío = nota crítica dorada; lo transcurrido es la
    cinta verde de las notas largas; lo que está en curso lleva el rombo de la nota larga (`diamond.webp`); "hoy" es la línea de juicio blanca con el
    halo cian y el letrero, el rótulo PERFECT (rosa a violeta). Rótulos de sección con la nota de su tipo; Miku chibi asoma en la esquina.
  - **Pestañas**: cápsulas blancas con el icono de la interfaz del juego (máscara); la elegida, del color de una unidad (Línea = Virtual Singer,
    Mis gachas = rosa, Parches = Leo/need, Tiradas = 25-ji) con la flecha de la nota de deslizar encima, que late.
  - **Destacados**: tarjetas de miembro (marco blanco sobre un filo en degradado de colores, estela cian/rosa de fondo, ★★★★ y el nombre en cápsula
    cian). **Cabeceras de la ventana del evento** y de cada juego: barra con la pestaña cian y la trama de semicírculos de los perfiles (`pat-mint.webp`,
    en un `::after` fundido hacia la izquierda: como capa de fondo quedaba un bloque con el borde duro).
  - **Fondo**: las estelas cian y rosa de la pantalla de título (`title-bg.webp`) con fragmentos de cristal de colores (triángulos de la SEKAI en CSS) que
    flotan; sobre los fondos de las pestañas, un velo blanco. **Al cambiar de pestaña**, una estela cian y rosa cruza en diagonal.
  - **Nombre de la web**: Fredoka en degradado cian con filo blanco y los destellos ✦ del logo (amarillo, rosa, cian); insignia Premium en cápsula rosa.
  - **Pie**: los logos de las seis unidades en fila. **Ventana de apoyo**: el sticker de Miku "よろしく" asomando por la esquina.
  - Sin cursor propio (el juego es táctil).
- **Recursos** (`public/skins/pjsk/`, ~500 KB): del cliente JP a través del explorador público de **sekai.best** (lo sugirió el dueño). El visor lista
  `https://storage.sekai.best/sekai-jp-assets/?list-type=2&delimiter=/&prefix=<carpeta>/` (S3) y cada archivo está en `…/sekai-jp-assets/<ruta>.png`
  (los `.webp` de ese almacén no son webp válidos: usar los `.png`). Lista de qué es cada archivo en la cabecera de `pjsk.css`. La interfaz del juego
  (botones, marcos) no está en ese almacén (solo lo que se descarga bajo demanda): los botones y paneles son CSS con los colores y formas del juego, y
  las piezas reales son las notas, los iconos de la interfaz (`custom_profile/user_interface_icon`), las tramas y logos de los perfiles, los fondos
  de las unidades, el fondo de la pantalla de título, Miku chibi y el sticker.
  Hay más cosas útiles allí si se quiere ampliar: `title_screen/anniversary_6th_bg/movie/6th_anv_title.mp4` (22 MB, la portada animada del 6.º
  aniversario: candidata a fondo animado vía Wallpaureka/R2), `live/result/bg/` (60 escenarios), `custom_profile/bg/profile_bg_story_*` (ilustraciones),
  `stamp/` (2.900 stickers), `character/character_sd_l/` (chibis de los 26 personajes).
- **Reproductor** (`.tv-pjsk` en skins.css): la pantalla de un **LIVE**. Arriba, el título en la cápsula blanca del HUD con la carátula redonda
  (miniatura de la canción que suena, `--tv-thumb`); el MV (vídeo recto, sin nada encima) en marco blanco con halo cian; debajo, la **pista de notas**
  en perspectiva (seis carriles, línea de juicio) con dos notas del juego que caen por carriles distintos (una animación cae y otra, a saltos, cambia
  de carril), la flecha de deslizar latiendo a la izquierda y el **COMBO** a la derecha, que sube mientras suena (contador CSS con `@property --pj-combo`).
  Notas, flecha y COMBO se paran en pausa o en silencio (`[data-playing]`). Modos como los interruptores blancos del juego; cerrar en rosa. 224 px de ancho.
  **Música**: "Todas" = las listas de MV del canal oficial (2DMV 284, 3DMV 194, 書き下ろし楽曲 177, NEXT 59, Ensemble 13 y las "MVまとめ" de cuatro
  unidades); "Populares" = las 20 más vistas de esas listas (ロウワー 65 M, バグ 57 M…). Todas con oEmbed 200 (1 dic 2026).
- **Revisión**: `skin-contrast.js` en Línea, Cuadrícula, Mis gachas (códigos desplegados), Parches, Tiradas, Filtros, idioma, menú de skins con el
  reproductor, ventana del evento y ventana de apoyo, a 1440, 1024, 800 y 375 px: sin avisos salvo el icono de sincronizar (máscara, texto transparente
  a propósito) y los marcados `IMG` (texto sobre el arte, revisado a ojo).
  - **Trampas de tema claro** (además de las de Uma): el script toma el primer color del primer degradado como fondo del texto, así que adornos como la
    franja de colores no pueden ir como primera capa de fondo de un panel (van en `::before`/`::after`), y los botones con estela llevan además el color
    sólido al final de la capa. `.bport.more` ("+2") tiene un velo casi transparente pensado para paneles oscuros: aquí va azul noche.
    Con arte en franja (`.modal-hero.art-strip`, banners anchos) el título de la ventana del evento cae sobre el blanco: va en tinta.
  - **No poner `overflow: hidden` en `.modal`**: la base usa `overflow: auto` para desplazar la ventana; con `hidden` no se puede bajar con la rueda.
    (Uma lo tiene puesto; habría que revisarlo.)
- **Pendiente del dueño**: fondos animados con Wallpaureka (id `pjsk` ya en `SKIN_NAMES`; `wgSlug`/`wgTitle` quitan "Project SEKAI"/"Colorful Stage"
  del nombre). Mientras `FONDOS.pjsk` esté vacío, los fondos de las seis SEKAI y, en "Mis gachas", el escenario de resultados, quieto.

### Golpe de nota al cruzar la línea de "hoy" (1 dic 2026)

- **Línea de tiempo:** en cada barra en curso, justo donde la cruza la línea de "hoy", salta el efecto de acierto del juego:
  - el rombo de destello, el anillo, el halo y dos chispas;
  - un barrido del color de la nota que acaba en la línea.
  - Se repite cada 2,8 s, con un desfase distinto en cada barra.
  - Al cargar, la barra en curso entra con un fogonazo (`pj-activate`).
  - Detalles:
    - Va en `.bar.live::after` y `.bar.live .bar-clip::after`.
    - La animación `pj-activate` usa `backwards`, no `both`: con `both` se quedaba fijado `transform: none` y anulaba el levantamiento al pasar el ratón.
- **Reproductor:** las notas ya no atraviesan la línea de juicio. Al llegar desaparecen, salta el rombo y el carril se ilumina hacia arriba. Todo va en la misma animación `pj-fall`, que mueve los tamaños y posiciones de tres capas de fondo en una caja de 50×96.
- **Texturas:** salen de `effect_asset/live/tap_effect/0/textures/tex_note_common_all_v2.png`, una hoja de 1024 px con celdas de 64 px. Recortes:

  | Archivo | Origen (x, y) | Retoque |
  | --- | --- | --- |
  | `fx-gen` | 0,512 | |
  | `fx-gen-f` | 512,512 | |
  | `fx-gen-c` | 512,768 | |
  | `fx-ring` | 384,128 | Teñido de cian |
  | `fx-aura` | 256,512 | |
  | `fx-aura-c` | 256,768 | |
  | `fx-aura-f` | — | `fx-aura` con el tono girado a rosa |
  | `fx-spark` | 128,64 | |
  | `fx-lane` | 384,640 | |

  - La opacidad está multiplicada por 1,3–2,4. Las texturas se pensaron para fusión aditiva sobre fondo oscuro, y sobre la nota clara se perdían.
  - El `drop-shadow` del color de la nota les da contorno.
- **`Timeline.tsx` da a cada barra en curso dos variables:**
  - `--p`: la distancia en px desde su borde hasta la línea.
  - `--pn`: un número para desfasar las animaciones.
  - Las puede usar cualquier skin.
- **Arreglo de paso en `Timeline.tsx` (afecta a todas las skins):** el relleno de "lo transcurrido" (`.bar-prog`) se calculaba sobre el evento entero. Si la barra empezaba antes del rango visible y se recortaba, el relleno no llegaba a la línea. Ahora se mide sobre la barra dibujada.
- Con `prefers-reduced-motion` no hay golpes ni fogonazo.

## Skin Magia Exedra (3 dic 2026)

La única skin con **dos modos**: chica mágica (por defecto) y bruja. La 1.ª versión (sepia y oro con los marcos dorados de la web oficial; el modo
bruja con marcos de tablero de ajedrez y máquina de escribir) se rehízo el mismo día porque el dueño la veía demasiado parecida a Reverse: 1999 y
los marcos de tablero distraían. Regla de la 2.ª versión: **cada modo con su estética propia de Madoka**, nada de marcos dorados, papel ni
máquina de escribir. En una 3.ª pasada (mismo día) las barras dejaron de parecerse a las de Project SEKAI, se añadió la transformación y se
rehízo el reproductor. En la 4.ª (4 dic) la transformación pasó a un canvas (la de CSS "parecía de Flash"), las gemas pasaron a ser el arte
oficial y en volumen, y la vista previa cambia de modo sola.

- **Modos**: `exMode.ts` guarda el modo (`whengacha:ex-mode`) y marca `<html data-ex-witch>`. En `exedra.css`, chica mágica =
  `html[data-skin="exedra"]:not([data-ex-witch])` y bruja = `html[data-skin="exedra"][data-ex-witch]` (misma especificidad, secciones
  independientes). Fondos: `live`/`tabLive` de la skin (chica mágica) y `EXEDRA_WITCH` (bruja); `SkinPicker` elige según el modo. **Cada modo
  tiene su lista de fondos animados en Wallpaureka**: `FONDOS.exedra` (chica mágica) y `FONDOS.exedrawitch` (bruja, carpeta
  `public/skins/exedrawitch/`; en Wallpaureka, "Magia Exedra · bruja"). Mientras estén vacías se usan los fijos.
- **Interruptor** (menú de skins, `.ex-switch` en `skins.css`): dos mitades, la Soul Gem en la luz y la Grief Seed en la barrera, con los dientes
  de Charlotte entre ellas y un aro que se desliza hasta el modo elegido. Las gemas son las del reproductor (`GemSpin`); en modo bruja la Soul Gem
  se ve llena de negro y se limpia al volver. Con Premium se elige; en la **vista previa** se ve pero no se toca: el modo cambia solo cada 15 s
  (empieza en chica mágica sin animación, `previewExModeNow`; luego `previewExMode`, sin guardar), con la música de muestra de cada modo
  ("Decretum" desde el segundo 18 y "Magia", `EX_TRY` en `SkinPicker`): el mismo reproductor cambia de canción por mensaje (`loadVideoById`),
  sin recargarse (recargarlo hacía que la música volviera con retraso). Al acabar la vista previa (el ratón sale del menú, pasa por "Original" o
  se cierra) se para todo (`endExPreview`). Sus estilos llevan `.skin-panel .ex-switch` y `!important` en fondo y color: el menú y la skin pintan
  todos los botones del menú. Sin textos de ayuda debajo de "Modo" (el dueño no los quiere).
- **Las gemas** (`gemRender.ts`, `GemSpin.tsx`): la Soul Gem de Madoka y la Grief Seed de Gertrud se dibujan como cuerpos de revolución que se
  balancean (±26°): la silueta queda fija y la superficie se desplaza fila a fila, más oscura en los cantos, con la luz fija arriba a la
  izquierda; junto al canto se mezcla con la imagen sin girar para que el contorno no se corte. Más de ±30° no sirve: la imagen es solo la vista
  de frente y en el centro aparecerían los cantos estirados. La Soul Gem se **enturbia** (`corrupt`): humo negro violáceo que sube desde abajo
  solo dentro del cristal (máscara por color: rosa/violeta, no el oro).
- **Transformación** (`exTransform.ts`, un `<canvas class="ex-tf">` a pantalla completa; `exMode.ts` la lanza y la corta): 3,65 s. Hacia bruja:
  penumbra y viñeta que se cierra latiendo, humo que entra en espiral, la Soul Gem se llena de negro y se agrieta (grietas ramificadas al azar,
  recortadas a la forma de la gema), estalla en trozos de su propia imagen con una nube negra y zarcillos que se retuercen, y de dentro sale la
  Grief Seed; luego la Doppel de Madoka y el anillo de runas; la barrera se abre en círculo. Hacia chica mágica: la Grief Seed se agrieta con
  luz rosa y rayos suaves, estalla con un destello anamórfico, la luz cubre la pantalla, nace la Soul Gem con un anillo y caen plumas. Bokeh y
  grano de película por debajo. El modo cambia a 1,5 s con la pantalla tapada y la gema nueva no se mueve hasta 1,8 s: en ese rato la página se
  rehace entera (estilos, fondos, canción) y puede haber algún fotograma lento. Fluidez: todo lo caro se prepara una vez (trozos, anillo de
  runas, rayos, plumas, degradados), sin `shadowBlur` por fotograma, canvas a ×1,25 como mucho. Si la pestaña pasa a segundo plano, cambia ya y
  se quita. Con `prefers-reduced-motion` o fuera de la skin el cambio es inmediato. **Para capturarla** (solo en desarrollo):
  `window.__exTfT = <segundo>` la congela en ese punto (avanzarlo de 1/60 en 1/60 para que las partículas se muevan); ojo con importar
  `exMode.ts` desde la consola tras una recarga en caliente: la app usa la URL con `?t=…` (búscala en `performance.getEntriesByType('resource')`),
  la otra es otra copia del módulo.
- **Chica mágica: skin CLARA** (como Project SEKAI): blanco de cristal, el rosa de Madoka y sus lazos rojos. Tinta `#3a2433`, rosa como texto
  `#b8285f`, rosa de fondo con texto blanco `#c8336f → #a91f55`. Zen Old Mincho (rótulos) y Zen Maru Gothic (texto).
  - **Pestañas**: las Soul Gems de Madoka, Sayaka, Mami y Homura (`sg-madoka/sayaka/mami/homura.webp`, el arte de Mobcast de la wiki de Puella Magi); la elegida, la
    cinta del color de su chica. (Antes eran gemas de mejora de Magia Record, que no son Soul Gems.)
  - **Paneles** blancos con el lazo rojo en la esquina (`bow.svg`, dibujado aquí); **volantes** (fila de semicírculos en CSS) bajo la cabecera,
    bajo la imagen de la ventana del evento, en el pie y en el reproductor.
  - **Botones**: cintas blancas con borde rosa; el principal, la cinta rosa con brillo. Rótulos de sección y cabeceras de la ventana del evento:
    cintas con cola de golondrina (`clip-path`).
  - **Línea de tiempo**: barras de **cinta con cola de golondrina** en los dos extremos (`clip-path` en `.bar` y en `.bar-clip`): borde del color
    del tipo (banner rosa, evento amarillo de Mami, desafío violeta de Homura), cuerpo de raso blanco con pespuntes discontinuos arriba y abajo
    (`.bar-clip::after`), el arte desde 260 px con una máscara de encaje festoneado y un brillo que cruza las barras en curso. El progreso es una
    flecha de luz en la parte baja (`.bar-prog` recortada en flecha) y, donde la cruza "hoy" (`--p`), la Soul Gem del tipo late en la punta,
    pequeña y DEBAJO del texto (`z-index: 1`; encima tapaba letras). Solo `background-image` lleva `!important` en `.bar` (para que la animación
    del brillo pueda mover `background-position`). "Hoy" es la flecha de luz rosa de Madoka.
  - **Fondo**: degradado de amanecer con el rosetón de vitral girando; fondos de pestaña (el cielo de Mitakihara y el campo de flores de Magia Record,
    la sala de los vitrales y capturas de Steam) bajo un velo blanco rosado. **Al cambiar de pestaña**, la página nueva aparece en un círculo de luz que
    crece desde la cabecera (máscara en `::view-transition-new(root)`).
  - Destacados en la carta dorada de gema (`card-gold.webp`). La tarjeta del banner va en ciruela oscuro con texto claro.
- **Bruja: negro con los colores ácidos de Gekidan Inu Curry**: magenta `#ff4fa3`, amarillo `#f2e35c`, menta `#7ef0c8`. Títulos en letra gótica
  (UnifrakturMaguntia, nunca en mayúsculas: en gótica no se leen) con una fila de **runas de bruja** detrás (`runes.ttf`; `contain: inline-size` para
  que no estire el título cuando va en una fila); cinta fina de runas bajo la cabecera (franja quieta en `header::before` y texto que se desliza con `transform` en `header::after`; la cabecera recorta con `overflow-x: clip`. **No animar `text-indent` en el pseudo-elemento**: Chrome no lo repinta y la cinta se veía congelada, 4 dic 2026); títulos de sección con los nombres de las brujas en runas amarillas tenues y, dentro de tarjetas, columnas y ventanas, una fila de lunares (para no repetir la cinta magenta de la cabecera); lunares de Charlotte en lo transcurrido y en la barra de
  progreso; pestañas con el retrato redondo de una bruja (gris salvo la elegida); destacados recortados en estrella como pegatinas; Gertrud y
  Candeloro en los bordes, mariposas de Gertrud cruzando y, en la ventana del evento, dentro de un medallón negro con aro magenta abajo a la
  derecha (sueltas sobre el arte parecían un fallo); Charlotte asomando en el pie; "Magia / Exedra" en gótica en la esquina de la línea de tiempo
  (en móvil, la Grief Seed). En chica mágica la esquina es blanca con halo rosa, el logo y la puntilla (en móvil, la Soul Gem de Madoka); el
  rosetón azul que giraba detrás se quitó el 4 dic. **Al cambiar de pestaña, un fundido suave** (4 dic 2026): la página vieja se apaga hacia un violeta oscuro y la
  nueva sale de ese tono (`::view-transition-old/new(root)`). Antes era el ojo rojo del gacha de Magia Record cerrándose en 9 fotogramas como
  máscara; el dueño lo veía brusco y se quitó (`w-eye.webp` queda sin uso).
  - **Barras**: dientes de Charlotte (zigzag en los extremos con `clip-path`), borde del color del tipo (magenta, amarillo, menta) bajo un relleno
    negro con brillo interior; progreso en lunares; en la punta, una Grief Seed pequeña que gira, también bajo el texto. `skin-contrast.js` mide
    el relleno de `.bar-clip` y no el fondo de `.bar` (que aquí es solo el borde).
- **Reproductor** (`.tv-exedra` en `skins.css`; `.music-dock::before/::after` quedan libres para esta skin):
  - Chica mágica, el **relicario**: marco blanco en arco de capilla (`--tv-bezel-r`/`--tv-screen-r` elípticos) con anillos blanco, oro y rosa, el
    lazo rojo encima (`bow.svg`) y dos cintas rojas que cuelgan a los lados; el rosetón gira detrás de la pantalla al sonar; el título en una
    cinta rosa con cola de golondrina, pespuntes y una perla; botones de perla con aro de oro; motas que suben al sonar; la Soul Gem en volumen
    (`GemSpin`), turbia en pausa y, al sonar, limpia, balanceándose, con un halo redondo que late con `--tv-level` (antes el halo salía cuadrado:
    la `.tv-grille` base lleva `overflow: hidden`).
  - Bruja, el **ojo**: pantalla en forma de ojo con pestañas (`repeating-conic-gradient` en el borde), dientes de Charlotte arriba y abajo, la
    Doppel de Madoka asomando por la esquina (se mece al sonar), una cinta de runas que corre encima, lunares que bajan, el título en una tira
    en zigzag (negra al centro, magenta en los dientes) con letra amarilla y la Grief Seed en volumen que se balancea al sonar. 
- **Música por modo** (4 dic 2026, `SkinMusic.tsx`): `MUSIC.exedra` (chica mágica) y `EXEDRA_WITCH_MUSIC` (bruja), de toda la saga (serie,
  películas, Magia Record, Exedra): pistas de "Music Collection" del canal oficial de Yuki Kajiura, aperturas de ClariS, Kalafina, FictionJunction…
  y la música del juego subida por jugadores. Como los álbumes mezclan ambos bandos, "Toda la banda sonora" usa `all.ids` (pistas sueltas
  barajadas) en vez de listas. En la vista previa no cambia de lista: suena Decretum / Magia (`EX_TRY`), 15 s cada una (la transformación
  empieza a los 14 s para que el modo cambie a los 15,5 s). Con el reproductor abierto, cambiar de modo carga la lista del otro: si sonaba, sigue sonando; si estaba en pausa, queda cargada sin arrancar (`autoRef`, `autoplay=0`).
- **Gemas oficiales** (4 dic): `soulgem.webp` = la Soul Gem de Madoka ("Mobcast Soul Gem (2)" de wiki.puella-magi.net, la que pasó el dueño);
  `sg-madoka/sayaka/mami/homura.webp` = las de Madoka, Sayaka, Mami y Homura de la misma serie; `griefseed.webp` = la Grief Seed de Gertrud (wiki.puella-magi.net,
  `File:Gertrud_Grief_Seed.png`); `w-doppel.webp` = la Doppel de Madoka (Magia Record, `doppel_w/doppel_100100_l.png`). La wiki de Fandom
  responde 403 a las descargas automáticas.
- **Recursos** (`public/skins/exedra/`): web oficial (madoka-exedra.com, `assets_teaser2/img`), Steam (app 2987800) y Magia Record (cerrado en 2024:
  archivo del cliente en github.com/igi712/ma-re-data, `resource/image_native`, recortado de los atlas con sus `.plist`, formatos 0 y 3 de
  TexturePacker). Lista de cada archivo en la cabecera de `exedra.css`, también los que quedaron sin uso desde la 2.ª versión. No hay datamine
  público de Exedra; exedra.wiki prohíbe `/w/` en su robots.txt y The Spriters Resource responde con un desafío de Cloudflare: de ahí no se bajó nada.
- **Pendiente del dueño**: fondos animados con Wallpaureka para cada modo (`exedra` y `exedrawitch` ya están en `SKIN_NAMES`).
- **La tela de la cabecera** (10 dic 2026; dueño: "el trapo de arriba se ve muy repetitivo e IA, tendría que parecer tela de verdad"): antes,
  una fila de semicírculos iguales en CSS (`--g-frill`). Ahora es un raso RENDERIZADO con `scripts/skin-exedra-cloth.py` (numpy + Pillow,
  semilla fija): `cloth.webp` (el cuerpo: pliegues fruncidos de anchura y fondo irregulares que se ladean al bajar, el frunce apretado de la
  jareta arriba, luz difusa y el brillo alargado del satén) y `cloth-hem.webp` (el volante de organza: lóbulos de ancho y caída distintos,
  sombreados como conos que nacen en la costura, el ribete rosa y su sombra sobre la página). Mosaico de 1400 px a 2x: no se ve la repetición.
  La cabecera deja 24 px debajo (`margin-bottom`, en los dos modos para que la página no salte al cambiar) para que el volante cuelgue sin tapar
  nada. Los demás volantes (esquina de la línea de tiempo, ventana del evento, pie) siguen con `--g-frill`: son de 7–8 px.

## Imágenes de las skins en R2 (1 dic 2026)

**Por qué:** Botkeep importa el repositorio de GitHub con un límite de 1000 archivos y 20 MB en total. Con la skin de Project SEKAI el
repositorio llegó a 20,5 MB. De eso, `public/skins/` eran 14 MB y 484 de los 715 archivos, y cada skin añade entre 0,6 y 1,5 MB.

**Cómo funciona:**

- **Fuera de git:** `public/skins/` está en `.gitignore`. La carpeta sigue en el disco: Vite la sirve igual en desarrollo y Wallpaureka escribe ahí los pósters.
- **`npm run skins:sync`** (`scripts/skins-sync.mjs`) sube la carpeta al bucket R2 `whengacha-fondos`, bajo `skins/<skin>/<archivo>`:
  - Es el mismo bucket que los vídeos, que siguen en `<skin>/live-*.mp4`.
  - Sube solo lo nuevo o cambiado: compara el MD5 de cada archivo con el ETag de R2.
  - Va en paralelo, con `npx wrangler r2 object put`, y necesita la sesión de `npx wrangler login`.
  - Opciones: `-- --dry` muestra qué subiría sin subir nada; `-- pjsk` sube una sola skin.
  - Cada archivo lleva `cache-control: public, max-age=86400`, no `immutable`, porque un mismo nombre puede cambiar de contenido.
- **El Worker** (`cloudflare/failover/worker.js`, binding `SKINS`) responde `/skins/*` leyendo el bucket directamente:
  - Devuelve su ETag y responde 304 si el navegador ya la tiene. La respuesta lleva la cabecera `x-whengacha-via: r2`.
  - Si R2 no tiene el archivo, la petición sigue al servidor como cualquier otra.
  - Un primer intento con `fetch` al dominio `fondos.whengacha.site` desde el propio Worker no devolvía nada; con el binding sí funciona.
- **El servidor** (`server/index.mjs`, `proxySkin`): si le llega `/skins/...` y no tiene el archivo, lo trae de R2 con `nativeFetch` y lo sirve desde su propio origen. Las fuentes `.woff2` y los cursores `.cur` necesitan el mismo origen. Esto pasa al entrar por la dirección directa de Botkeep o Render, sin el Worker.
- **Wallpaureka** («Subir a la web») ejecuta `skins:sync` antes del commit.

**Rutina:**

- Al hacer o cambiar una skin: `npm run skins:sync`, y después el commit y el push de siempre.
- La copia de las imágenes está en tu disco y en R2. Las que ya existían antes de este cambio siguen también en el historial de git.

**Calidad:** como ya no cuentan para el límite, las imágenes van a buena calidad. Los 219 pósters de fondos animados que se habían recomprimido a calidad 55 (commit `137921a`) volvieron a su versión anterior, la que había en `fondos-skins/r2/` y en git. No recomprimas imágenes para ahorrar espacio.

## Skin Azur Lane (9 dic 2026)

- **`azurlane.css`**: la interfaz clásica del puerto. Azul marino y acero, placas de cristal azul con filo celeste y el brillo diagonal de los
  botones del juego (`btn_big_*`), el dorado de "BATTLE · ANCHOR AWEIGH" para lo elegido y rombos azules como marcas.
  - **Placas en una sola capa**: el brillo diagonal va dentro del degradado con cortes duros (`--al-blue-g`, `--al-gold-g`…). Como capa aparte
    encima, el texto blanco quedaba sobre un tono más claro y `skin-contrast.js` daba 1,8:1. El tono más claro del azul (#3a73c8) da 4,7:1.
  - **Pestañas**: placas azules con la esquina cortada; la elegida, dorada con el » del juego (`arrow.webp`).
  - **Títulos**: rombo azul y línea celeste que se desvanece. **Cabeceras de la ventana del evento**: placa azul con el canto inclinado.
  - **Destacados**: ficha de nave del astillero (fondo de rareza dorado con rayas, fila de estrellas, franja marina con el nombre).
  - **Ventana del evento**: la cinta dorada "LTD." colgando a la izquierda (a la derecha chocaba con el botón de cerrar).
  - **Esquina de la línea de tiempo**: la placa "BATTLE · ANCHOR AWEIGH" (en móvil, el rombo).
- **Recursos** (`public/skins/azurlane/`, © Manjuu / Yongshi / Yostar): del cliente EN, descargado del CDN oficial con **azlassets 5.4.0**
  (`pip install azlassets`; github.com/nobbyfix/AzurLane-AssetDownloader). Filtro de descarga: `ui/`, `bg/`, `commonbg/`, `loadingbg/`, `frame/`,
  `shiprarity/`, `iconframe/`, `font/`, `mainuibanner/`, `helpbg/` (unos 2,5 GB). Las piezas de interfaz salen en atlas: los sprites sueltos se
  sacaron con UnityPy (objetos `Sprite`; hace falta `UnityPy.config.FALLBACK_UNITY_VERSION = "2022.3.62f3"`, como en azlassets). Lista en la
  cabecera del CSS.
  - Fondos fijos mientras `FONDOS.azurlane` esté vacío: pantallas de inicio de sesión (la clásica, 7.º aniversario, `bg_7`, la carrera y la boda);
    en "Mis gachas", la de Enterprise, quieta. Se dejaron fuera las pantallas con más fanservice: la web es pública.
  - Fuentes: Roboto Condensed y Noto Sans (OFL). El cliente trae BankGthd (Bank Gothic, de pago): no se usa.
- **Reproductor** (`.tv-azurlane` en skins.css): la **consola del puente de mando**. Placa de acero marino con remaches y filo celeste, el vídeo
  en una pantalla con marco de cristal azul, el **radar** arriba a la izquierda (la aguja barre solo mientras suena y el eco parpadea con el
  volumen), el título en una pantalla celeste con el ancla, los botones como rombos azules del puerto y los modos como placas (la elegida, dorada).
  **Música**: Populares = canciones y MV oficiales más vistos (Weigh Anchor!, Eleventh-hour, What You're Made Of…); Todas = recopilaciones de
  jugadores (no hay álbumes "- Topic" del juego), todas con oEmbed 200.
- **Revisión**: `skin-contrast.js` en Línea, Cuadrícula, Filtros, ventana del evento (con retratos), menú de skins con el reproductor, Mis gachas,
  Parches y Tiradas, escritorio y 375 px: sin avisos.
- **2.ª ronda, el mismo día** (dueño: "un poco básica, más assets y que se distinga de las otras"):
  - **La secretaria** (`AlSecretary.tsx`, estilos en `skins.css`, "Azur Lane: la secretaria del puerto"): una de las cuatro clásicas (Belfast,
    Javelin, Laffey, Enterprise; ilustraciones `painting/<nombre>` + `_tex` del CDN, reconstruidas con su malla por azlassets) saluda según la hora
    en un bocadillo como los del juego y suelta otra frase al tocarla. Frases propias, no las voces del juego. ⇄ cambia de secretaria y – la
    recoge (se recuerda). Con ≥ 1600 px va de cuerpo entero en el margen izquierdo (la web mide 1280: no tapa nada); más estrecho, un retrato
    redondo abajo a la izquierda; en móvil no sale. Va en un **portal al `<body>`**: dentro de la cabecera `position: fixed` no se colocaba en la ventana.
    - Las ilustraciones no se bajan con `azl download` y un filtro `painting/…` (filtra bien pero no descarga nada): se bajaron directamente de
      `https://blhxusstatic.yo-star.com/android/resource/<md5>`, con los md5 de su lista de hashes de PAINTING, y luego `azl extract EN -f painting/<nombre>_tex`.
  - **Pestañas con los iconos del menú del puerto** (mainui_atlas: MISSIONS, DOCK, LAB y BUILD), recortados de sus placas.
  - **Insignia Premium** con el holográfico de la rareza UR (antes dorada).
  - **"Hoy"** con el pin naranja del mapa de operaciones; **Banners** con el cubo dorado de BUILD (en el juego, los banners son "construcción").
  - **Termina pronto**: el ancla "Expire Soon" asomando; **completado**: el sello "Clear!" (y sin la opacidad de la base, que apagaba el texto).
  - **Juegos como flotas**: los avatares en el hexágono de las insignias FLEET del muelle.
  - **El mar**: una franja de agua que ondula abajo del todo; el ancla negra del puerto como marca de agua en la esquina de la línea de tiempo;
    Belfast asomando en la ventana de apoyo.
  - Contraste: los rombos ⇄/– y los modos del reproductor pasaron a degradados con cortes duros (el celeste claro de arriba daba 1,35:1); el
    bocadillo oculto lleva `visibility: hidden` (si no, el script medía su texto transparente). Revisado otra vez en las cuatro pestañas, con el
    reproductor abierto y la secretaria hablando, a 2136, 1280 y 375 px: sin avisos.
- **3.ª ronda** (dueño: frases originales en inglés, sin traducir; "me gusta el escáner, lo demás muy básico"):
  - Las frases de la secretaria (`LINES` en `AlSecretary.tsx`) van **siempre en inglés**, como el cliente del juego, en cualquier idioma de la web
    (`lang="en"` en el bocadillo): las líneas originales de la wiki (Login, Idle, Touch, Headpat y misiones) que aportó el dueño; sin Special Touch,
    afinidad ni juramento. El bocadillo dura según la frase (≈ 70 ms por letra, mínimo 6 s).
  - **Reproductor, 2.ª versión** (`.tv-azurlane`): el radar más grande (bisel de latón graduado, anillos, aguja que barre y tres ecos que se encienden
    SOLO cuando la aguja los alcanza y se apagan durante el resto de la vuelta: cada eco anima su propia intensidad `--al-p1…3`, registrada con
    `@property`, con un retraso negativo calculado desde su ángulo; medido en el navegador: valor 1 justo al pasar la aguja); la pestaña "COMMAND RADIO" con piloto (ámbar en espera, verde parpadeante sonando); esquinas doradas de mira **detrás** del marco
    del vídeo; el medidor **SIGNAL** de segmentos que sigue la música (usa `.tv-grille`, que los demás compactos ocultan: hace falta `min-height: 0`,
    `flex: none` y `justify-self: stretch` o queda con ancho 0); los modos como interruptor de dos posiciones; franja de peligro dorada abajo.
    El título va a todo el ancho junto al radar y los rombos bajan a la fila del medidor.
- **4.ª ronda** (10 dic 2026; dueño: "pulir un poco; el mínimo de calidad es el de Persona"). Se volvió a bajar SOLO `ui/` del cliente EN
  (azlassets 5.4.0, filtro `whitelist = ["ui/"]`: 4162 paquetes, 1,8 GB, en una carpeta temporal) y se sacaron con UnityPy los atlas
  `commonui_atlas`, `mainui_atlas`, `eventui_atlas` y `levelmainscene_atlas`:
  - **Barra de recursos del puerto** (`AlResources.tsx`, montado desde `SkinPicker` como la secretaria): petróleo, monedas y gemas en la cápsula
    hexagonal del juego (`res-bg.webp` = res_bg_1920) con DATOS DE VERDAD: eventos y desafíos en curso, banners en curso y códigos disponibles
    de tus juegos (lee `whengacha:v2` cada 20 s). Se oculta por debajo de 760 px.
  - **Placa del comandante** tras la marca (`player-bg.webp` = player_info_bg2_1920) y la barra de experiencia amarilla bajo "WhenGacha"
    (`exp-bar.webp` = player_exp_bar); la cabecera lleva un filo de cristal arriba y dos franjas diagonales tenues.
  - **Botones de la cabecera** como placas oscuras con la esquina cortada; el de skins, con el engranaje de "Settings" del menú lateral
    (`ico-settings.webp`, recortado de right_settings_1920).
  - **Ventanas**: corchetes blancos en las cuatro esquinas de paneles y tarjetas (como limit_bg / item_bg) y una franja diagonal arriba a la
    derecha de las secciones grandes.
  - **Barras en curso**: un brillo celeste que barre de izquierda a derecha cada 5,5 s (`::after`; el `::before` de la base es el canto de color).
  - **Fondo**: más visible (brillo .5 → .66 y el velo marino solo abajo).
  - Contraste (`skin-contrast.js`): las cuatro pestañas sin avisos.
- **Pendiente del dueño**: fondos animados con Wallpaureka (id `azurlane` ya en `SKIN_NAMES`) y `npm run skins:sync` antes del push.
