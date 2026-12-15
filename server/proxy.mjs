// Proxy con caché hacia las fuentes de datos de WhenGacha.
// Lo usan tanto el servidor de producción (server/index.mjs) como el servidor de desarrollo de Vite.
import { promisify } from 'node:util'
import { gzip as gzipCb } from 'node:zlib'
import https from 'node:https'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const gzip = promisify(gzipCb)
export const MAX_BYTES = (Number(process.env.CACHE_MB) || 64) * 1024 * 1024
const RATE_PER_MIN = Number(process.env.RATE_PER_MIN) || 600
const UA = 'WhenGacha/1.0 (+https://github.com/AmadeusMaho/WhenGacha)'
export const PROXY_UA = UA
/** gachafocus (Cloudflare) rechaza el UA identificado en algunos hosts: se prueba primero con un UA de navegador y, si falla, con el de siempre. */
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
/**
 * GACHAFOCUS_UA: User-Agent exacto para gachafocus (p. ej. uno que ellos hayan autorizado). Si está definido se usa siempre, sin alternar;
 * si no, se prueba el de navegador y, tras un fallo, el identificado.
 */
const GACHAFOCUS_UA = (process.env.GACHAFOCUS_UA ?? '').trim()
// Gachafocus está apagado salvo GACHAFOCUS_ENABLED=1 (prohíbe la recolección automatizada): sin eso, el proxy ni siquiera lo admite como fuente.
const GACHAFOCUS_ENABLED = (process.env.GACHAFOCUS_ENABLED ?? '').trim() === '1'
// Webs oficiales que solo se consultan desde el PC del dueño (scripts/snapshot.mjs lo activa fuera de GitHub Actions): hoy, persona5x.com.
const OFFICIAL_SITES = (process.env.OFFICIAL_SITES ?? '').trim() === '1'
// Discord (ver docs/discord-bot.md): token del bot propio y canales permitidos ("stellasora:123,bluearchive:456"). Sin token, la fuente no existe.
const DISCORD_TOKEN = (process.env.DISCORD_TOKEN ?? '').trim()
const DISCORD_CHANNEL_IDS = new Set((process.env.DISCORD_CHANNELS ?? '').split(',').map(x => x.split(':')[1]?.trim()).filter(Boolean))
const DISCORD_UA = 'DiscordBot (https://github.com/AmadeusMaho/WhenGacha, 1.0)'
const MAX_BODY = 8 * 1024 * 1024
const STALE_MAX = 7 * 24 * 3_600_000
const NO_STALE = process.env.PROXY_NO_STALE === '1'

const MIN = 60_000
const HOUR = 60 * MIN

/**
 * Arknights: lo que reparten los eventos de inicio de sesión del cliente (`dynActs`, `activity.CHECKIN_ONLY`/`LOGIN_ONLY`: `checkInList[].itemList` o
 * `itemList`), sumado por tipo y solo lo que sirve para tirar (el resto son materiales). Por actividad: [{ name, amount }]. Ver akdata.ts.
 */
const AK_REWARD = {
  DIAMOND_SHD: 'Orundum', DIAMOND: 'Originite Prime', TKT_GACHA: 'Headhunting Permit', TKT_GACHA_10: 'Ten-roll Headhunting Permit',
  LIMITED_TKT_GACHA_10: 'Ten-roll Headhunting Permit', CLASSIC_TKT_GACHA: 'Kernel Headhunting Permit',
}
function akCheckinRewards(j) {
  const out = {}
  const add = (id, list) => {
    for (const it of Array.isArray(list) ? list : []) {
      const name = AK_REWARD[it?.type] ?? (it?.type === 'VOUCHER_PICK' && /recruitR6/i.test(it.id ?? '') ? '6★ Operator Selection Voucher' : null)
      if (!name || !(it.count > 0)) continue
      const row = (out[id] ??= []).find(r => r.name === name)
      if (row) row.amount += it.count
      else out[id].push({ name, amount: it.count })
    }
  }
  for (const src of [j.dynActs, j.activity?.CHECKIN_ONLY, j.activity?.LOGIN_ONLY]) {
    for (const [id, v] of Object.entries(src ?? {})) {
      if (Array.isArray(v?.itemList)) add(id, v.itemList)
      for (const d of Object.values(v?.checkInList ?? {})) add(id, d?.itemList)
    }
  }
  return out
}

/**
 * Solo estas fuentes (y estas rutas) se pueden consultar a través del proxy: no es un relé abierto.
 * No se piden rutas que el robots.txt de cada sitio prohíbe (p. ej. /api/ o /img/ de gachafocus).
 */
const SOURCES = [
  { name: 'ennead', ttl: 10 * MIN, test: u => u.hostname === 'api.ennead.cc' && u.pathname.startsWith('/mihoyo/') },
  { name: 'uma.moe', ttl: 30 * MIN, test: u => u.hostname === 'uma.moe' && u.pathname.startsWith('/resources/') },
  // Umamusume: lista de personajes de umapyoi.net (API pública, robots.txt "Allow: /") para poner el retrato de cada destacado.
  // Una sola ruta y caché de un día: la lista apenas cambia.
  // También la lista de trajes y la de cartas de apoyo (uma.ts: qué traje o qué carta sale en cada banner, por su id).
  // Umamusume: recompensas de los eventos de historia en GameTora (lista y página de cada evento; robots.txt sin restricciones aquí). uma.ts.
  { name: 'gametora', ttl: 24 * HOUR, test: u => u.hostname === 'gametora.com' && /^\/umamusume\/events\/(story-events|story-event-\d{1,3})$/.test(u.pathname) && !u.search },
  // Arknights: la "Arknights Pulls Calculator" de imivi (código MIT; GitHub Pages): su página y su JS, que trae incrustado el calendario de recursos
  // por evento (imivi.ts). 2 peticiones con caché de 12 h; el JS pesa ~650 KB.
  { name: 'imivi', ttl: 12 * HOUR, test: u => u.hostname === 'imivi.github.io' && /^\/arknights-pulls-calculator\/(assets\/index-[\w-]+\.js)?$/.test(u.pathname) && !u.search },
  { name: 'umapyoi', ttl: 24 * HOUR, test: u => u.hostname === 'umapyoi.net' && /^\/api\/v1\/(character\/list|outfit|support)$/.test(u.pathname) && !u.search },
  { name: 'gachafocus', ttl: HOUR, test: u => GACHAFOCUS_ENABLED && u.hostname === 'gachafocus.com.br' && /^\/en\/[a-z0-9-]+\/(events|banners)$/.test(u.pathname) },
  // Persona 5X, web oficial (25 nov 2026, decisión del dueño): la lista de noticias (`/news/data/news2026.txt`) y cada aviso. Solo desde la tarea del
  // PC (OFFICIAL_SITES=1, lo pone scripts/snapshot.mjs fuera de GitHub Actions): el servidor y Actions no la consultan. Avisos con caché de 24 h (no
  // cambian; los de mantenimiento se reescriben con "(Updated …)" y por eso la lista, de 6 h, enlaza otra página cuando cambian).
  { name: 'persona5x', ttl: 6 * HOUR, test: u => OFFICIAL_SITES && u.hostname === 'persona5x.com' && /^\/news\/data\/news20\d\d\.txt$/.test(u.pathname) && !u.search },
  { name: 'persona5x-news', ttl: 24 * HOUR, test: u => OFFICIAL_SITES && u.hostname === 'persona5x.com' && /^\/news\/details\/[\w ]{6,40}\.html$/.test(decodeURIComponent(u.pathname)) && !u.search },
  // Blue Archive, foro oficial de Nexon (25 nov 2026, decisión del dueño; solo desde el PC): listas de los tablones Events (3218) y Updates (3217) y
  // cada aviso, por la API pública de su web. Listas 3 h; avisos 24 h (solo se piden los nuevos).
  { name: 'nexon', ttl: 3 * HOUR, test: u => OFFICIAL_SITES && u.hostname === 'forum.nexon.com' && /^\/api\/v1\/board\/321[78]\/threads$/.test(u.pathname) && u.searchParams.get('alias') === 'bluearchive-en' && Number(u.searchParams.get('pageSize')) <= 15 },
  { name: 'nexon-thread', ttl: 24 * HOUR, test: u => OFFICIAL_SITES && u.hostname === 'forum.nexon.com' && /^\/api\/v1\/thread\/\d{5,9}$/.test(u.pathname) && u.search === '?alias=bluearchive-en' },
  // Persona 5X (25 nov 2026): la lista de personajes, solo para los retratos de los destacados (cartas de cdn.prydwen.gg); Prydwen no tiene página de banners de P5X.
  { name: 'prydwen', ttl: 2 * HOUR, test: u => u.hostname === 'www.prydwen.gg' && (/^\/(wuthering-waves|neverness-to-everness|chaos-zero-nightmare|nikke|other-games\/mongil-star-dive|other-games\/starsavior)\/banners$/.test(u.pathname) || u.pathname === '/persona-5x/characters' || u.pathname === '/etheria-restart/characters') },
  { name: 'game8', ttl: 6 * HOUR, test: u => u.hostname === 'game8.co' && /^\/games\/(Wuthering-Waves\/archives\/453473|Neverness-to-Everness\/archives\/592073|Chaos-Zero-Nightmare\/archives\/(559899|557967)|Arknights-Endfield\/archives\/571509|Duet-Night-Abyss\/archives\/(559948|554952|557781)|Monster-Hunter-Outlanders\/archives\/634765|Aniimo\/archives\/(622475|619365)|Petit-Planet\/archives\/636577|Silver-Palace\/archives\/642430)$/.test(u.pathname) },
  // Guías de eventos de WuWa en Game8 (sus recompensas; withGame8Extras en src/sources/game8.ts): como mucho 8 por ciclo, caché de 24 h.
  { name: 'game8-guide', ttl: 24 * HOUR, test: u => u.hostname === 'game8.co' && /^\/games\/Wuthering-Waves\/archives\/\d{5,7}$/.test(u.pathname) && !u.search },
  // Monster Hunter Outlanders: guía de GameWith en inglés (eventos con recompensas, banners, temporada y códigos; robots.txt solo cierra /api/).
  { name: 'gamewith', ttl: 6 * HOUR, test: u => u.hostname === 'gamewith.ai' && /^\/monster-hunter-outlanders\/en\/(articles\/(event-list|current-banners|season-guide|redeem-codes)|items)$/.test(u.pathname) && !u.search },
  // Trickcal: avisos oficiales de su web (trickcal.biligames.com/news/en/ pide aquí la lista y cada aviso). Solo el servidor 113406 y estos parámetros.
  { name: 'biligames', ttl: 2 * HOUR, test: u => u.hostname === 'l11-web-api.biligames.com' && /^\/game\/news\/(page|detail)$/.test(u.pathname) && u.searchParams.get('game_base_id') === '113406'
    && [...u.searchParams.keys()].every(k => ['game_base_id', 'show_position', 'client_type', 'lang', 'type', 'page_num', 'page_size', 'news_id'].includes(k)) && Number(u.searchParams.get('page_size') ?? 0) <= 10 },
  // Monster Hunter Outlanders: avisos oficiales ("Update Notice", con sus "Event Preview") del servicio de noticias de Level Infinite que usa
  // monsterhunteroutlanders.com/en/news.html (POST con JSON y las cabeceras de juego de su web). Solo la sección Announcements (1653) y sus avisos.
  { name: 'playerinfinite', ttl: 3 * HOUR, post: true,
    headers: () => ({ 'x-gameid': '30075', 'x-areaid': 'global', 'x-language': 'en', 'x-source': 'pc_web' }),
    body: u => JSON.stringify(u.pathname.endsWith('/GetContentInfoById')
      ? { content_id: u.searchParams.get('content_id'), language: 'en', gameid: '30075' }
      : { language: ['en'], gameid: '30075', offset: 0, get_num: Number(u.searchParams.get('get_num')), primary_label_id: 1065, secondary_label_id: 1653 }),
    test: u => u.hostname === 'sg-community.playerinfinite.com' && (
      (u.pathname === '/api/gpts.information_feeds_svr.InformationFeedsSvr/GetContentByLabel' && /^\d{1,2}$/.test(u.searchParams.get('get_num') ?? '') && Number(u.searchParams.get('get_num')) <= 10 && [...u.searchParams.keys()].every(k => k === 'get_num'))
      || (u.pathname === '/api/gpts.information_feeds_svr.InformationFeedsSvr/GetContentInfoById' && /^[0-9a-f]{20,64}$/.test(u.searchParams.get('content_id') ?? '') && [...u.searchParams.keys()].every(k => k === 'content_id'))) },
  // GFL2: avisos oficiales de la web global (la lista de eventos, tipo 4, y cada aviso). Los avisos no cambian: caché larga.
  { name: 'sunborn', ttl: 6 * HOUR, test: u => u.hostname === 'gf2-web-us-api.sunborngame.com' && (/^\/website\/news\/\d{1,6}$/.test(u.pathname) && !u.search
    || u.pathname === '/website/news_list/4' && [...u.searchParams.keys()].every(k => ['page', 'limit'].includes(k)) && Number(u.searchParams.get('limit')) <= 10) },
  // Sword of Convallaria: guía de GameWith en gamewith.net (robots.txt sin restricciones): banners (68920) y eventos (68934). Solo esas dos páginas.
  { name: 'gamewith-net', ttl: 6 * HOUR, test: u => u.hostname === 'gamewith.net' && (/^\/sword-of-convallaria\/(68920|68934|70901)$/.test(u.pathname) || u.pathname === '/sevenknights-rebirth/70396') && !u.search },
  // Sword of Convallaria: avisos oficiales (la API de noticias que usa soc.xd.com; sin claves) y el texto de cada aviso en el CDN de XD.
  { name: 'starforce', ttl: 3 * HOUR, test: u => u.hostname === 'poster-api.starforce.tw' && u.pathname === '/api/v1.0/form/articles/list'
    && u.searchParams.get('block_code') === 'ssrpg-website-news' && u.searchParams.get('language') === 'en' && Number(u.searchParams.get('page_size') ?? 0) <= 12
    && [...u.searchParams.keys()].every(k => ['block_code', 'language', 'page', 'page_size'].includes(k)) },
  // The Seven Deadly Sins: Origin (1 dic 2026): la sección de noticias de su web oficial (7origin.netmarble.com, robots.txt "Allow: /"): lista (2 páginas
  // de 12) y aviso suelto, del foro "7dso_en" (src/sources/sevendso.ts).
  { name: '7origin', ttl: 3 * HOUR, test: u => u.hostname === '7origin.netmarble.com' && u.searchParams.get('forumId') === '7dso_en' && (
    (u.pathname === '/api/data-list' && ['0', '12'].includes(u.searchParams.get('start') ?? '') && u.searchParams.get('rows') === '12'
      && [...u.searchParams.keys()].every(k => ['forumId', 'start', 'rows', 'name', 'tab', 'parentMenuSeq'].includes(k)))
    || (u.pathname === '/api/data-article' && /^\d{1,6}$/.test(u.searchParams.get('id') ?? '') && /^\d{1,2}$/.test(u.searchParams.get('menuSeq') ?? '')
      && [...u.searchParams.keys()].every(k => ['forumId', 'id', 'menuSeq'].includes(k)))) },
  // Etheria: Restart (1 dic 2026): la web oficial (etheria.xd.com, robots.txt "Allow: /") pide su lista a poster-api.xd.com (bloque de noticias global,
  // inglés) y cada aviso a website.xdcdn.net (src/sources/etheria.ts). Solo esa lista y los avisos de su carpeta.
  { name: 'xd-etheria', ttl: 3 * HOUR, test: u => u.hostname === 'poster-api.xd.com' && u.pathname === '/api/v1.0/form/articles/list'
    && u.searchParams.get('block_code') === 'etheria-website-news-global' && u.searchParams.get('language') === 'en_US' && Number(u.searchParams.get('page_size') ?? 0) <= 12
    && [...u.searchParams.keys()].every(k => ['block_code', 'language', 'page', 'page_size'].includes(k)) },
  { name: 'xdcdn-etheria', ttl: 12 * HOUR, test: u => u.hostname === 'website.xdcdn.net' && /^\/xindong\/form\/2080001\.com\/news\/[A-Za-z0-9]{6,20}_en_US\.json$/.test(u.pathname) && !u.search },
  { name: 'xdcdn', ttl: 12 * HOUR, test: u => u.hostname === 'website.xdcdn.net' && /^\/form\/website\/news\/[A-Za-z0-9]{6,20}\/en\.json$/.test(u.pathname) && !u.search },
  // MONGIL: STAR DIVE: avisos oficiales del tablón "Events" (menú 6) del foro de Netmarble, la API pública que usa su web. Lista (máx. 12) y aviso suelto.
  { name: 'netmarble', ttl: 3 * HOUR, test: u => u.hostname === 'forum.netmarble.com' && u.searchParams.get('menuSeq') === '6' && (
    (u.pathname === '/api/game/monster2/official/forum/stardive_gl/article/list' && Number(u.searchParams.get('rows')) <= 12 && [...u.searchParams.keys()].every(k => ['menuSeq', 'start', 'rows'].includes(k)))
    || (/^\/api\/game\/monster2\/official\/forum\/stardive_gl\/article\/\d{1,6}$/.test(u.pathname) && [...u.searchParams.keys()].every(k => k === 'menuSeq'))) },
  // Solo Leveling: ARISE (27 nov 2026): el mismo foro y la misma API pública; tablones "Events" (34, eventos y banners Rate Up) y "Notices" (32, la hora
  // real de cada mantenimiento). Lista (máx. 12) y aviso suelto. robots.txt sin reglas.
  { name: 'netmarble-sla', ttl: 3 * HOUR, test: u => u.hostname === 'forum.netmarble.com' && ['34', '32'].includes(u.searchParams.get('menuSeq') ?? '') && (
    (u.pathname === '/api/game/sololv/official/forum/slv_en/article/list' && Number(u.searchParams.get('rows')) <= 12 && [...u.searchParams.keys()].every(k => ['menuSeq', 'start', 'rows'].includes(k)))
    || (/^\/api\/game\/sololv\/official\/forum\/slv_en\/article\/\d{5,7}$/.test(u.pathname) && [...u.searchParams.keys()].every(k => k === 'menuSeq'))) },
  // Solo Leveling: arte oficial (cazadores y artes principales) de la API de contenidos de su web (cms-api.netmarble.com, la que usa
  // sololeveling.netmarble.com; ~60 KB). Solo esa consulta exacta.
  { name: 'netmarble-cms', ttl: 24 * HOUR, test: u => u.hostname === 'cms-api.netmarble.com' && u.pathname === '/api/content/234' && u.search === '?categorySeqStr=1120,1189&languageCd=en' },
  // Pokémon Masters EX (27 nov 2026): avisos oficiales (lista con "Date/Time" exacto en PT, 10 por página con `cursor`, y aviso suelto: destacados y
  // recompensas) + Serebii (lista de eventos y de scouts, que adelanta los próximos, y cada scout con sus destacados y retratos). robots.txt: sin reglas
  // (oficial) y solo /hidden/ranch/ y /crossword/ (Serebii).
  { name: 'pmex', ttl: 3 * HOUR, test: u => u.hostname === 'pokemonmasters-game.com' && (
    (u.pathname === '/en-US/announcements' && (!u.search || /^\?cursor=[a-z0-9]{8,32}$/.test(u.search)))
    || (/^\/en-US\/announcements\/(Event|BSearch|Campaign)_\d{4}_\d[A-Z]_\d{1,2}$/.test(u.pathname) && !u.search)) },
  { name: 'serebii', ttl: 6 * HOUR, test: u => u.hostname === 'www.serebii.net' && !u.search && (
    /^\/pokemonmasters\/(events|syncpairscout)\.shtml$/.test(u.pathname) || /^\/pokemonmasters\/scout\/[a-z0-9-]{8,120}\.shtml$/.test(u.pathname)
    // TCG Pocket (27 nov 2026): la lista de eventos y cada evento (recompensas de sus misiones con icono).
    || u.pathname === '/tcgpocket/events.shtml' || /^\/tcgpocket\/events\/[a-z0-9-]{4,120}\.shtml$/.test(u.pathname)) },
  // Granblue Fantasy (30 nov 2026): gbf.wiki. Su robots.txt cierra api.php, rest.php y las acciones (edit, history, render…), no las páginas: solo
  // la portada (eventos, gachas y "What's New?", caché de 3 h) y páginas de artículo sin parámetros ni espacio de nombres (las de cada evento, 12 h).
  { name: 'gbf', ttl: 3 * HOUR, test: u => u.hostname === 'gbf.wiki' && !u.search && u.pathname === '/Main_Page' },
  // La página de lo anunciado ("Future Updates Timeline", enlazada desde la portada), 12 h.
  { name: 'gbf-timeline', ttl: 12 * HOUR, test: u => u.hostname === 'gbf.wiki' && !u.search && u.pathname === '/User:Umikin/Timeline' },
  { name: 'gbf-page', ttl: 12 * HOUR, test: u => u.hostname === 'gbf.wiki' && !u.search && /^\/[A-Za-z0-9%_()'!,.-]{2,120}(?:\/[A-Za-z0-9%_()'!,.-]{2,60})?$/.test(u.pathname)
    && !/^\/(?:api|rest|index)\.php$|^\/[A-Za-z]+(?:%3A|:)/i.test(u.pathname) },
  // Love and Deepspace (30 nov 2026): loveanddeepspace.wiki.gg. Su robots.txt deja /wiki/ y cierra api.php, index.php y rest.php: solo páginas sin
  // parámetros y fuera de los espacios de nombres de servicio. Portada (3 h); páginas de evento y de códigos (12 h).
  { name: 'lads', ttl: 3 * HOUR, test: u => u.hostname === 'loveanddeepspace.wiki.gg' && !u.search && u.pathname === '/wiki/Love_and_Deepspace_Wiki' },
  { name: 'lads-page', ttl: 12 * HOUR, test: u => u.hostname === 'loveanddeepspace.wiki.gg' && !u.search && /^\/wiki\/[^/?#]{2,160}$/.test(u.pathname)
    && !/^\/wiki\/(?:Special|MediaWiki|User|User_talk|Talk|Template|Module|File|Category|Help)(?::|%3A)/i.test(u.pathname) },
  // Dragon Ball Legends (27 nov 2026): base de datos de la comunidad dblegends.net (robots.txt sin reglas). /summons y /events llevan todo su catálogo en
  // JSON (inicio y fin en Unix); /banner/<id> los destacados con retrato (1,2 MB: solo los banners vigentes con cristales, caché de 24 h).
  { name: 'dblegends', ttl: 3 * HOUR, test: u => u.hostname === 'dblegends.net' && !u.search && (u.pathname === '/summons' || u.pathname === '/events') },
  { name: 'dblegends-banner', ttl: 24 * HOUR, test: u => u.hostname === 'dblegends.net' && !u.search && /^\/banner\/\d{3,8}$/.test(u.pathname) },
  // Yu-Gi-Oh! Master Duel (27 nov 2026): API pública de masterduelmeta.com (robots.txt solo cierra /cdn-cgi/): packs con hora exacta y noticias.
  { name: 'masterduelmeta', ttl: 3 * HOUR, test: u => u.hostname === 'www.masterduelmeta.com' && (
    (u.pathname === '/api/v1/sets' && u.search === '?sort=-release&limit=20') || (u.pathname === '/api/v1/articles' && u.search === '?sort=-date&limit=30')) },
  // Yu-Gi-Oh! Duel Links (6 dic 2026): la misma API que Master Duel, en duellinksmeta.com (robots.txt solo cierra /cdn-cgi/). Cajas y noticias.
  { name: 'duellinksmeta', ttl: 3 * HOUR, test: u => u.hostname === 'www.duellinksmeta.com' && (
    (u.pathname === '/api/v1/sets' && u.search === '?sort=-release&limit=20') || (u.pathname === '/api/v1/articles' && u.search === '?sort=-date&limit=30')) },
  // Pokémon TCG Pocket (27 nov 2026): Game8, la portada del juego (expansiones con su salida exacta) y la lista de eventos. pokemon-zone.com pone un
  // desafío de Cloudflare al cliente del proxy: no se usa.
  { name: 'game8-ptcgp', ttl: 6 * HOUR, test: u => u.hostname === 'game8.co' && (u.pathname === '/games/Pokemon-TCG-Pocket' || u.pathname === '/games/Pokemon-TCG-Pocket/archives/483037') && !u.search },
  // Azur Lane: avisos de mantenimiento de su web oficial (WordPress; robots.txt sin reglas). La lista de noticias y cada aviso, sin parámetros.
  { name: 'yostar-al', ttl: 6 * HOUR, test: u => u.hostname === 'azurlane.yo-star.com' && (u.pathname === '/news/' || /^\/news\/20\d\d\/\d\d\/\d\d\/maintenance-notice[a-z0-9-]*\/$/.test(u.pathname)) && !u.search },
  // Heaven Burns Red (10 dic 2026): web oficial global de Yostar (sin noticias; sin robots.txt). La portada y sus dos scripts (main-*.js y
  // Home-*.js, donde va el enlace a la campaña), la página de cada campaña (una ruta de una palabra) y el script de esta en el CDN de Yostar.
  { name: 'hbr', ttl: 12 * HOUR, test: u => !u.search && ((u.hostname === 'heavenburnsred.yo-star.com' && (u.pathname === '/' || /^\/assets\/(?:main|Home)-[\w-]+\.js$/.test(u.pathname) || /^\/[a-z0-9-]{4,40}$/.test(u.pathname)))
      || (u.hostname === 'webusstatic.yo-star.com' && /^\/heaven-burns-red\/[\w-]+\/prod\/assets\/index-[\w-]+\.js$/.test(u.pathname))) },
  // Silver Palace (15 dic 2026): la API de noticias de su web oficial (robots.txt "Disallow:" vacío), la que usa la propia sección de noticias:
  // la lista (2 páginas de 10) y el detalle de cada aviso (como mucho 8 por ciclo; src/sources/silverpalace.ts).
  { name: 'silverpalace', ttl: 6 * HOUR, test: u => u.hostname === 'silverpalace.elementagames.com' && ((u.pathname === '/server/index.php/home/news_list' && /^\?lang=en-us&page=[12]&size=10$/.test(u.search))
    || (u.pathname === '/server/index.php/home/news_detail' && /^\?lang=en-us&id=\d{1,6}$/.test(u.search))) },
  // Honkai Impact 3rd: avisos oficiales de HoYoLAB (cuenta oficial del juego, gids=1): la lista de "Notices" (máx. 10) y cada aviso suelto.
  // Es la API pública que usa la propia web (www.hoyolab.com, robots.txt solo cierra /genshin). Una lista + 1 aviso por ciclo.
  // Petit Planet (4 dic 2026): la cuenta oficial del juego (gids=10), lista de "Notices" de 20 y hasta 8 avisos por ciclo (src/sources/petitplanet.ts).
  { name: 'hoyolab', ttl: 6 * HOUR, test: u => u.hostname === 'bbs-api-os.hoyolab.com' && (
    (u.pathname === '/community/post/wapi/getNewsList' && (u.searchParams.get('gids') === '1' && Number(u.searchParams.get('page_size')) <= 10 || u.searchParams.get('gids') === '10' && Number(u.searchParams.get('page_size')) <= 20) && [...u.searchParams.keys()].every(k => ['gids', 'page_size', 'type'].includes(k)))
    || (u.pathname === '/community/post/wapi/getPostFull' && /^\d{6,10}$/.test(u.searchParams.get('post_id') ?? '') && [...u.searchParams.keys()].every(k => k === 'post_id'))) },
  // BrownDust2: lista de trajes del visor de Live2D de la comunidad (GitHub, MIT) para los retratos. Un archivo, 24 h.
  { name: 'bd2-l2d', ttl: 24 * HOUR, test: u => u.hostname === 'raw.githubusercontent.com' && u.pathname === '/Jelosus2/BD2-L2D-Viewer/HEAD/src/utils/character_list.ts' && !u.search },
  // Códigos de Azur Lane de mobilematters.gg (robots.txt solo cierra búsquedas y recursos). Una página, 6 h.
  { name: 'mobilematters', ttl: 6 * HOUR, test: u => u.hostname === 'mobilematters.gg' && u.pathname === '/redeem-codes/azur-lane-code' && !u.search },
  // Path to Nowhere: avisos oficiales de su web (la API de la lista que usa la propia página, máx. 10, y la página de cada aviso).
  { name: 'aisno', ttl: 6 * HOUR, test: u => u.hostname === 'ptn.aisnogames.com' && (
    (u.pathname === '/api/news' && u.searchParams.get('locale') === 'en-EN' && Number(u.searchParams.get('limit')) <= 10 && [...u.searchParams.keys()].every(k => ['offset', 'limit', 'locale', 'section'].includes(k)))
    || (/^\/en-EN\/news\/\d{1,6}$/.test(u.pathname) && !u.search)) },
  // Códigos de Sword of Convallaria, Path to Nowhere, MONGIL, Wizardry Variants Daphne, Stella Sora, StarSavior, Aniimo (respaldo de Game8), Resident Evil
  // Survival Unit y Sword Master Story ("coupon-codes") de PocketGamer (robots.txt "Allow: /"). Una página por juego.
  { name: 'pocketgamer', ttl: 6 * HOUR, test: u => u.hostname === 'www.pocketgamer.com' && (/^\/(sword-of-convallaria|path-to-nowhere|mongil-star-dive|wizardry-variants-daphne|aniimo|stella-sora|star-savior|chaos-zero-nightmare|arknights-endfield|duet-night-abyss|afk-journey|resident-evil-survival-unit|bleach-soul-resonance|solo-leveling-arise|etheria-restart)\/codes\/$/.test(u.pathname) || u.pathname === '/swordmaster-story/coupon-codes/' || u.pathname === '/cookie-run-ovenbreak/coupon-codes/' || u.pathname === '/cookie-run-kingdom/codes/') && !u.search },
  // Wizardry Variants Daphne: feed RSS oficial de noticias en inglés (páginas 1 y 2, texto completo) y la lista oficial de aventureros (retratos).
  { name: 'wizardry', ttl: 3 * HOUR, test: u => u.hostname === 'wizardry.info' && u.pathname === '/en/daphne/news/feed/' && (!u.search || /^\?paged=[12]$/.test(u.search)) },
  { name: 'wizardry-adv', ttl: 24 * HOUR, test: u => u.hostname === 'wizardry.info' && /^\/en\/daphne\/adventurers\/(?:page\/[2-5]\/)?$/.test(u.pathname) && !u.search },
  // Suikoden STAR LEAP: Kaiden.gg (robots.txt "Allow: /"): banners, eventos (y la página del evento en curso), torre, blog y sus avisos de regalos.
  // Morimens (3 dic 2026): sus páginas de eventos y banners (src/sources/morimens.ts).
  { name: 'kaiden', ttl: 6 * HOUR, test: u => u.hostname === 'www.kaiden.gg' && !u.search && (/^\/suikoden-star-leap\/(gacha|events|tower)\/$/.test(u.pathname)
    || /^\/morimens\/(?:events|banners)\/$/.test(u.pathname)
    || /^\/suikoden-star-leap\/events\/[a-z0-9-]{3,80}\/$/.test(u.pathname) || u.pathname === '/blog/category/suikoden-star-leap/' || /^\/blog\/suikoden-star-leap-[a-z0-9-]{3,100}\/$/.test(u.pathname)) },
  // Suikoden STAR LEAP (30 nov 2026): la lista de eventos de GameWith Japón (robots.txt sin restricciones), solo por los bonus de inicio de sesión que Kaiden no da.
  { name: 'gamewith-jp', ttl: 6 * HOUR, test: u => u.hostname === 'gamewith.jp' && u.pathname === '/suikoden-star-leap/571628' && !u.search },
  // Azur Promilia (30 nov 2026, src/sources/azurpromilia.ts): la portada de su wiki japonesa (azurpromilia.wikiru.jp, robots.txt "Disallow:" vacío),
  // que trae el calendario con horas exactas, y tres páginas de Game8 Japón (robots.txt solo cierra comentarios, búsquedas y paginación):
  // banners en curso (845667), calendario de banners (847880) y códigos (845666).
  { name: 'azurpromilia-wiki', ttl: 3 * HOUR, test: u => u.hostname === 'azurpromilia.wikiru.jp' && u.pathname === '/' && !u.search },
  { name: 'game8-jp', ttl: 6 * HOUR, test: u => u.hostname === 'game8.jp' && /^\/azurpromilia\/(845666|845667|847880)$/.test(u.pathname) && !u.search },
  // Listas de códigos de game.guide (robots.txt solo cierra /api/): BLEACH: Soul Resonance y NTE (26 nov 2026). Una página por juego.
  { name: 'gameguide', ttl: 6 * HOUR, test: u => u.hostname === 'www.game.guide' && /^\/(bleach-soul-resonance|neverness-to-everness|silver-palace)-codes$/.test(u.pathname) && !u.search },
  { name: 'stellasora', ttl: 3 * HOUR, test: u => u.hostname === 'stellasora.miraheze.org' && u.pathname === '/wiki/Stella_Sora_Wiki' },
  // Avisos oficiales publicados en Steam (src/sources/steam.ts): API pública de noticias, sin clave. Solo GetNewsForApp de las apps de la lista.
  // StarSavior (app 3609080) pide hasta 50: publica 5–10 avisos por semana y sus notas de actualización valen 3 semanas (src/sources/starsavior.ts).
  { name: 'steam', ttl: 3 * HOUR, test: u => u.hostname === 'api.steampowered.com' && u.pathname === '/ISteamNews/GetNewsForApp/v2/'
    && /^\d{4,8}$/.test(u.searchParams.get('appid') ?? '') && Number(u.searchParams.get('count')) <= (u.searchParams.get('appid') === '3609080' ? 50 : 20)
    && [...u.searchParams.keys()].every(k => ['appid', 'count', 'maxlength', 'format'].includes(k)) },
  // Stella Sora: avisos oficiales de stellasora.global (su web pide la lista y cada aviso a /api/resource/news…, sin claves; sin robots.txt).
  // Arknights: avisos oficiales de arknights.global (Yostar, la misma API que Stella Sora; decisión del dueño del 25 nov 2026). Lista y cada aviso.
  { name: 'arknightsweb', ttl: 3 * HOUR, test: u => u.hostname === 'www.arknights.global' && (
    (u.pathname === '/api/resource/news/list' && [...u.searchParams.keys()].every(k => ['index', 'size', 'type'].includes(k)) && Number(u.searchParams.get('size')) <= 12)
    || (u.pathname === '/api/resource/news/detail' && /^\d{1,6}$/.test(u.searchParams.get('id') ?? '') && [...u.searchParams.keys()].every(k => k === 'id'))) },
  // Arknights: Endfield (9 dic 2026): avisos oficiales de Gryphline, respaldo de endfield.wiki.gg (gryphline.ts). La API de su web
  // (endfield.gryphline.com, robots.txt "Allow: /"), sin claves: la lista de avisos (máx. 20) y cada aviso por su número.
  { name: 'gryphline', ttl: 3 * HOUR, test: u => u.hostname === 'web-news.gryphline.com' && u.searchParams.get('code') === 'arknights_endfield_official' && u.searchParams.get('lang') === 'en-us' && (
    (u.pathname === '/api/bulletin' && [...u.searchParams.keys()].every(k => ['lang', 'code', 'page', 'pageSize', 'tabs[]'].includes(k)) && Number(u.searchParams.get('pageSize')) <= 20)
    || (/^\/api\/bulletin\/\d{1,6}$/.test(u.pathname) && [...u.searchParams.keys()].every(k => ['lang', 'code'].includes(k)))) },
  { name: 'stellasoraweb', ttl: 3 * HOUR, test: u => u.hostname === 'stellasora.global' && (
    (u.pathname === '/api/resource/news' && [...u.searchParams.keys()].every(k => ['index', 'size', 'type'].includes(k)) && Number(u.searchParams.get('size')) <= 12)
    || (u.pathname === '/api/resource/news/detail' && /^\d{1,6}$/.test(u.searchParams.get('id') ?? '') && [...u.searchParams.keys()].every(k => k === 'id'))) },
  // Fondos de las skins (server/skin-live.mjs): qué vídeo e imagen de portada tiene AHORA la web oficial de cada juego (cambian con cada
  // versión). Solo para el servidor (`internal`), cada 12 h; el proxy guarda únicamente las URL que hacen falta (`shrinkText`/`shrink`), no las páginas.
  // Genshin y ZZZ (HoYoverse): la portada (HTML de ~5–11 KB) enlaza su script de configuración `config.<hash>.js`, que lista los recursos de la
  // página; el vídeo más reciente (la ruta lleva la fecha) es el de la versión actual.
  { name: 'hoyo-home', ttl: 12 * HOUR, internal: true, test: u => (u.hostname === 'genshin.hoyoverse.com' && u.pathname === '/en/' || u.hostname === 'zenless.hoyoverse.com' && u.pathname === '/en-us/') && !u.search,
    shrinkText: t => JSON.stringify({ config: /https:\/\/act\.hoyoverse\.com\/puzzle\/(?:hk4e|zzz)\/pz_[A-Za-z0-9]+\/config\.[a-f0-9]+\.js/.exec(t)?.[0] ?? null }) },
  { name: 'hoyo-config', ttl: 12 * HOUR, internal: true, test: u => u.hostname === 'act.hoyoverse.com' && /^\/puzzle\/(hk4e|zzz)\/pz_[A-Za-z0-9]+\/config\.[a-f0-9]+\.js$/.test(u.pathname) && !u.search,
    shrinkText: t => JSON.stringify({ videos: [...new Set(t.match(/https:\/\/act-webstatic\.hoyoverse\.com\/puzzle\/(?:hk4e|zzz)\/pz_[A-Za-z0-9]+\/resource\/puzzle\/\d{4}\/\d{2}\/\d{2}\/[a-f0-9_]+\.mp4/g) ?? [])] }) },
  // WuWa: el JSON de la portada de su web (MainMenu.json, ~400 KB) trae `pcTopPicture` con `backgroundVideo` y `coverImage`. Va antes de "kuro".
  { name: 'kuro-home', ttl: 12 * HOUR, internal: true, test: u => u.hostname === 'hw-media-cdn-mingchao.kurogame.com' && u.pathname === '/akiwebsite/website2.0/json/G152/en/MainMenu.json' && !u.search,
    shrink: j => ({ pc: j.pcTopPicture && { video: j.pcTopPicture.backgroundVideo, image: j.pcTopPicture.coverImage, updated: Number(j.pcTopPicture.updateTime) || null } }) },
  // WuWa: noticias oficiales de Kuro (JSON estáticos de su CDN; términos y robots.txt no lo prohíben). Lista + la nota de parche en curso.
  { name: 'kuro', ttl: 3 * HOUR, test: u => (u.hostname === 'hw-media-cdn-mingchao.kurogame.com' && /^\/akiwebsite\/website2\.0\/json\/G152\/en\/(ArticleMenu|article\/\d+)\.json$/.test(u.pathname))
    // Punishing: Gray Raven (pgr.kurogame.net): mismo sistema de Kuro, otro CDN.
    || (u.hostname === 'media-cdn-zspms.kurogame.net' && /^\/pnswebsite\/website2\.0\/json\/G167\/(ArticleMenu|article\/\d+)\.json$/.test(u.pathname)) },
  // PGR: arte oficial reproducido por la wiki GRAY RAVENS (Miraheze, CC BY-SA). robots.txt permite /wiki/ pero no /w/, ?action= ni Special:.
  // Solo páginas de artículo (versión y personaje), sin parámetros ni espacios de nombres especiales.
  { name: 'grayravens', ttl: 12 * HOUR, test: u => u.hostname === 'grayravens.com' && /^\/wiki\/[^/]+$/.test(u.pathname) && !u.search
    && !/^\/wiki\/(Special|File|Talk|User|Category|Template|MediaWiki|Help|Module)(_talk)?:/i.test(u.pathname) },
  // Seven Knights Re:BIRTH (1 dic 2026): el mismo foro de Netmarble, foro "sk_rebirth_gl" (juego "tskgb"): tablones "Ongoing Events" (15) y "Notices" (10).
  // Lista (máx. 15) y aviso suelto (src/sources/sk7rebirth.ts).
  { name: 'netmarble-sk7', ttl: 3 * HOUR, test: u => u.hostname === 'forum.netmarble.com' && ['15', '10'].includes(u.searchParams.get('menuSeq') ?? '') && (
    (u.pathname === '/api/game/tskgb/official/forum/sk_rebirth_gl/article/list' && Number(u.searchParams.get('rows')) <= 15
      && [...u.searchParams.keys()].every(k => ['rows', 'start', 'viewType', 'menuSeq', 'filterLanguageCd', 'sort'].includes(k)))
    || (/^\/api\/game\/tskgb\/official\/forum\/sk_rebirth_gl\/article\/\d{1,7}$/.test(u.pathname) && [...u.searchParams.keys()].every(k => k === 'menuSeq'))) },
  // BanG Dream! Girls Band Party! (1 dic 2026): API de Bestdori (bestdori.com, base de datos de la comunidad): eventos, gachas, cartas (~1,5 MB) y
  // personajes (src/sources/bandori.ts). Solo esos cuatro archivos; las imágenes las pide el navegador a /assets/en/.
  // Morimens (3 dic 2026): la lista de códigos de morimens.rest (wiki independiente; robots.txt "Allow: /"). Solo esa página.
  { name: 'morimens-rest', ttl: 12 * HOUR, test: u => u.hostname === 'www.morimens.rest' && u.pathname === '/codes' && !u.search },
  // Magia Exedra (3 dic 2026): exedra.wiki (robots.txt solo cierra /w/, consultas con acción y espacios de nombres internos): las listas
  // "Fate_Weaves" y "Events" (horas exactas UTC+9) y la página de cada evento en curso o anunciado (sus recompensas). Solo artículos, sin parámetros.
  { name: 'exedra-wiki', ttl: 12 * HOUR, test: u => u.hostname === 'exedra.wiki' && /^\/wiki\/[^/]+$/.test(u.pathname) && !u.search
    && !/^\/wiki\/(?:Special|File|Talk|User|Template|MediaWiki|Help|Module|Category|Form|Property|Concept|Translations|Exedra)(?:_talk)?:/i.test(u.pathname) },
  // CookieRun: OvenBreak (3 dic 2026): cookierun.wiki (robots.txt "Allow: /" para los demás robots; solo cierra robots de IA y /w/Special:):
  // la lista de actualizaciones del año y las notas de parche, copia de los avisos oficiales (src/sources/ovenbreak.ts).
  // Cookie Run: Kingdom (10 dic 2026): la lista de actualizaciones del año, la página de Gacha (banners globales con su fin en UTC) y las páginas de
  // los eventos de la actualización en curso (artículos sueltos: sin espacio de nombres, sin subpáginas; como mucho 6 por ciclo) (src/sources/crk.ts).
  { name: 'cookierun-wiki', ttl: 12 * HOUR, test: u => u.hostname === 'cookierun.wiki' && !u.search && (/^\/w\/List_of_Updates_\((?:OvenBreak|Kingdom)\)\/20\d\d$/.test(u.pathname)
    || /^\/w\/Patch_Notes_\(OvenBreak\)\/[A-Z][a-z]{2,8}_\d{1,2},_20\d\d$/.test(u.pathname) || /^\/w\/[^/:%]*(?:%(?!3A|2F)[0-9A-F]{2}[^/:%]*)*$/i.test(u.pathname)) },
  { name: 'bestdori', ttl: 6 * HOUR, test: u => u.hostname === 'bestdori.com' && !u.search && /^\/api\/(?:(?:events|gacha|cards)\/all\.5|characters\/main\.3)\.json$/.test(u.pathname) },
  // Project Sekai (1 dic 2026): base de datos maestra del cliente EN (repo público Sekai-World/sekai-master-db-en-diff, el que usa Sekai Viewer).
  // gachas.json (~44 MB) y cards.json (~30 MB) se descargan cada 12 h y el proxy guarda solo lo reciente y los campos que usa src/sources/pjsk.ts (`sekaiShrink`).
  { name: 'sekai-db', ttl: 12 * HOUR, maxBody: 48 * 1024 * 1024, test: u => u.hostname === 'raw.githubusercontent.com' && !u.search
    && /^\/Sekai-World\/sekai-master-db-en-diff\/main\/(events|gachas|cards|gameCharacters|eventCards)\.json$/.test(u.pathname),
    shrink: j => sekaiShrink(j) },
  // Arknights: datos del cliente EN (repo público actualizado por GitHub Actions con arkprts; sin licencia: decisión del dueño, 6 nov 2026).
  // activity_table pesa ~18 MB: se descarga cada 6 h y el proxy guarda solo el calendario (`shrink`, unos KB), que es lo que reciben recolector y navegadores.
  { name: 'akgamedata', ttl: 6 * HOUR, maxBody: 48 * 1024 * 1024, test: u => u.hostname === 'raw.githubusercontent.com' && /^\/ArknightsAssets\/ArknightsGamedata\/master\/en\/gamedata\/excel\/(activity|gacha|character|campaign|stage)_table\.json$/.test(u.pathname),
    shrink: j => j.basicInfo
      ? { basicInfo: Object.fromEntries(Object.entries(j.basicInfo).map(([k, v]) => [k, { id: v.id, type: v.type, name: v.name, startTime: v.startTime, endTime: v.endTime, isReplicate: v.isReplicate }])),
          rewards: akCheckinRewards(j) }
      : j.gachaPoolClient
        ? { gachaPoolClient: j.gachaPoolClient.map(p => ({ gachaPoolId: p.gachaPoolId, gachaRuleType: p.gachaRuleType, gachaPoolName: p.gachaPoolName, openTime: p.openTime, endTime: p.endTime,
            dynMeta: p.dynMeta && { main6RarityCharId: p.dynMeta.main6RarityCharId, sub6RarityCharId: p.dynMeta.sub6RarityCharId, rare5CharList: p.dynMeta.rare5CharList } })) }
        // campaign_table (~600 KB) → rotación de Annihilation y Orundum de primera vez de cada mapa rotatorio.
        : j.campaignRotateStageOpenTimes
          ? { rotate: j.campaignRotateStageOpenTimes.map(r => ({ stageId: r.stageId, startTs: r.startTs, endTs: r.endTs })),
              orundum: Object.fromEntries(Object.entries(j.campaigns ?? {}).filter(([k]) => k.startsWith('camp_r_')).map(([k, c]) => [k,
                (c.breakLadders ?? []).flatMap(l => l.rewards ?? []).filter(r => r.type === 'DIAMOND_SHD').reduce((a, r) => a + (r.count ?? 0), 0)])) }
        // stage_table (~24 MB) → solo el nombre de los mapas de Annihilation.
        : j.stages
          ? Object.fromEntries(Object.entries(j.stages).filter(([k, v]) => k.startsWith('camp_') && v?.name).map(([k, v]) => [k, v.name]))
        // character_table (~20 MB) → solo "id → nombre" de los operadores.
        : Object.fromEntries(Object.entries(j).filter(([k, v]) => k.startsWith('char_') && v?.name).map(([k, v]) => [k, v.name])) },
  // Reverse: 1999: avisos oficiales de Bluepoch (la API que usa re1999.bluepoch.com/en/home; POST con JSON). Términos sin cláusula contra bots; sin robots.txt.
  { name: 'bluepoch', ttl: 3 * HOUR, post: true, test: u => u.hostname === 're1999.bluepoch.com' && u.pathname === '/activity/official/websites/information/query' && u.searchParams.get('gameId') === '60001' && [...u.searchParams.keys()].every(k => ['gameId', 'informationType', 'current', 'pageSize'].includes(k)) && Number(u.searchParams.get('pageSize')) <= 20 },
  // NIKKE y NTE: avisos oficiales reproducidos por nikke.gg y neverness.gg (red DotGG) (API pública de WordPress; robots.txt y Términos lo permiten). Solo posts.
  { name: 'nikkegg', ttl: 3 * HOUR, test: u => (u.hostname === 'nikke.gg' || u.hostname === 'neverness.gg') && /^\/wp-json\/wp\/v2\/posts(\/\d+)?$/.test(u.pathname) && [...u.searchParams.keys()].every(k => ['categories', 'per_page', '_fields'].includes(k)) },
  // Discord: mensajes de los canales de NUESTRO servidor que siguen los anuncios oficiales (Stella Sora, Blue Archive Global). Solo para el recolector
  // (`internal`: /proxy la rechaza) y solo con DISCORD_TOKEN; el token va en una cabecera que añade el servidor y nunca sale de él.
  { name: 'discord', ttl: 30 * MIN, internal: true, ua: DISCORD_UA, headers: () => ({ authorization: `Bot ${DISCORD_TOKEN}` }),
    test: u => !!DISCORD_TOKEN && u.hostname === 'discord.com' && DISCORD_CHANNEL_IDS.has(/^\/api\/v10\/channels\/(\d+)\/messages$/.exec(u.pathname)?.[1] ?? '') && [...u.searchParams.keys()].every(k => k === 'limit') },
  { name: 'reverie', ttl: 3 * HOUR, test: u => u.hostname === 'gachalife-production.up.railway.app' && /^\/events\/wuwa$/.test(u.pathname) },
  // Próximos gachas (server/upcoming-live.mjs, solo servidor): titulares de tres webs de noticias por su RSS (robots.txt lo permite; Gematsu pide
  // Crawl-delay 10) y la API pública de búsqueda de Apple para confirmar que el juego tiene ficha en reserva (fecha, icono, editor). Cada 3 h.
  { name: 'news-feed', ttl: 2 * HOUR, internal: true, test: u => (u.hostname === 'www.gematsu.com' && u.pathname === '/feed' || (u.hostname === 'gamingonphone.com' || u.hostname === 'www.siliconera.com') && u.pathname === '/feed/') && !u.search },
  { name: 'itunes', ttl: 12 * HOUR, internal: true, test: u => u.hostname === 'itunes.apple.com' && /^\/(search|lookup)$/.test(u.pathname) && [...u.searchParams.keys()].every(k => ['term', 'id', 'entity', 'country', 'limit', 'media'].includes(k)) },
  { name: 'snapshots', ttl: 15 * MIN, test: u => u.hostname === 'raw.githubusercontent.com' && /^\/AmadeusMaho\/WhenGacha\/data\/snapshots\/[a-z0-9]+\.json$/.test(u.pathname) },
  { name: 'limbus', ttl: 30 * MIN, test: u => u.hostname === 'limbus-assets.eldritchtools.com' && /^\/data\/(timers|identities_mini|egos_mini)\.json$/.test(u.pathname) },
  { name: 'atlasacademy', ttl: 30 * MIN, test: u => u.hostname === 'api.atlasacademy.io' && /^\/export\/NA\/(basic_event|nice_gacha|basic_servant)\.json$/.test(u.pathname) },
  // FGO: lo que viene a NA según JP (fgo.ts, fromJp): eventos JP de Atlas Academy y la lista de banners de GamePress (robots.txt solo cierra /admin/).
  // También los Servants de JP con nombre en inglés: retratos de los banners futuros con Servants que aún no salieron en NA (fgo.ts).
  { name: 'atlasacademy-jp', ttl: 12 * HOUR, test: u => u.hostname === 'api.atlasacademy.io' && /^\/export\/JP\/basic_(event|servant)_lang_en\.json$/.test(u.pathname) },
  { name: 'gamepress-fgo', ttl: 12 * HOUR, test: u => u.hostname === 'grandorder.gamepress.gg' && u.pathname === '/summon-banner-list' },
  // Ficha de un evento de FGO (arte, guerras y tienda; NA y, para lo que viene, JP) y sus guerras (recompensas de las quests, ~500 KB sin
  // comprimir): hasta 6 fichas de NA y 6 eventos con recompensas por ciclo (fgo.ts). No cambian: caché larga.
  { name: 'atlasacademy-event', ttl: 24 * HOUR, test: u => u.hostname === 'api.atlasacademy.io' && /^\/nice\/(NA|JP)\/(event|war)\/\d{4,6}$/.test(u.pathname) },
  { name: 'lootandwaifus', ttl: HOUR, test: u => u.hostname === 'lootandwaifus.com' && /^\/(nikke-banner-history|trickcal-chibi-go-banner-history|guides\/trickcal-revive-codes|guides\/make-drama-mad-codes)\/$/.test(u.pathname) },
  // Horizon Walker (19 nov 2026): gacha.gg (robots.txt "Allow: /" salvo /api/): tiendas de evento (recompensas e iconos), retratos de carta y armas.
  // Sus fechas van atrasadas; las de Steam mandan. 3 páginas por ciclo, caché de 12 h.
  { name: 'gachagg', ttl: 12 * HOUR, test: u => u.hostname === 'www.gacha.gg' && /^\/(?:horizon-walker\/(?:events|characters|weapons)|duet-night-abyss\/events)$/.test(u.pathname) && !u.search },
  // MAke Drama: MAD (19 nov 2026): MAD Viewer, base de datos de fans con los datos del juego (robots.txt "Allow: /"). Cuatro JSON por ciclo (eventos, banners, temporadas de Arena y Total War, Infinity Archive).
  { name: 'madviewer', ttl: 6 * HOUR, test: u => u.hostname === 'mad.altterisk.cc' && /^\/data\/(events|gacha_banners|rewards|archive)\.json$/.test(u.pathname) && !u.search },
  // Códigos de MAke Drama: MAD (26 nov 2026): MEmu (robots.txt "Allow: /"), con la caducidad de cada código. Una página.
  { name: 'memuplay', ttl: 6 * HOUR, test: u => u.hostname === 'www.memuplay.com' && u.pathname === '/blog/make-drama-mad-codes.html' && !u.search },
  // Códigos de Horizon Walker (19 nov 2026): ucngame (robots.txt solo cierra wp-admin y búsquedas). Una página.
  { name: 'ucngame', ttl: 6 * HOUR, test: u => u.hostname === 'ucngame.com' && (u.pathname === '/codes/horizon-walker-codes/' || u.pathname === '/codes/sword-master-story-coupon-codes/' || u.pathname === '/codes/make-drama-mad-codes/') && !u.search },
  // Epic Seven: calendario de banners (bannerhistory.app, su robots.txt permite /en/) y avisos oficiales de STOVE (tablones Events=988 y Game Maintenance=986).
  { name: 'bannerhistory', ttl: 6 * HOUR, test: u => u.hostname === 'bannerhistory.app' && u.pathname === '/en/e7-pickup-history' },
  { name: 'stove', ttl: 2 * HOUR, test: u => u.hostname === 'api.onstove.com' && (/^\/cwms\/v3\.0\/article_group\/BOARD\/(988|986|139238|139240|142421)\/article\/list$/.test(u.pathname) || (u.pathname === '/cwms/v3.0/article' && /^\d+$/.test(u.searchParams.get('article_id') ?? ''))) },
  // BrownDust2: avisos oficiales, la API de su propia web de noticias (browndust2.com/robots.txt: Allow /). Lista y aviso suelto, solo en inglés.
  { name: 'bd2', ttl: 3 * HOUR, test: u => u.hostname === 'webapi.browndust2.com' && /^\/api\/notices(\/[0-9A-Z]{26})?$/.test(u.pathname) && u.searchParams.get('locale') === 'en-us'
    && [...u.searchParams.keys()].every(k => ['locale', 'page', 'limit'].includes(k)) && Number(u.searchParams.get('limit') ?? 0) <= 50 },
  { name: 'wiki', ttl: 12 * HOUR, test: u => ((u.hostname.endsWith('.fandom.com') || u.hostname.endsWith('.wiki.gg')) && u.pathname === '/api.php') || (u.hostname === 'bluearchive.wiki' && u.pathname === '/w/api.php') || (u.hostname === 'iopwiki.com' && u.pathname === '/api.php') },
]

/* ---------- caché en memoria ---------- */
const cache = new Map() // url -> { body, gz, type, at, ttl }
let cacheBytes = 0
const inflight = new Map()

function store(key, entry) {
  const old = cache.get(key)
  if (old) cacheBytes -= old.body.length + (old.gz?.length ?? 0)
  cache.delete(key)
  cache.set(key, entry)
  cacheBytes += entry.body.length
  for (const [k, v] of cache) { // expulsa lo más antiguo si se pasa del límite
    if (cacheBytes <= MAX_BYTES) break
    cache.delete(k)
    cacheBytes -= v.body.length + (v.gz?.length ?? 0)
  }
}

/**
 * Project Sekai: recorta un archivo de la base de datos maestra según su forma (eventos, gachas, cartas, personajes, cartas de evento).
 * Solo lo reciente: los 40 últimos eventos, los gachas que acaban después de hace 30 días, las 500 últimas cartas y las cartas de los 40 últimos eventos.
 */
function sekaiShrink(j) {
  if (!Array.isArray(j) || !j.length) return []
  const f = j[0]
  const recent = Date.now() - 30 * 24 * 3_600_000
  if ('eventType' in f) return j.slice(-40).map(e => ({ id: e.id, name: e.name, eventType: e.eventType, assetbundleName: e.assetbundleName, startAt: e.startAt, aggregateAt: e.aggregateAt, closedAt: e.closedAt, unit: e.unit }))
  if ('gachaType' in f) return j.filter(g => g.endAt > recent).map(g => ({ id: g.id, name: g.name, gachaType: g.gachaType, assetbundleName: g.assetbundleName, startAt: g.startAt, endAt: g.endAt,
    ceil: !!g.gachaCeilItemId, pickups: (g.gachaPickups ?? []).map(p => p.cardId) }))
  if ('cardRarityType' in f) return j.slice(-500).map(c => ({ id: c.id, characterId: c.characterId, prefix: c.prefix, assetbundleName: c.assetbundleName, cardRarityType: c.cardRarityType }))
  if ('givenName' in f) return j.map(c => ({ id: c.id, firstName: c.firstName, givenName: c.givenName, unit: c.unit }))
  if ('eventId' in f && 'cardId' in f) { const ids = [...new Set(j.map(x => x.eventId))].slice(-40); return j.filter(x => ids.includes(x.eventId)).map(x => ({ eventId: x.eventId, cardId: x.cardId })) }
  return []
}

/**
 * Petición HTTPS simple (solo User-Agent y Accept), sin seguir redirecciones. Se usa en lugar de `fetch` porque algunas
 * fuentes (p. ej. Prydwen) rechazan las cabeceras extra que añade el `fetch` de Node pero aceptan este cliente
 * con el mismo User-Agent identificado. Devuelve una respuesta con la forma mínima de `Response`.
 */
function httpsRequest(url, ua, maxBody = MAX_BODY, body = null, extra = {}) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, {
      method: body ? 'POST' : 'GET',
      headers: { 'user-agent': ua, accept: 'application/json, text/html;q=0.9, */*;q=0.5', 'accept-encoding': 'identity', ...extra, ...(body ? { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body) } : {}) },
      timeout: 45_000, // algunas páginas (p. ej. Game8, ~600 KB) tardan
    }, res => {
      const chunks = []
      let size = 0
      res.on('data', c => {
        size += c.length
        if (size > maxBody) { req.destroy(new Error('respuesta demasiado grande')); return }
        chunks.push(c)
      })
      res.on('end', () => resolve({
        status: res.statusCode ?? 0,
        headers: { get: name => res.headers[name.toLowerCase()] ?? null },
        arrayBuffer: async () => Buffer.concat(chunks),
      }))
      res.on('error', reject)
    })
    req.on('timeout', () => req.destroy(new Error('tiempo de espera agotado')))
    req.on('error', reject)
    req.end(body ?? undefined)
  })
}

/** Cliente HTTP usado para las fuentes; las pruebas lo sustituyen con `setTransport`. */
let request = httpsRequest
export function setTransport(fn) { request = fn ?? httpsRequest }

/**
 * Corta-circuito por sitio: si una fuente responde con error (p. ej. 403 de Cloudflare), no se le vuelve a pedir nada
 * durante la pausa (ver pauseFor); pasado ese tiempo se hace una sola prueba. Así un bloqueo no se agrava con cada visita.
 * gachafocus se prueba con el UA de navegador y, tras un fallo, la siguiente prueba usa el UA identificado (y así).
 */
/**
 * Espera tras un 403/429/202: 10 min, y el doble en cada fallo seguido (20 min…) hasta 2 h. Un éxito la reinicia.
 * Tras BLOCK_AFTER rechazos seguidos se trata como bloqueo persistente (p. ej. BrownDust2 y Game8 rechazan la IP del servidor con AWS WAF):
 * una sola prueba al día, en vez de una cada 2 h que se rechazaría igual. La fuente no se quita; si el sitio vuelve a responder, se reanuda.
 */
const BLOCK_AFTER = 3
const BLOCK_PAUSE = 24 * HOUR
const pauseFor = fails => (fails >= BLOCK_AFTER ? BLOCK_PAUSE : Math.min(10 * MIN * 2 ** Math.max(0, fails - 1), 2 * HOUR))

/** Peticiones a gachafocus de una en una y con esta separación, para no hacer ráfagas (sus reglas de Cloudflare no son públicas). */
const GAP = { 'gbf.wiki': 3000, 'loveanddeepspace.wiki.gg': 3000, 'bannerhistory.app': 5000, 'api.atlasacademy.io': 1000, 'grandorder.gamepress.gg': 5000, 'api.onstove.com': 3000, 'webapi.browndust2.com': 2000, 'gachafocus.com.br': 2000,  'gachalife-production.up.railway.app': 3000, 'hw-media-cdn-mingchao.kurogame.com': 3000, 'media-cdn-zspms.kurogame.net': 3000, 're1999.bluepoch.com': 3000, 'nikke.gg': 5000, 'neverness.gg': 5000, 'discord.com': 1500, 'game8.co': 5000, 'grayravens.com': 3000, 'lootandwaifus.com': 3000, 'iopwiki.com': 20_000 /* Crawl-delay de su robots.txt (antes 2 s: nos frenaba en Botkeep) */, 'gamewith.ai': 3000, 'gamewith.net': 3000, 'gamewith.jp': 3000, 'game8.jp': 5000, 'azurpromilia.wikiru.jp': 3000, 'forum.netmarble.com': 2000, 'azurlane.yo-star.com': 3000, 'bbs-api-os.hoyolab.com': 3000, 'mobilematters.gg': 3000, 'ptn.aisnogames.com': 3000, 'www.pocketgamer.com': 3000, 'www.kaiden.gg': 3000, 'wizardry.info': 3000, 'poster-api.starforce.tw': 2000, 'website.xdcdn.net': 1000, 'poster-api.xd.com': 2000, '7origin.netmarble.com': 2000, 'bestdori.com': 3000, 'exedra.wiki': 3000, 'cookierun.wiki': 3000, 'www.morimens.rest': 3000, 'www.game.guide': 3000, 'www.gacha.gg': 3000, 'mad.altterisk.cc': 2000, 'ucngame.com': 3000, 'www.memuplay.com': 3000, 'l11-web-api.biligames.com': 3000, 'gf2-web-us-api.sunborngame.com': 2000, 'sg-community.playerinfinite.com': 3000, 'stellasora.global': 3000, 'api.steampowered.com': 1500, 'www.prydwen.gg': 10_000 /* Crawl-delay de su robots.txt */, 'www.gematsu.com': 10_000 /* ídem */, 'gamingonphone.com': 3000, 'www.siliconera.com': 3000, 'gametora.com': 3000, 'itunes.apple.com': 3500 /* ~20/min */, 'persona5x.com': 5000, 'forum.nexon.com': 4000, 'www.arknights.global': 3000, 'web-news.gryphline.com': 3000, 'imivi.github.io': 2000, 'feheroes.fandom.com': 6000 /* su API corta tras 2–3 consultas seguidas (feh.ts) */, 'pokemonmasters-game.com': 3000, 'www.serebii.net': 6000 /* corta conexiones seguidas (socket hang up) */, 'dblegends.net': 4000, 'www.masterduelmeta.com': 3000, 'www.duellinksmeta.com': 3000, 'toweroffantasy.fandom.com': 3000, 'heavenburnsred.yo-star.com': 3000, 'silverpalace.elementagames.com': 3000 }
const gates = new Map() // host -> promesa de la última petición en cola
function throttle(host) {
  const gap = GAP[host]
  if (!gap) return Promise.resolve()
  const prev = gates.get(host) ?? Promise.resolve()
  const mine = prev.then(() => new Promise(r => setTimeout(r, gap)))
  gates.set(host, mine)
  return prev
}
const hostState = new Map() // host -> { until, flip }

async function fetchUpstream(url, ttl) {
  const host = new URL(url).hostname
  await throttle(host)
  const st = hostState.get(host) ?? { until: 0, flip: false, fails: 0 }
  if (Date.now() < st.until) throw new Error(`upstream en pausa (bloqueo reciente)`)
  const isGf = host === 'gachafocus.com.br'
  const twoUas = isGf && !GACHAFOCUS_UA
  const ua = isGf && GACHAFOCUS_UA ? GACHAFOCUS_UA : twoUas && !st.flip ? BROWSER_UA : UA
  const uaName = ua === BROWSER_UA ? 'UA de navegador' : ua === UA ? 'UA propio' : 'UA de GACHAFOCUS_UA'
  // Algunas fuentes (ver `maxBody`/`shrink` en SOURCES) admiten respuestas mayores porque se recortan antes de guardarlas.
  const src = SOURCES.find(s => s.test(new URL(url)))
  const limit = src?.maxBody ?? MAX_BODY
  // Fuentes con `post`: la URL (con sus parámetros) es la clave de caché; se pide como POST con esos parámetros en JSON.
  // `body(u)`: la fuente arma su propio JSON (tipos que no son texto, p. ej. listas y números de Level Infinite).
  const post = src?.post ? (() => { const u = new URL(url); const body = src.body ? src.body(u) : JSON.stringify(Object.fromEntries(u.searchParams)); u.search = ''; return { url: u.toString(), body } })() : null
  const res = await request(post ? post.url : url, src?.ua ?? ua, limit, post?.body ?? null, src?.headers?.() ?? {})
  if (res.status !== 200) {
    // 202 = desafío de AWS WAF (CloudFront devuelve una prueba en JavaScript en vez de la página): es un bloqueo, no se intenta resolver.
    if (res.status === 403 || res.status === 429 || res.status === 202) {
      const fails = st.fails + 1
      hostState.set(host, { until: Date.now() + pauseFor(fails), flip: twoUas ? !st.flip : false, fails })
      saveHosts()
      console.error(`[proxy] ${host} respondió ${res.status} (${uaName}): sin nuevas peticiones durante ${pauseFor(fails) / MIN} min${fails >= BLOCK_AFTER ? ` (bloqueo persistente: ${fails} rechazos seguidos)` : ''}`)
    }
    throw new Error(`upstream ${res.status}`)
  }
  if (st.fails) { hostState.set(host, { until: 0, flip: st.flip, fails: 0 }); saveHosts(); console.log(`[proxy] ${host} vuelve a responder`) }
  else hostState.set(host, { until: 0, flip: st.flip, fails: 0 }) // se recuerda qué UA funcionó
  if (Number(res.headers.get('content-length')) > limit) throw new Error('respuesta demasiado grande')
  let body = Buffer.from(await res.arrayBuffer())
  if (body.length > limit) throw new Error('respuesta demasiado grande')
  if (src?.shrink) body = Buffer.from(JSON.stringify(src.shrink(JSON.parse(body.toString('utf8')))))
  // `shrinkText`: para páginas y scripts (no JSON): se guarda solo lo que devuelve (un JSON pequeño con las URL que hacen falta).
  if (src?.shrinkText) body = Buffer.from(src.shrinkText(body.toString('utf8')))
  if (body.length > MAX_BODY) throw new Error('respuesta demasiado grande')
  const entry = { body, gz: null, type: res.headers.get('content-type') ?? 'application/json', at: Date.now(), ttl }
  store(url, entry)
  return entry
}

/* ---------- refresco en segundo plano ---------- */
// Cada URL pedida se recuerda; el servidor la vuelve a consultar solo cuando caduca (sin esperar a una visita) y
// mientras tanto sirve lo último guardado. Así la carga hacia cada fuente no depende de cuántos visitantes haya.
const seen = new Map() // url -> { last, ttl }   (`last`: última vez que alguien la pidió)
const retryAt = new Map() // url -> ms antes de los cuales no se reintenta un refresco fallido
const FORGET = 7 * 24 * HOUR

function refresh(url, ttl) {
  let p = inflight.get(url)
  if (!p) {
    p = fetchUpstream(url, ttl)
      .then(entry => { retryAt.delete(url); dirty = true; return entry })
      .catch(err => { retryAt.set(url, Date.now() + Math.min(ttl / 4, 15 * MIN)); throw err })
      .finally(() => inflight.delete(url))
    inflight.set(url, p)
  }
  return p
}

/** Devuelve { entry, state } con state = HIT | MISS | STALE. Junta peticiones idénticas simultáneas. */
async function getCached(url, ttl) {
  const now = Date.now()
  seen.set(url, { last: now, ttl })
  const hit = cache.get(url)
  if (hit && now - hit.at < hit.ttl) return { entry: hit, state: 'HIT' }
  // caducado: se sirve lo guardado y se renueva en segundo plano. Salvo con PROXY_NO_STALE=1 (scripts/snapshot.mjs): un proceso que dura un par de
  // minutos no llega a usar lo renovado y publicaba copias con avisos de Discord de hasta 7 días (18 nov 2026: BLEACH sin su evento de aniversario).
  if (hit && now - hit.at < STALE_MAX && !NO_STALE) {
    if (now >= (retryAt.get(url) ?? 0)) refresh(url, ttl).catch(() => {})
    return { entry: hit, state: 'STALE' }
  }
  return { entry: await refresh(url, ttl), state: 'MISS' }
}

let refreshing = false
async function refreshDue() {
  if (refreshing) return
  refreshing = true
  try {
    const now = Date.now()
    for (const [url, info] of [...seen]) {
      // Una URL que ya no es fuente permitida (p. ej. gachafocus apagado) se olvida en vez de renovarse.
      if (now - info.last > FORGET || !allowed(url)) { seen.delete(url); cache.delete(url); continue }
      const hit = cache.get(url)
      if (hit && now - hit.at < info.ttl) continue
      if (now < (retryAt.get(url) ?? 0)) continue
      await refresh(url, info.ttl).catch(() => {})
    }
  } finally { refreshing = false }
}

/* ---------- caché en disco: sobrevive a los reinicios ---------- */
const DATA_DIR = process.env.DATA_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.cache')
const SNAPSHOT = path.join(DATA_DIR, 'proxy-cache.json')
const TEXTUAL = /^(text\/|application\/(json|javascript))/
let dirty = false

async function saveSnapshot() {
  if (!dirty) return
  dirty = false
  try {
    const entries = {}
    for (const [url, e] of cache) {
      if (!TEXTUAL.test(e.type)) continue
      entries[url] = { type: e.type, at: e.at, ttl: e.ttl, body: e.body.toString('utf8'), seen: seen.get(url) }
    }
    await mkdir(DATA_DIR, { recursive: true })
    await writeFile(`${SNAPSHOT}.tmp`, JSON.stringify(entries))
    await rename(`${SNAPSHOT}.tmp`, SNAPSHOT)
  } catch (err) { console.error(`[proxy] no se pudo guardar la caché: ${err.message}`) }
}

/** ¿La URL sigue siendo de una fuente permitida? (la caché en disco puede traer URLs de fuentes ya retiradas) */
function allowed(url) {
  try { const u = new URL(url); return u.protocol === 'https:' && SOURCES.some(s => s.test(u)) } catch { return false }
}

async function loadSnapshot() {
  try {
    const entries = JSON.parse(await readFile(SNAPSHOT, 'utf8'))
    let n = 0
    for (const [url, e] of Object.entries(entries)) {
      if (Date.now() - e.at > STALE_MAX || !allowed(url)) continue
      store(url, { body: Buffer.from(e.body, 'utf8'), gz: null, type: e.type, at: e.at, ttl: e.ttl })
      if (e.seen) seen.set(url, e.seen)
      n++
    }
    if (n) console.log(`[proxy] caché restaurada: ${n} fuentes`)
  } catch { /* primera vez o archivo ilegible: se empieza vacía */ }
}

/* Pausas por sitio en disco: un reinicio del proceso no vuelve a mandar peticiones a un sitio que nos tiene bloqueados.
   (Un redeploy en Botkeep borra .cache/: entonces bastan BLOCK_AFTER rechazos para volver a la pausa larga.) */
const HOSTS_FILE = path.join(DATA_DIR, 'proxy-hosts.json')
function saveHosts() {
  const out = {}
  for (const [host, st] of hostState) if (st.fails) out[host] = { until: st.until, fails: st.fails }
  mkdir(DATA_DIR, { recursive: true })
    .then(() => writeFile(`${HOSTS_FILE}.tmp`, JSON.stringify(out)))
    .then(() => rename(`${HOSTS_FILE}.tmp`, HOSTS_FILE))
    .catch(err => console.error(`[proxy] no se pudieron guardar las pausas: ${err.message}`))
}
async function loadHosts() {
  try {
    const saved = JSON.parse(await readFile(HOSTS_FILE, 'utf8'))
    for (const [host, st] of Object.entries(saved)) {
      if (!hostState.has(host)) hostState.set(host, { until: Number(st.until) || 0, flip: false, fails: Number(st.fails) || 0 })
      if (Number(st.until) > Date.now()) console.log(`[proxy] ${host} sigue en pausa hasta ${new Date(Number(st.until)).toISOString()} (${st.fails} rechazos seguidos)`)
    }
  } catch { /* sin pausas guardadas */ }
}

loadSnapshot()
loadHosts()
setInterval(() => { refreshDue(); saveSnapshot() }, 5 * MIN).unref()
setTimeout(refreshDue, 30_000).unref() // tras un reinicio, renueva lo que ya caducó
/** Guarda la caché en disco (se llama al apagar el servidor). */
export const flushCache = saveSnapshot

/** Para el recolector del servidor: trae una fuente permitida con la misma caché, pausas y límites que el proxy HTTP. */
export async function sourceFetch(url) {
  let target
  try { target = new URL(url) } catch { return new Response('URL inválida', { status: 400 }) }
  const source = target.protocol === 'https:' && !target.username && SOURCES.find(s => s.test(target))
  if (!source) return new Response('Fuente no permitida', { status: 403 })
  try {
    const { entry } = await getCached(target.toString(), source.ttl)
    return new Response(entry.body, { status: 200, headers: { 'content-type': entry.type } })
  } catch (err) {
    // Igual que en /proxy: el motivo real (p. ej. "upstream 403", "upstream 503", un error de red) queda en el log; el recolector solo ve el 502.
    if (!/en pausa/.test(String(err.message))) console.error(`[proxy] ${source.name} ${target.pathname}: ${err.message ?? err}`)
    return new Response(String(err.message ?? err), { status: 502 })
  }
}

/* ---------- límite de peticiones por IP ---------- */
const buckets = new Map()
export function limited(ip) {
  const now = Date.now()
  let b = buckets.get(ip)
  if (!b || now > b.reset) { b = { n: 0, reset: now + MIN }; buckets.set(ip, b) }
  b.n++
  return b.n > RATE_PER_MIN
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (now > b.reset) buckets.delete(k) }, MIN).unref()

export const clientIp = req => (req.headers['x-forwarded-for']?.toString().split(',')[0].trim()) || req.socket.remoteAddress || 'unknown'

/* ---------- respuesta ---------- */
const COMPRESSIBLE = /^(text\/|application\/(json|javascript|manifest\+json)|image\/svg)/

function send(res, status, headers, body) {
  res.writeHead(status, { 'x-content-type-options': 'nosniff', ...headers })
  res.end(body)
}

const acceptsGzip = req => /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')

/** Atiende GET /proxy?u=<url>. `url` es la URL de la petición ya interpretada. */
export async function handleProxy(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { allow: 'GET, HEAD' }, 'Método no permitido')
  if (limited(clientIp(req))) return send(res, 429, { 'retry-after': '60' }, 'Demasiadas peticiones')
  let target
  try { target = new URL(url.searchParams.get('u') ?? '') } catch { return send(res, 400, {}, 'URL inválida') }
  const source = target.protocol === 'https:' && !target.username && SOURCES.find(s => s.test(target))
  // Las fuentes internas (Discord, con el token del servidor) solo las usa el recolector.
  if (!source || source.internal) return send(res, 403, {}, 'Fuente no permitida')

  try {
    const { entry, state } = await getCached(target.toString(), source.ttl)
    const headers = {
      'content-type': entry.type,
      'cache-control': 'public, max-age=60',
      'x-cache': state,
      vary: 'accept-encoding',
    }
    let body = entry.body
    if (acceptsGzip(req) && COMPRESSIBLE.test(entry.type)) {
      entry.gz ??= await gzip(entry.body)
      body = entry.gz
      headers['content-encoding'] = 'gzip'
    }
    send(res, 200, headers, req.method === 'HEAD' ? undefined : body)
  } catch (err) {
    if (!/en pausa/.test(err.message)) console.error(`[proxy] ${source.name} ${target.pathname}: ${err.message}`)
    send(res, 502, { 'cache-control': 'no-store' }, 'La fuente no responde')
  }
}
