import type { AppState, Game } from './types'

type Def = Omit<Game, 'wiki'> & { host: string; q: string }

/**
 * Arte oficial de cada juego: la primera captura promocional de su ficha en la App Store (API pública de iTunes, 6 nov 2026; el mismo CDN de Apple que los iconos).
 * Es la portada de "Mis gachas" y el fondo cuando la wiki no da un arte de verdad (en NIKKE daba su logo, "Site-logo.png"). El arte del parche, si lo hay, manda.
 */
const ART: Record<string, string> = {
  genshin: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/8e/55/72/8e557205-b1b4-5862-07a8-ee6c2108d4db/EN-1.jpg/1280x1280bb.jpg',
  hsr: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/61/61/96/616196cd-2cf5-19bd-120b-2bbeec236934/EN-2688_U00d71242-0-4.6KV.jpg/1280x1280bb.jpg',
  zzz: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/3d/92/dc/3d92dca8-5c01-b088-0f22-b7d9c1611aa0/EN-2688-KV.jpg/1280x1280bb.jpg',
  arknights: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/1e/a7/c3/1ea7c3d9-ec9d-5340-cf82-45d5db6c4913/2208-x-1242-1.jpg/1280x1280bb.jpg',
  endfield: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/5b/60/7a/5b607af4-ce8e-a6d6-c696-5a1798ab6171/1-EN.jpg/1280x1280bb.jpg',
  uma: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/3c/07/d9/3c07d9d8-db6c-0ce4-58a0-3f7dc140cdbf/img_55_1.jpg/1280x1280bb.jpg',
  czn: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/ef/ec/2f/efec2ff5-3995-3140-2934-6d597d5f41ff/1_Uc8fc_Ub144__Ud3ec_Uc2a4_Ud130_2556x1179_EN.jpg/1280x1280bb.jpg',
  wuwa: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/39/f8/7a/39f87a03-3782-8f7a-c16a-ad46934d7834/_U82f1_U6587.jpg/1280x1280bb.jpg',
  nikke: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/80/ac/cd/80accdc5-3346-fad7-e931-7acffef7bb68/EN-1206_U22602622.jpg/1280x1280bb.jpg',
  nte: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/74/97/47/7497470d-9893-7c94-1dcd-30ddaf642f16/2208x1242-01.jpg/1280x1280bb.jpg',
  bluearchive: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/ea/92/af/ea92af08-00d5-9c6b-7200-57e010220126/BA__Ub9c8_Ucf13_Uc2a4_Ud06c_Ub9b0_Uc0f701_EN_2208x1242.png/1280x1280bb.jpg',
  fgo: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/b6/dc/aa/b6dcaac0-2c9c-3a9c-c9b5-7f83d30d25a0/Title_iPhone5.5in_nonlabel.png.png/1280x1280bb.jpg',
  limbus: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/7a/8f/f6/7a8ff643-1823-98be-4acd-ff05550ce773/bf4a04d3-aa23-48da-8f74-a1bdce18ab41_EN_2208x1242_px_01.png/1280x1280bb.jpg',
  epic7: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/5f/97/6c/5f976c96-8a73-aa99-b1fa-d7b6ccd4aa05/iOS_EP_2208x1242_EN2.jpg/1280x1280bb.jpg',
  stellasora: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/87/09/6a/87096a4c-18d7-2c82-fc90-3697ef16bf09/_U7248_U672cKV.jpg/1280x1280bb.jpg',
  reverse1999: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/d5/1e/fd/d51efdc0-0d48-66b8-b7df-142c008c2238/1.2868x1320.jpg/1280x1280bb.jpg',
  pgr: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/d0/08/45/d00845a7-d0b0-f0b4-0052-bb8eef86b995/KV1.jpg/1280x1280bb.jpg',
  honkai3: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/a3/a4/90/a3a4909d-781f-dfb9-573b-7cf3d11601ba/EN-2208x1242-1.jpg/1280x1280bb.jpg',
  infinitynikki: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/64/97/17/6497173f-1a90-2150-0bd5-b9f02b3fee6e/2688x1242_Uff08iPhone_U7aef_Uff09.png/1280x1280bb.jpg',
  afkjourney: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/29/ff/d3/29ffd3cb-74af-7408-abf5-2938160186b7/EN_iOS__U6a2a_2688x1242.jpg/1280x1280bb.jpg',
  bd2: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/87/88/56/87885688-e7ce-96f5-af56-f678d5da8b65/250909_BD2__Uc2a4_Ud06c_Ub9b0_Uc0f701_EN_2208x1242.jpg/1280x1280bb.jpg',
  // DNA: sus capturas de la App Store son verticales; key visual oficial horizontal (3840×2160) de su Fandom, "Version CBT1 Full Wallpaper 1".
  dna: 'https://static.wikia.nocookie.net/duetnightabyss/images/9/96/Version_CBT1_Full_Wallpaper_1.jpg/revision/latest/scale-to-width-down/1280',
  // Trickcal: la captura principal de la App Store ("主图", 2868×1320, horizontal).
  trickcal: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/7c/ed/42/7ced4226-f461-0b48-2e65-4eac9cad37da/_U4e3b_U56fe2868-1320-EN.jpg/1280x1280bb.jpg',
  // GFL2, MHO y Bleach (12 nov 2026): primera captura de la App Store (2778×1284, horizontal).
  gfl2: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/2e/99/76/2e99765a-2026-3376-86b1-61104ddf414d/01_U9996_U56fe-ios2778x1284.jpg/1280x1280bb.jpg',
  mho: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/21/e2/80/21e28030-9552-d59e-b2ed-f263a2f46af1/_U5356_U70b9_U56fe-_U4e3bKV-2778x1284-_U82f1_U6587.jpg/1280x1280bb.jpg',
  bleach: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/48/48/0d/48480dda-ba1c-c1f6-3994-16c5d83dcdf5/2778-1284-1.jpg/1280x1280bb.jpg',
  // Onmyoji, Path to Nowhere, Sword of Convallaria y Mongil (13 nov 2026): primera captura de la App Store (horizontal).
  onmyoji: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/b3/96/57/b396579a-d564-7809-8515-ea20d4782ff6/1_U56fe2688x1242.jpg/1280x1280bb.jpg',
  ptn: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/70/12/5a/70125a2c-ba9f-eb90-7fdf-836943e6e21d/a875fcb0-4b3d-44f5-8134-07fae21e2e33_2-_U6a2a_U677f2208x1242.jpg/1280x1280bb.jpg',
  soc: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/21/68/e8/2168e8de-386c-ca73-5793-2c5b8a10d84f/35-_U843d_U7248-_U82f9_U679c-2868x1230.jpg/1280x1280bb.jpg',
  mongil: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/bb/6c/a7/bb6ca74c-24c9-b87f-e4e6-0d47558723be/260901__Ubaac_Uae38_00__Ud0a4_Uc544_Ud2b8_2796x1290_EN.jpg/1280x1280bb.jpg',
  // Suikoden STAR LEAP (13 nov 2026): la ilustración principal de su web oficial (konami.com, "mainv_pc"), sin texto. Sus capturas de la
  // App Store son pantallas de juego con interfaz y como portada se veían raras.
  suikoden: 'https://img.konami.com/games/suikoden/star_leap/s/images/mainv_pc.jpg',
  // Wizardry Variants Daphne (14 nov 2026): sus capturas de la App Store son verticales; la ilustración principal de su web oficial
  // (wizardry.info, "mv_en.png", 3840×2272), servida a 1280 px por el CDN de imágenes de la propia web (i0.wp.com).
  daphne: 'https://i0.wp.com/wizardry.info/wp-content/themes/wizardry-info/assets/img/daphne/mv_en.png?w=1280&ssl=1',
  // Aniimo (14 nov 2026): el fondo de la portada de su web oficial (aniimo.com, "hero-bg"), sin texto. Las capturas de la App Store son verticales.
  aniimo: 'https://kg-web-cdn.akamaized.net/master/official-website/worldx_office_frontend/images/first-page/pc/1p/hero-bg-20261023.webp',
  // StarSavior (16 nov 2026): fondo de la portada de su web oficial (starsavior.com, 2560×1440, sin texto). Las capturas de la App Store llevan rótulos.
  starsavior: 'https://starsavior.com/api/home/en/pc/background-019a75ae-573f-77d9-a224-9a6968fe0ce2.webp',
  // Horizon Walker (19 nov 2026): arte de la biblioteca de Steam (library_hero, sin rótulos; juego +18: se revisó que no es explícita).
  horizonwalker: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/3279780/library_hero.jpg',
  // Persona 5X: el arte de su ficha de Steam (sus capturas de la App Store son maquetas de móvil en vertical).
  persona5x: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/3061570/library_hero.jpg',
  // MAke Drama: MAD (19 nov 2026): fondo de la portada de su web oficial (hero-main-bg, 1920×1080). Juego +18: NUNCA las capturas de Steam
  // (explícitas); las de la App Store son de la interfaz.
  makedrama: 'https://mad.wemadeconnect.com/assets/img/hero/hero-main-bg.png',
  // Fire Emblem Heroes (20 nov 2026): imagen para compartir de su web oficial (fire-emblem-heroes.com, ogp.jpg, 1000×628; lleva el logo).
  feh: 'https://fire-emblem-heroes.com/en/ogp.jpg?date=20211202',
  // Resident Evil Survival Unit (20 nov 2026): imagen para compartir de su web oficial (1280×720). Las capturas de la App Store llevan rótulos.
  resu: 'https://www.residentevil-survivalunit.com/assets/images/en/og_image_20251118.png',
  // Sword Master Story (20 nov 2026): fondo de su página de Steam (page_bg_raw, 1438×810), revisado a mano.
  swordmaster: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/4239590/c83d5fb0ef6bc12c99ab0912b8cab7d1e3050765/page_bg_raw.jpg?t=1794557640',
  azurlane: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/c8/35/66/c83566fd-b5ec-310d-8879-45b2db6e286f/111.jpg/1280x1280bb.jpg',
  // 27 nov 2026. Solo Leveling y Master Duel: captura horizontal de la App Store. Pokémon Masters EX y TCG Pocket: sus capturas son verticales;
  // la imagen para compartir de su web oficial. Dragon Ball Legends: sus capturas de la App Store son verticales; la imagen para compartir de su web
  // oficial (dble.bn-ent.net, ogp.png, 1200×630, lleva el logo).
  dblegends: 'https://dble.bn-ent.net/shared/img/ogp.png',
  sla: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/63/38/f2/6338f209-99be-1a8b-61d0-808c798caf8d/86cee440-35bc-4127-9877-18b550c391e0_IOS_2208x1242_2_EN.jpg/1280x1280bb.jpg',
  masterduel: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/81/67/fe/8167fed4-5512-778c-ca59-62b85daae1fd/iPhone_SS_6.9inch_2868x1320_01.png/1280x1280bb.jpg',
  pmex: 'https://cdn.pokemonmasters-game.com/stylesheets/images/4ff2a1ce05ad1da061ea12b388ae70da987fbcc010d952029a2c9b1b9c36a7a4.jpg',
  ptcgp: 'https://tcgpocket.pokemon.com/images/meta/en/share-fb.jpg',
  // 30 nov 2026. Granblue Fantasy: no está en la App Store de EE. UU.; imagen para compartir de su web oficial (granbluefantasy.jp, ogp.png, 1200×630,
  // lleva el logo). Love and Deepspace: sus capturas de la App Store son verticales y la wiki bloquea el enlace directo; imagen para compartir de su web
  // oficial (loveanddeepspace.infoldgames.com, 1670×1000, la de la versión 6.0 con los cinco protagonistas).
  granblue: 'https://granbluefantasy.com/og/img/path/ogp.png',
  lads: 'https://assets.papegames.com/resources/cdn/20260707/d692d73d8b755244.jpg',
  // Azur Promilia (30 nov 2026): las capturas de la App Store japonesa (id6787982572) son verticales; el arte clave de su web oficial
  // (azurpromilia.jp, la imagen para compartir "poster", 1920×1080, sin texto), en el CDN de Yostar.
  // Morimens (3 dic 2026): las capturas de la App Store son verticales; la imagen "library_hero" de su ficha de Steam (app 3052450, apaisada, sin texto).
  morimens: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/3052450/library_hero.jpg',
  // Magia Exedra (3 dic 2026): primera captura de la App Store de EE. UU. (apaisada, 2208×1242).
  exedra: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/26/13/85/26138503-58e1-66ae-5b5e-e3abb1110c18/01_2208x1242_en.jpg/1280x1280bb.jpg',
  // Cookie Run: Kingdom (10 dic 2026): las capturas de la App Store llevan texto encima; la pantalla de título de la 7.11 de cookierun.wiki
  // (1802×1099, sin texto), la misma CDN que los retratos.
  crk: 'https://cdn.wikimg.net/en/cookierunwiki/images/6/6f/Crk_version_7.11_title_screen.png',
  // CookieRun: OvenBreak (3 dic 2026): segunda captura de la App Store de EE. UU. (apaisada, 2208×1242; la primera es de interfaz).
  ovenbreak: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/5e/27/0d/5e270d64-e384-5f65-bc4a-939d7f1134d4/63993cc6-1a5a-4eab-bc61-a41463d02a77_20240913_CRO__U1109_U1173_U1110_U1169_U110b_U1165__U1109_U1173_U110f_U1173_U1105_U1175_U11ab_U1109_U1163_U11ba_2208x1242_02_en.jpg/1280x1280bb.jpg',
  // Seven Knights Re:BIRTH (1 dic 2026): las capturas de la App Store son verticales; la imagen del aviso oficial del 1,5 aniversario (foro de Netmarble).
  sk7rebirth: 'https://hedwig-cf.netmarble.com/forum-common/tskgb/sk_rebirth_gl/thumbnail/b57d70c004024923a21dedc5de203dc2_1795587148928_d.jpg',
  // BanG Dream! Girls Band Party! (1 dic 2026): primera captura de la App Store (el arte clave, 2208×1242).
  bandori: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/66/2f/90/662f9016-f4c4-84c7-ebb4-5cf40720bda0/fd3957e0-0231-4566-a821-85b303a9f757_new_kv_2208x1242.png/1280x1280bb.jpg',
  // Project Sekai / HATSUNE MIKU: COLORFUL STAGE! (1 dic 2026): primera captura de la App Store de EE. UU. (apaisada, 2796×1290).
  pjsk: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/99/64/18/996418dd-d05e-74c6-acfd-a17730d30a21/SEKAI_Screenshot_May26-3_2796x1290_1_v3.jpg/1280x1280bb.jpg',
  // The Seven Deadly Sins: Origin (1 dic 2026): la primera captura de la App Store (apaisada, 2796×1290).
  sevendso: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/71/d3/06/71d306b1-ccb9-8c04-b72c-03847f00ea85/SDO_iOS_2796x1290_1_EN.jpg/1280x1280bb.jpg',
  // Etheria: Restart (30 nov 2026): capturas de la App Store verticales; el arte de biblioteca de Steam (library_hero, 1920×620, sin texto).
  etheria: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2084970/library_hero.jpg',
  // Petit Planet (4 dic 2026): primera captura de la App Store de EE. UU. (id6776621908, el arte clave apaisado, 1280×591).
  petitplanet: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/fa/66/2f/fa662fd8-fa66-8655-f503-2c43258ae4bf/KV-1.jpg/1280x1280bb.jpg',
  // Duel Links y Tower of Fantasy (6 dic 2026): las capturas de la App Store son verticales; el arte de biblioteca de Steam (library_hero, sin texto).
  duellinks: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/601510/library_hero.jpg',
  tof: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2064650/library_hero.jpg',
  azurpromilia: 'https://webusstatic.yo-star.com/azurpromilia-jp/azurpromilia-jp-official-2026/prod/azurpromiliajpofficial2026/assets/poster-DGAu94FG.jpg',
  // Heaven Burns Red (10 dic 2026): las capturas de la App Store son de interfaz; el arte clave de la web oficial global (1560×873, sin texto).
  hbr: 'https://heavenburnsred.yo-star.com/assets/kv-7e7a3729.jpg',
  // Silver Palace (15 dic 2026): primera captura apaisada de la App Store de EE. UU. (2208×1016; el fondo de la web oficial es un vídeo y
  // las portadas de sus avisos llevan el rótulo encima).
  silverpalace: 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/7f/7c/c8/7f7cc879-ce43-ba4d-4c80-aaa68dbe8de0/01.jpg/1280x1280bb.jpg',
}

const def = (id: string, name: string, short: string, publisher: string, color: string, color2: string, patchCycleDays: number,
  host: string, q: string, api?: Game['api'], logo?: string, wallpaper?: string): Game =>
  ({ id, name, short, publisher, color, color2, patchCycleDays, api, logo, wallpaper, art: ART[id], soon: !api, wiki: { host, q } } satisfies Omit<Def, 'host' | 'q'> & { wiki: Game['wiki'] })

export const CATALOG: Game[] = [
  def('genshin', 'Genshin Impact', 'GI', 'HoYoverse', '#4fc3f7', '#1a3a6b', 42, 'genshin-impact.fandom.com', 'Genshin Impact', 'genshin', 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/15/9e/b1/159eb1a7-fc58-2b43-b330-c5e619a77e2d/AppIcon-0-0-1x_U007epad-0-1-85-220.png/256x256bb.jpg'),
  def('hsr', 'Honkai: Star Rail', 'HSR', 'HoYoverse', '#b388ff', '#3b1f6e', 42, 'honkai-star-rail.fandom.com', 'Honkai: Star Rail', 'starrail', 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/fd/65/dc/fd65dc18-c4b6-7b64-8266-a423f3f113e0/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  def('zzz', 'Zenless Zone Zero', 'ZZZ', 'HoYoverse', '#ffb74d', '#6b3a0f', 42, 'zenless-zone-zero.fandom.com', 'Zenless Zone Zero', 'zenless', 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/c8/ee/27/c8ee2769-fe15-e1ea-aeb7-2247a535767a/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  def('arknights', 'Arknights', 'AK', 'Hypergryph', '#90a4ae', '#2c3b44', 0, 'arknights.wiki.gg', 'Arknights', 'arknights', 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/3f/73/04/3f73045c-331c-5c64-1fea-af3472329311/AppIcon-1x_U007emarketing-0-8-0-85-220-0.png/256x256bb.jpg', 'Wallpaper-Arknights.jpg'),
  def('endfield', 'Arknights: Endfield', 'EF', 'Hypergryph', '#aed581', '#355018', 42, 'endfield.wiki.gg', 'Endfield', 'endfield', 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/5e/a4/53/5ea453a8-f819-f42e-aae4-28f21b8c7166/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  def('uma', 'Umamusume: Pretty Derby', 'UMA', 'Cygames', '#ff8fb8', '#7a2a52', 0, 'umamusume.fandom.com', 'Umamusume Pretty Derby', 'uma', 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/6f/34/5e/6f345e3d-0ed8-96bb-510f-bc96163537b7/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  def('czn', 'Chaos Zero Nightmare', 'CZN', 'Smilegate', '#c084fc', '#3b1a5a', 0, 'chaos-zero-nightmare.fandom.com', 'Chaos Zero Nightmare', 'czn', 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/68/c8/8b/68c88b02-fc6a-0340-a219-11205cdad9dd/AppIcon-0-0-1x_U007emarketing-0-11-0-85-220.png/256x256bb.jpg'),
  def('wuwa', 'Wuthering Waves', 'WW', 'Kuro Games', '#4dd0e1', '#0f4a52', 42, 'wutheringwaves.fandom.com', 'Wuthering Waves', 'wuwa', 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/cd/8a/a7/cd8aa70c-a4e4-e303-37e3-5d7e735f0834/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  def('nikke', 'Goddess of Victory: Nikke', 'NK', 'Shift Up', '#f06292', '#6b1f3a', 0, 'nikke-goddess-of-victory-international.fandom.com', 'Goddess of Victory: Nikke', 'nikke', 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/f3/76/62/f376627d-7f96-b269-c635-34ddb704ec48/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  def('nte', 'Neverness to Everness', 'NTE', 'Hotta Studio', '#e879f9', '#5a1f66', 0, 'neverness-to-everness.fandom.com', 'Neverness to Everness', 'nte', 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/1a/c8/10/1ac810d0-d997-13f8-0f0e-adb3a9d961c8/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  def('bluearchive', 'Blue Archive', 'BA', 'Nexon', '#64b5f6', '#1b3f78', 0, 'bluearchive.fandom.com', 'Blue Archive', 'bluearchive', 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/41/94/4a/41944af3-4f15-7599-0cdf-12ae5a303af1/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  def('fgo', 'Fate/Grand Order', 'FGO', 'Aniplex', '#ffd54f', '#6b5410', 0, 'fategrandorder.fandom.com', 'Fate/Grand Order', 'fgo', 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/ea/6d/d5/ea6dd513-7d32-a13e-a82d-b626c326cb9d/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  def('limbus', 'Limbus Company', 'LC', 'Project Moon', '#ef5350', '#6b1a1a', 0, 'limbuscompany.wiki.gg', 'Limbus Company', 'limbus',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/a2/da/69/a2da69d5-b519-3e85-9d42-748d267afa87/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg',
    // Sus capturas de la App Store son todas de interfaz: de fondo, el banner oficial del 3.er aniversario (wiki.gg).
    'Limbus Company 3rd Anniversary Banner.png'),
  def('epic7', 'Epic Seven', 'E7', 'Smilegate', '#ffb74d', '#5c3a0e', 0, 'epic-seven.fandom.com', 'Epic Seven', 'epic7',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/d5/a1/dd/d5a1dde1-7ebd-cb28-a1ae-1e6e5badd323/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  def('stellasora', 'Stella Sora', 'SS', 'Yostar', '#7986cb', '#252a5c', 0, '', 'Stella Sora', 'stellasora',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/43/cc/98/43cc9858-4e32-dc8a-3190-f1f5d03f4431/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  def('reverse1999', 'Reverse: 1999', 'R99', 'Bluepoch', '#80cbc4', '#1f4743', 0, 'reverse1999.fandom.com', 'Reverse: 1999', 'reverse1999',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/1c/61/94/1c619430-4d7c-80cd-c7b4-feaec9d113ff/AppIcon-1x_U007emarketing-0-8-0-85-220-0.png/256x256bb.jpg'),
  def('pgr', 'Punishing: Gray Raven', 'PGR', 'Kuro Games', '#e57373', '#5c1f24', 42, 'punishing-gray-raven.fandom.com', 'Punishing: Gray Raven', 'pgr',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/f2/db/86/f2db8629-a697-d3a8-345c-16e1cc9c6f89/AppIcon-1x_U007emarketing-0-8-0-85-220-0.png/256x256bb.jpg'),
  def('honkai3', 'Honkai Impact 3rd', 'HI3', 'HoYoverse', '#f48fb1', '#5e2340', 0, 'honkaiimpact3.fandom.com', 'Honkai Impact 3rd', 'honkai3',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/20/4b/e7/204be75d-5108-d55b-eac2-3dac080e7f3e/AppIcon-1x_U007emarketing-0-10-0-85-220-0.png/256x256bb.jpg'),
  // BrownDust2: avisos oficiales de browndust2.com (src/sources/bd2.ts). Actualiza cada 2 semanas (miércoles).
  def('bd2', 'BrownDust2', 'BD2', 'Neowiz', '#d4a373', '#4a2c17', 14, '', 'BrownDust2', 'bd2',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/11/b3/f8/11b3f84d-1f7e-67a7-7b85-916916f5743d/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Azur Lane: avisos de mantenimiento de su web oficial (src/sources/azurlane.ts) + tuits oficiales por Discord; retratos enlazados de su wiki (alIcon).
  // AFK Journey: su wiki de Fandom (src/sources/afkjourney.ts). Sin códigos: la wiki no mantiene una lista fiable.
  def('afkjourney', 'AFK Journey', 'AFKJ', 'Farlight', '#e9c46a', '#3d3215', 0, 'afk-journey.fandom.com', 'AFK Journey', 'afkjourney',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/21/90/d2/2190d26d-73b6-74eb-9986-0eec5d7371bd/AppIcon-Global-1x_U007emarketing-0-8-0-85-220-0.png/256x256bb.jpg'),
  // Infinity Nikki: wiki de Fandom + anuncios oficiales por Discord (src/sources/infinitynikki.ts).
  def('infinitynikki', 'Infinity Nikki', 'IN', 'Infold Games', '#f8a5c2', '#5e2a44', 0, 'infinity-nikki.fandom.com', 'Infinity Nikki', 'infinitynikki',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/9f/db/73/9fdb7374-823a-a5e8-a9fd-2bd7cee2dd34/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Duet Night Abyss: Game8 (eventos, banners Myriad, códigos) + anuncios oficiales por Discord (src/sources/dna.ts). Wiki de Fandom solo para iconos.
  def('dna', 'Duet Night Abyss', 'DNA', 'Pan Studio', '#9fa8da', '#232a4d', 42, 'duetnightabyss.fandom.com', 'Duet Night Abyss', 'dna',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/3e/81/2f/3e812f32-2d87-8a2e-813e-d43b4e5bf1b4/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg', 'Version CBT1 Full Wallpaper 1.jpg'),
  // Trickcal: Chibi Go: banners y códigos de lootandwaifus + tuits oficiales de @trickcal_en por Discord (eventos y horas exactas; src/sources/trickcal.ts).
  def('trickcal', 'Trickcal: Chibi Go', 'TC', 'Epid Games', '#ffcc80', '#5a3a1a', 0, '', 'Trickcal: Chibi Go', 'trickcal',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/c4/dc/00/c4dc00ed-ef86-686b-0446-bbd6da0239b9/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Girls' Frontline 2: Exilium: IOP Wiki (eventos con hora exacta y recompensas, banners; también para retratos e iconos). Códigos por Discord (src/sources/gfl2.ts).
  def('gfl2', "Girls' Frontline 2: Exilium", 'GFL2', 'Sunborn', '#ffca28', '#3d3214', 0, 'iopwiki.com', "Girls' Frontline 2", 'gfl2',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/e2/e9/42/e2e942a6-474b-de24-3e8c-87e6f9d10525/AppIcon-1x_U007emarketing-0-8-0-85-220-0.png/256x256bb.jpg'),
  // Monster Hunter Outlanders: GameWith (eventos, banners, temporada, códigos) + códigos de Game8 (src/sources/mho.ts).
  def('mho', 'Monster Hunter Outlanders', 'MHO', 'Capcom · TiMi', '#9ccc65', '#2c3d17', 0, '', 'Monster Hunter Outlanders', 'mho',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/00/73/e0/0073e0c8-a9e4-1956-8966-f83a136ee71e/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Onmyoji: "Events/Global" de su wiki de Fandom (src/sources/onmyoji.ts). Sin códigos ni recompensas (sin fuente).
  def('onmyoji', 'Onmyoji', 'ONM', 'NetEase', '#e57373', '#3d1214', 0, 'onmyoji.fandom.com', 'Onmyoji', 'onmyoji',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/43/0c/51/430c51e8-47b8-7fe1-97cb-efe0b895c33a/AppIcon-1x_U007emarketing-0-7-0-85-220.png/256x256bb.jpg'),
  // Path to Nowhere: portada de su wiki.gg (eventos, arrestos, Sinners nuevos) + códigos de PocketGamer (src/sources/ptn.ts).
  def('ptn', 'Path to Nowhere', 'PtN', 'Aisno Games', '#ef9a9a', '#3a1518', 0, 'pathtonowhere.wiki.gg', 'Path to Nowhere', 'ptn',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/7b/fa/92/7bfa928f-7101-b5f3-812d-94c66bf4741c/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Sword of Convallaria: GameWith + avisos oficiales de XD + códigos de PocketGamer (src/sources/soc.ts). Su wiki.gg apenas tiene contenido.
  def('soc', 'Sword of Convallaria', 'SoC', 'XD', '#d4b26a', '#30260f', 0, 'swordofconvallaria.wiki.gg', 'Sword of Convallaria', 'soc',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/1d/d3/47/1dd34725-b946-1b9c-15ef-8b2600bf82ff/AppIcon-1x_U007emarketing-0-11-0-85-220-0.png/256x256bb.jpg'),
  // MONGIL: STAR DIVE: banners de Prydwen + códigos de PocketGamer; eventos por Discord (src/sources/mongil.ts). Wiki.gg para los retratos.
  def('mongil', 'MONGIL: STAR DIVE', 'MSD', 'Netmarble', '#80deea', '#143840', 0, 'mongil.wiki.gg', 'MONGIL: STAR DIVE', 'mongil',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/5f/7f/cd/5f7fcd25-7377-4c5e-b9d3-31da50600807/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Suikoden STAR LEAP (solo Japón, JST): banners, Event RPG con recompensas, regalos y Transient Chamber de Kaiden.gg (src/sources/suikoden.ts).
  // Sin códigos: el juego no tiene canje. Retratos desde la propia fuente (sin wiki).
  def('suikoden', 'Suikoden STAR LEAP', 'SSL', 'Konami', '#e0b45a', '#3a2a10', 0, '', 'Suikoden STAR LEAP', 'suikoden',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/47/c6/9a/47c69aa8-4c29-c992-cf98-6bb165472253/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Wizardry Variants Daphne: feed RSS oficial de wizardry.info (banners, eventos y campañas en JST, con recompensas), retratos de su lista
  // oficial de aventureros y códigos de PocketGamer (src/sources/daphne.ts). Un solo servidor mundial. Sin wiki utilizable (wizardry.wiki.gg es
  // de toda la saga y pone una barrera anti-bots).
  def('daphne', 'Wizardry Variants Daphne', 'WVD', 'Drecom', '#c9a45c', '#2a2117', 0, '', 'Wizardry Variants Daphne', 'daphne',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/a8/49/da/a849da17-e4fd-40e5-535a-1b126e314d6c/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Aniimo: avisos oficiales de Steam (horas exactas de Europe, Americas y Apac; Lightweave, el gacha de trajes; temporadas) + eventos de Game8
  // con recompensas e iconos + códigos de Game8 (src/sources/aniimo.ts). Tres regiones (servers.ts).
  def('aniimo', 'Aniimo', 'ANI', 'Pawprint Studio', '#7cc7a1', '#173037', 0, '', 'Aniimo', 'aniimo',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/71/69/87/716987bc-c98f-d85e-1803-e96f08e1a067/FPX_AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // StarSavior: avisos oficiales de Steam (horas exactas en UTC: eventos, banners, Cosmo Gate, Guild Defense, Gauntlet, Overload Cube y lo anunciado)
  // + banners de Prydwen + códigos de PocketGamer (src/sources/starsavior.ts). Servidores Global y Asia con el mismo horario (UTC).
  def('starsavior', 'StarSavior', 'SSV', 'Studiobside', '#8fb4ff', '#1b2350', 0, '', 'StarSavior', 'starsavior',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/03/41/8c/03418cef-3e90-3737-3f01-de3bdcce0e4c/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Horizon Walker: notas de parche oficiales de Steam (horas exactas en KST: eventos, Special Search de Vanguards y armas, logins) + tiendas de
  // evento, retratos e iconos de gacha.gg + códigos de ucngame (src/sources/horizonwalker.ts). Un solo servidor (KST).
  def('horizonwalker', 'Horizon Walker', 'HZW', 'Gentlemaniac', '#f0b64a', '#2a1d3d', 14, '', 'Horizon Walker', 'horizonwalker',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/31/b5/83/31b583bf-10b9-f689-d624-fb1b363d6134/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Persona 5: The Phantom X: avisos oficiales de Steam (eventos, contratos, logins con sus tiradas, Phantom Pass) + retratos de Prydwen
  // (src/sources/persona5x.ts). Un solo servidor global (horas en UTC); actualización cada 2 semanas (miércoles).
  def('persona5x', 'Persona 5: The Phantom X', 'P5X', 'SEGA / Atlus', '#e53935', '#3a0c0c', 14, '', 'Persona 5: The Phantom X', 'persona5x',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/6b/5b/5c/6b5b5cea-e723-ec1f-0512-ed566378062e/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // MAke Drama: MAD: datos del juego de MAD Viewer (eventos con recompensas, banners Rate-Up, retratos e iconos; horas exactas en KST) + códigos de
  // lootandwaifus (src/sources/makedrama.ts). Un solo servicio para todas las regiones (KST).
  def('makedrama', 'MAke Drama: MAD', 'MAD', 'Wemade Connect', '#ff7eb6', '#3a1838', 14, '', 'MAke Drama: MAD', 'makedrama',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/57/cb/23/57cb236d-afb7-a4a8-8f2f-8ea97fd4798a/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Fire Emblem Heroes: tablas Cargo de su wiki (feheroes.fandom.com, horas exactas en UTC): banners con sus héroes, eventos con recompensas, Arena,
  // Aether Raids, versiones y lo que ya está cargado de los días siguientes (src/sources/feh.ts). Un solo servidor mundial. Sin códigos de canje.
  def('feh', 'Fire Emblem Heroes', 'FEH', 'Nintendo', '#e8c15a', '#2a2350', 0, 'feheroes.fandom.com', 'Fire Emblem Heroes', 'feh',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/96/db/1c/96db1c94-c09f-e15b-0ebb-c7f269a6beb6/AppIcon-0-0-1x_U007emarketing-0-7-0-85-220.png/256x256bb.jpg'),
  // Solo Leveling: ARISE: avisos oficiales del foro de Netmarble (eventos y banners Rate Up, horas UTC+0; fin real de cada mantenimiento) + códigos de
  // PocketGamer (src/sources/sla.ts). Retratos de su wiki de Fandom.
  def('sla', 'Solo Leveling: ARISE', 'SLA', 'Netmarble', '#7c8cff', '#141a3d', 28, 'solo-leveling-arise.fandom.com', 'Solo Leveling: ARISE', 'sla',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/46/20/37/46203761-c3c5-ea96-a101-13625065b67d/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Pokémon Masters EX: avisos oficiales (hora exacta en PT) + Serebii (los próximos, destacados con retrato) (src/sources/pmex.ts). Sin códigos.
  def('pmex', 'Pokémon Masters EX', 'PMEX', 'DeNA', '#ffcb3d', '#1d3570', 0, '', 'Pokémon Masters EX', 'pmex',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/20/74/50/207450ae-f3f0-cc6e-da09-2cbe9a6090b1/KenyaAppIcon-1x_U007emarketing-0-8-0-85-220-0.png/256x256bb.jpg'),
  // Yu-Gi-Oh! Master Duel: API de masterduelmeta.com (packs con hora exacta y eventos de sus noticias) (src/sources/masterduel.ts). Sin códigos.
  def('masterduel', 'Yu-Gi-Oh! Master Duel', 'YGOMD', 'Konami', '#c9a227', '#2a1640', 0, '', 'Yu-Gi-Oh! Master Duel', 'masterduel',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/7a/3b/45/7a3b450d-accc-a441-5fb1-8bf288766a63/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Dragon Ball Legends: dblegends.net (banners y eventos con hora exacta, destacados con retrato) (src/sources/dblegends.ts). Sin códigos.
  def('dblegends', 'Dragon Ball Legends', 'DBL', 'Bandai Namco', '#ff9a2e', '#3a1508', 0, '', 'Dragon Ball Legends', 'dblegends',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/cf/d8/23/cfd82328-b684-41ae-2a49-9910f12c732a/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Pokémon TCG Pocket: expansiones de pokemon-zone.com (la próxima con hora exacta) + eventos de Game8 (src/sources/ptcgp.ts). Sin códigos.
  def('ptcgp', 'Pokémon TCG Pocket', 'PTCGP', 'The Pokémon Company', '#5ec8f2', '#14325a', 0, '', 'Pokémon TCG Pocket', 'ptcgp',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/cc/36/be/cc36be7e-34a8-367e-5ebb-343175027e2a/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Granblue Fantasy: portada y páginas de evento de gbf.wiki (eventos con hora exacta; la promoción de la gacha con sus destacados) (src/sources/granblue.ts). Sin códigos.
  def('granblue', 'Granblue Fantasy', 'GBF', 'Cygames', '#5fb4e8', '#13314f', 0, '', 'Granblue Fantasy', 'granblue',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/be/a3/af/bea3afc0-e676-0bde-863c-64a08a226375/AppIcon-0-0-1x_U007ephone-0-1-0-85-220.png/256x256bb.jpg'),
  // Love and Deepspace: portada y páginas de su wiki (loveanddeepspace.wiki.gg): banners con sus recuerdos, eventos con hora por servidor,
  // recompensas de los logins y códigos (src/sources/lads.ts).
  def('lads', 'Love and Deepspace', 'LADS', 'Infold', '#e57fb0', '#2b1838', 0, '', 'Love and Deepspace', 'lads',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/d8/27/92/d82792d3-e894-b061-1473-b9e805b35a25/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Azur Promilia (30 nov 2026, solo Asia: JP/KR/TW/CN; global en 2027): calendario de su wiki japonesa (azurpromilia.wikiru.jp: horas exactas
  // en JST de banners y eventos) + banners en curso y anunciados, retratos y códigos de Game8 Japón (src/sources/azurpromilia.ts). Un solo horario (JST).
  def('azurpromilia', 'Azur Promilia', 'AP', 'Manjuu', '#5eb3f0', '#1d3c66', 0, '', 'Azur Promilia', 'azurpromilia',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/2f/c5/46/2fc54681-40d6-6023-3c07-52355cf6c2a3/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Etheria: Restart (30 nov 2026): notas de parche oficiales de Steam (horas exactas: banners de Animus, eventos, temporadas de arena y modos
  // rotatorios) + retratos de Prydwen + códigos de PocketGamer (src/sources/etheria.ts). Tres servidores (Global, Asia, Europa: servers.ts).
  def('etheria', 'Etheria: Restart', 'ER', 'XD', '#8f9bff', '#1d2148', 21, '', 'Etheria: Restart', 'etheria',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/48/d8/16/48d81675-f1c4-cc59-adb5-ef5d295d09ec/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // The Seven Deadly Sins: Origin (1 dic 2026): avisos oficiales de su web (7origin.netmarble.com: uno por banner y por evento, con imagen, periodo
  // en UTC y recompensas) + aviso de versión (temporada de ranking, sectores semanales, códigos) (src/sources/sevendso.ts). Un solo servidor (UTC).
  def('sevendso', 'The Seven Deadly Sins: Origin', '7DSO', 'Netmarble', '#e0a63f', '#2a1a12', 21, '', 'The Seven Deadly Sins: Origin', 'sevendso',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/4e/74/d6/4e74d6d8-989b-a620-334a-75b3f10f5f9d/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // HATSUNE MIKU: COLORFUL STAGE! (Project Sekai EN, 1 dic 2026): base de datos maestra del cliente EN (Sekai-World; eventos y gachas con hora exacta,
  // también los ya cargados que aún no empiezan) + imágenes del espejo asset3.pjsekai.moe (src/sources/pjsk.ts). Un solo servidor (horas UTC).
  def('pjsk', 'HATSUNE MIKU: COLORFUL STAGE!', 'PJSK', 'SEGA / Colorful Palette', '#33ccbb', '#123a3a', 0, '', 'Project Sekai', 'pjsk',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/89/2a/bf/892abfe4-c31b-f7ac-5750-34494e386282/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // BanG Dream! Girls Band Party! (servidor EN, 1 dic 2026): Bestdori (eventos, gachas y cartas con horas exactas por servidor e imágenes del cliente)
  // (src/sources/bandori.ts). Un solo servidor EN (horas exactas).
  def('bandori', 'BanG Dream! Girls Band Party!', 'GBP', 'Bushiroad', '#ff3377', '#3a1024', 0, '', 'BanG Dream! Girls Band Party!', 'bandori',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/19/66/63/19666357-eacf-072d-d86f-a46bb2355559/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Seven Knights Re:BIRTH (1 dic 2026): avisos oficiales del foro de Netmarble (un aviso por evento y por banner, con imagen y recompensas; horas
  // reales de los mantenimientos) + retratos de GameWith (src/sources/sk7rebirth.ts). Un solo servidor (UTC).
  def('sk7rebirth', 'Seven Knights Re:BIRTH', '7KR', 'Netmarble', '#f5b942', '#2b1d0e', 14, '', 'Seven Knights Re:BIRTH', 'sk7rebirth',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/c4/c4/49/c4c449d0-46f2-b630-2814-70b687d1365c/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Morimens (3 dic 2026): Kaiden.gg (eventos y banners con sus destacados y retratos; todo cambia a las 09:00 UTC+8), avisos oficiales de Steam
  // (versión con su mantenimiento y recompensas de cada evento) y códigos de morimens.rest (src/sources/morimens.ts). Un solo servidor global (UTC+8).
  def('morimens', 'Morimens', 'MO', 'Qookka / B.I.A.V. Studio', '#9fb4d9', '#1c2233', 28, '', 'Morimens', 'morimens',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/fc/2d/99/fc2d99a1-48d9-652b-d023-9f75471fe880/AppIcon-1x_U007emarketing-0-8-0-85-220-0.png/256x256bb.jpg'),
  // Magia Exedra (global, 3 dic 2026): exedra.wiki (listas de Fate Weaves y eventos con horas exactas UTC+9, recompensas de cada evento y
  // retratos de los Kioku) y las versiones de sus avisos de Steam (src/sources/exedra.ts). Un solo servidor global (UTC+9).
  def('exedra', 'Madoka Magica Magia Exedra', 'MEX', 'Aniplex / Pokelabo', '#f28cb8', '#3a1430', 14, '', 'Magia Exedra', 'exedra',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/2b/99/17/2b991774-3ecb-0b0b-80dd-bf0209eeb93e/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // CookieRun: OvenBreak (3 dic 2026): cookierun.wiki (lista de actualizaciones y notas de parche, copia de los avisos oficiales, horas GMT+9) y
  // los cupones de PocketGamer (src/sources/ovenbreak.ts). Un solo servidor global (GMT+9).
  def('ovenbreak', 'CookieRun: OvenBreak', 'CROB', 'Devsisters', '#f5a23c', '#3a230c', 32, '', 'CookieRun: OvenBreak', 'ovenbreak',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/37/b9/b8/37b9b81c-28ae-3de2-1d8f-b043b45065ca/AppIcon-0-0-1x_U007epad-0-11-0-85-220.png/256x256bb.jpg'),
  // Cookie Run: Kingdom (10 dic 2026): cookierun.wiki (lista de actualizaciones, banners globales con fin exacto en UTC y retratos, eventos con
  // recompensas) y los códigos de PocketGamer (src/sources/crk.ts). Un solo servidor global (GMT+9); una actualización cada 4 semanas.
  def('crk', 'Cookie Run: Kingdom', 'CRK', 'Devsisters', '#e9b949', '#3d2412', 28, '', 'Cookie Run: Kingdom', 'crk',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/a6/f5/27/a6f5277a-71a8-8d3d-f75f-5bfbad9cbdf3/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Petit Planet (4 dic 2026): avisos oficiales de HoYoLAB (banners de Starsea Call y eventos con su periodo) y códigos de Game8
  // (src/sources/petitplanet.ts). Cuatro servidores como los demás de HoYoverse (servers.ts). Iconos de su wiki de Fandom.
  def('petitplanet', 'Petit Planet', 'PP', 'HoYoverse', '#8bd17c', '#2f5a3a', 0, 'petit-planet.fandom.com', 'Petit Planet', 'petitplanet',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/09/f6/31/09f63116-76ce-de1a-aa94-d251a327adc8/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'),
  // Yu-Gi-Oh! Duel Links (6 dic 2026): API de duellinksmeta.com (cajas con hora exacta, eventos y torneos del juego con su fin exacto) (src/sources/duellinks.ts).
  // Un solo servidor mundial. Sin códigos (Konami no los usa en Duel Links).
  def('duellinks', 'Yu-Gi-Oh! Duel Links', 'YGODL', 'Konami', '#3d8bff', '#121a3d', 0, '', 'Yu-Gi-Oh! Duel Links', 'duellinks',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/40/73/f7/4073f7e0-0cb0-52ac-c4eb-8b87cdbb87b1/AppIcon-0-0-1x_U007emarketing-0-8-85-220.png/256x256bb.jpg'),
  // Tower of Fantasy (6 dic 2026): su wiki de Fandom (eventos y banners de arma con hora, ajustada a los avisos oficiales en UTC) + versiones de Steam
  // + códigos de la wiki (src/sources/tof.ts). Servidor estándar (el "Warp" no tiene gacha). Versión cada ~6 semanas.
  def('tof', 'Tower of Fantasy', 'ToF', 'Hotta Studio', '#5ad0e6', '#13263a', 42, 'toweroffantasy.fandom.com', 'Tower of Fantasy', 'tof',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/68/f8/c5/68f8c533-4fe2-dab2-acec-36bfd7e86a85/AppIcon-1x_U007emarketing-0-8-0-85-220-0.png/256x256bb.jpg'),
  // `wip`: mientras su copia no tenga eventos vigentes, sale como "En construcción" y no se puede seguir.
  // Resident Evil Survival Unit y Sword Master Story: sin web de avisos con fechas (src/sources/mobilegames.ts). Parche de la App Store, códigos y,
  // si el dueño sigue sus anuncios, eventos por Discord (canales "resu" y "swordmaster"). Sword Master Story: también Steam en cuanto publique avisos.
  { ...def('resu', 'Resident Evil Survival Unit', 'RESU', 'JOYCITY', '#c9a24a', '#1f2a33', 0, '', 'Resident Evil Survival Unit', 'resu',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/0e/f7/c1/0ef7c171-e955-2473-351d-3e39caaedfad/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'), wip: true },
  { ...def('swordmaster', 'Sword Master Story', 'SMS', 'SuperPlanet', '#7fb2ff', '#2b1f4a', 0, '', 'Sword Master Story', 'swordmaster',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/de/41/4b/de414bc6-326d-5c77-d571-e0c0c604b6c6/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'), wip: true },
  // BLEACH: Soul Resonance: códigos de game.guide; eventos y banners solo por Discord (canal "bleach"; src/sources/bleach.ts).
  { ...def('bleach', 'BLEACH: Soul Resonance', 'BSR', 'Nuverse', '#ff8a65', '#3e1c12', 0, '', 'BLEACH: Soul Resonance', 'bleach',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/1c/63/de/1c63de28-b001-b1c3-ecb6-7fb9895ae0c1/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'), wip: true },
  { ...def('azurlane', 'Azur Lane', 'AL', 'Yostar', '#90caf9', '#1d3a5f', 0, '', 'Azur Lane', 'azurlane',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/7d/73/87/7d738738-3260-25a4-89f5-e8d1ddd36054/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'), wip: true },
  // Heaven Burns Red (Yostar, global desde el 15 nov 2024): micrositios de campaña de su web oficial + avisos de X (a mano hasta conectar el Discord,
  // canal "hbr") en src/sources/hbr.ts; retratos de su wiki de Fandom.
  { ...def('hbr', 'Heaven Burns Red', 'HBR', 'Yostar', '#ef5350', '#2a1420', 0, 'heavenburnsred.fandom.com', 'Heaven Burns Red', 'hbr',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/de/a9/68/dea968c9-f795-3b9e-65de-a10650a9bfa8/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.jpg'), wip: true },
  // Silver Palace (Elementa, mundial desde el 14 dic 2026): API de noticias de su web oficial (eventos y banners con periodo, destacados y
  // recompensas) + lo anunciado en su calendario de versión (src/sources/silverpalace.ts). Cuatro servidores como HoYoverse (servers.ts);
  // retratos de su wiki de Fandom. Versiones de unas 6 semanas (la 1.0, del 14 dic al 25 ene).
  def('silverpalace', 'Silver Palace', 'SP', 'Elementa', '#9fa8da', '#221d3d', 42, 'silverpalace.fandom.com', 'Silver Palace', 'silverpalace',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/ab/53/2d/ab532d4c-7950-9ce0-b6f6-2814953d8805/AppIcon-0-0-1x_U007emarketing-0-4-85-220.png/256x256bb.jpg'),
]

export const initialState = (): AppState => ({
  tracked: [],
  customGames: [],
  events: [],
  patches: [],
  codes: {},
  done: {},
  copied: {},
  codeSeen: {},
  synced: {},
  notify: false,
  leadHours: 24,
  planner: {},
  servers: {},
  timers: [],
  skipped: {},
})
