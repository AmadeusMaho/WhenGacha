import type { RewardItem } from '../types'

/**
 * Tiradas que da un evento según el texto de su aviso oficial ("Radiant Tide x5", "Clear Drop x400", "10 Advanced Recruit Vouchers").
 * Como `pullsOf` de HoYoverse (ennead.ts): cada billete de tirada cuenta 1 y la moneda premium se divide por lo que cuesta una tirada.
 * Solo juegos cuyos avisos detallan las recompensas; si un aviso no las da, el evento queda con 0 (= desconocido, sin veredicto).
 */
const RULES: Record<string, { item: RegExp; per: number }[]> = {
  // Wuthering Waves: 160 Astrite por tirada; Radiant (limitada), Forging (armas) y Lustrous (estándar) Tide = 1 tirada.
  wuwa: [{ item: /^astrites?$/i, per: 160 }, { item: /^(radiant|forging|lustrous) tides?$/i, per: 1 }],
  // Reverse: 1999: 180 Clear Drop por tirada; Unilog = 1 tirada.
  reverse1999: [{ item: /^clear drops?$/i, per: 180 }, { item: /^unilogs?$/i, per: 1 }],
  // NIKKE: 300 Gems por tirada; Advanced Recruit Voucher = 1 tirada.
  // NIKKE: 300 Gems por tirada; Advanced Recruit Voucher = 1 tirada; los vales del reclutamiento selectivo ("Selective Recruitment (Exclusive) Vouchers") también = 1.
  nikke: [{ item: /^gems?$/i, per: 300 }, { item: /^advanced recruit vouchers?$/i, per: 1 }, { item: /^selective recruitment( exclusive)? vouchers?$/i, per: 1 }],
  // HoYoverse (las mismas equivalencias que `pullsOf` en ennead.ts): 160 de la moneda premium por tirada; cada billete = 1.
  genshin: [{ item: /^primogems?$/i, per: 160 }, { item: /^(intertwined|acquaint) fates?$/i, per: 1 }],
  starrail: [{ item: /^stellar jades?$/i, per: 160 }, { item: /^star rail (special )?pass(es)?$/i, per: 1 }],
  zenless: [{ item: /^polychromes?$/i, per: 160 }, { item: /^(encrypted )?master tapes?$/i, per: 1 }],
  // Punishing: Gray Raven: cada investigación cuesta 250 Black Card o 250 billetes ("Research Consumption: 250 Event Construct R&D Tickets for each
  // research attempt", nota de versión 4527); algunos banners de colaboración bajan a 175-180, así que la cifra es un mínimo.
  // Arknights: 600 Orundum por tirada; Headhunting Permit = 1 (y el de 10 = 10, que el aviso escribe aparte).
  arknights: [{ item: /^orundum$/i, per: 600 }, { item: /^headhunting permits?$/i, per: 1 }],
  // AFK Journey: Invite Letter = 1 tirada (All-Hero Recruitment); 300 Diamonds = 1 Invite Letter.
  afkjourney: [{ item: /^invite letters?$/i, per: 1 }, { item: /^diamonds?$/i, per: 300 }],
  // Infinity Nikki: Revelation Crystal = 1 tirada; la tienda lo vende por 120 Diamonds (wiki, página "Revelation Crystal").
  infinitynikki: [{ item: /^(limited-time )?revelation crystals?$/i, per: 1 }, { item: /^diamonds?$/i, per: 120 }],
  // 200 Dia = 1 tirada (= 1 Draw Ticket), confirmado por el dueño el 9 nov 2026. "Free Dia"/"Paid Dia" cuentan igual.
  bd2: [{ item: /^draw tickets?$/i, per: 1 }, { item: /^((free|paid) )?dias?$/i, per: 200 }],
  // Azur Lane: la construcción limitada (la de los banners de evento) cuesta 2 Wisdom Cubes + 1500 monedas; los grupos permanentes, 1 cubo
  // (wiki azurlane.koumakan.jp, página "Building"). Se cuenta a 2 cubos por tirada.
  azurlane: [{ item: /^wisdom cubes?$/i, per: 2 }],
  pgr: [{ item: /^black cards?$/i, per: 250 }, { item: /^(event|basic) construct r&d tickets?$/i, per: 250 }, { item: /^target weapon r&d tickets?$/i, per: 250 }],
  // Equivalencias añadidas el 9 nov 2026, cada una comprobada en su wiki o en guías que coinciden entre sí. Los billetes con cifra delante
  // ("1-Recruitment Ticket", "10-Recruitment Ticket" de Blue Archive) no los separa bien el lector de "Nombre xN", así que no se cuentan.
  // Blue Archive: 120 Pyroxene por reclutamiento (bluearchive.wiki, FAQ: "A 1 ticket = 120 pyroxene"; pity = 24.000 = 200 tiradas).
  // Billetes (confirmado por el dueño, 9 nov 2026): "1-Recruitment Ticket" = 1 tirada y "10-Recruitment Ticket" = 10 (un billete que tira 10).
  // `pullsIn` los reescribe antes como "Single/Ten Recruitment Ticket", porque el lector de "Nombre xN" no admite la cifra pegada al nombre.
  // "up to 200 FREE recruitments!" (5.º aniversario, nov 2026): reclutamientos gratis diarios = 1 tirada cada uno.
  bluearchive: [{ item: /^pyroxenes?$/i, per: 120 }, { item: /^single recruitment tickets?$/i, per: 1 }, { item: /^ten recruitment tickets?$/i, per: 0.1 }, { item: /^free recruitments?$/i, per: 1 }],
  // Limbus Company: extracción simple = 130 Lunacy (limbuscompany.wiki.gg, página "Lunacy").
  // Decaextraction Ticket = 10 extracciones (el del 10.º aniversario, con 3★ garantizado; Steam, 17 nov 2026); Extraction Ticket = 1.
  limbus: [{ item: /^lunacy$/i, per: 130 }, { item: /^decaextraction tickets?$/i, per: 0.1 }, { item: /^extraction tickets?$/i, per: 1 }],
  // Fate/Grand Order: 3 Saint Quartz por invocación (fategrandorder.fandom.com, "Saint Quartz"); Summon Ticket = 1.
  fgo: [{ item: /^saint quartz$/i, per: 3 }, { item: /^summon tickets?$/i, per: 1 }],
  // Honkai Impact 3rd: los suministros limitados cuestan 280 Crystals; cada Supply Card = 1 tirada (honkaiimpact3.fandom.com, "Supply").
  honkai3: [{ item: /^crystals?$/i, per: 280 }, { item: /^(expansion|focused|equipment|battlesuit|astralop) supply cards?$/i, per: 1 }],
  // Chaos Zero Nightmare: 160 Crystals = 1 Rescue Anchor (estándar) o Rescue Amplifier (limitado) = 1 tirada (Prydwen, guía "Gacha System").
  // "Signal Amplification Anchor" = 1 tirada del banner limitado (confirmado por el dueño, 9 nov 2026).
  czn: [{ item: /^crystals?$/i, per: 160 }, { item: /^rescue (anchor|amplifier)s?$/i, per: 1 }, { item: /^signal amplification anchors?$/i, per: 1 }],
  // Stella Sora: 300 Stellanite Dust por tirada (confirmado por el dueño, 9 nov 2026).
  stellasora: [{ item: /^stellanite dust$/i, per: 300 }],
  // Epic Seven: 5 Covenant Bookmarks por invocación; 100 Skystones = 5 Bookmarks = 1 tirada (confirmado por el dueño, 9 nov 2026).
  epic7: [{ item: /^covenant bookmarks?$/i, per: 5 }, { item: /^skystones?$/i, per: 100 }],
  // Arknights: Endfield: 500 Oroberyl por tirada; los HH Permit = 1 (Prydwen y varias guías, mismas cifras).
  endfield: [{ item: /^oroberyl$/i, per: 500 }, { item: /^(.+ )?(hh|headhunting) permits?$/i, per: 1 }],
  // Neverness to Everness: 160 Annulith por tirada; Solid Dice (limitado) y Fabricated Dice (estándar) = 1 (Prydwen y guías, mismas cifras).
  nte: [{ item: /^annulith$/i, per: 160 }, { item: /^(solid|fabricated) dice$/i, per: 1 }],
  // Umamusume: 150 Carats por scout; los Scout Ticket = 1 (guías de Sportskeeda, bo3.gg y Game8, mismas cifras).
  // Duet Night Abyss (Game8, "Myriad Gacha Currency", 12 nov 2026): 1 Hourglass por tirada; 160 Phoxene o Phoxene Plumule = 1 Hourglass.
  // Prismatic (banner limitado) y Pristine (permanente) cuentan los dos, como las Tides de WuWa. Solo hay gacha de cosméticos.
  dna: [{ item: /^(prismatic|pristine) hourglass(es)?$/i, per: 1 }, { item: /^phoxene( plumules?)?$/i, per: 160 }],
  // Trickcal: Chibi Go: 100 Crystal Leaf por reclutamiento, 1000 el x10 (Prydwen, "1 summon costs 100 Crystal Leafs"; lootandwaifus, "500 gems (5 singles)").
  // Recruitment Ticket = 1. Los Card Ticket (gacha de cartas) no cuentan.
  trickcal: [{ item: /^crystal lea(f|ves|fs)$/i, per: 100 }, { item: /^(special |rate-up )?recruitment tickets?$/i, per: 1 }],
  // "Trainee Scout Ticket" es el nombre de Global (GameTora) del ticket de personaje.
  uma: [{ item: /^carats?$/i, per: 150 }, { item: /^((support card|character|uma musume|trainee) )?scout tickets?$/i, per: 1 }],
  // Girls' Frontline 2: Exilium (IOP Wiki, "Recruitment"): 150 Collapse Piece por tirada; Targeted Access Permission = 1 (banner limitado).
  // Access Permission es del banner permanente: se lista, pero no cuenta (como los billetes estándar de HoYoverse).
  gfl2: [{ item: /^collapse pieces?$/i, per: 150 }, { item: /^targeted access permissions?$/i, per: 1 }],
  // Monster Hunter Outlanders (GameWith, "How to Farm Rutacoin"): 150 Rutacoin por contrato; Featured Contract = 1 (banner destacado).
  // Standard Contract (permanente y rotatorio) no cuenta.
  mho: [{ item: /^rutacoins?$/i, per: 150 }, { item: /^featured contracts?$/i, per: 1 }],
  // BLEACH: Soul Resonance: 160 Spiritual Jade por tirada (guías de BlueStacks y BitTopup: "12,800 Jade" para el pity de 80). Los códigos lo
  // llaman también "Jades". El billete del banner limitado ("Limited Gacha Ticket", avisos oficiales) = 1; el de stamps ("Limited Stamp Gacha Ticket")
  // es del banner de armas y no cuenta.
  bleach: [{ item: /^(spiritual )?jades?$/i, per: 160 }, { item: /^limited gacha tickets?$/i, per: 1 }],
  // Onmyoji (wiki de Fandom, "Summon"): una invocación con Mystery Amulet = 1; con Jade, 100 por invocación ("Jade with 100 Jade").
  onmyoji: [{ item: /^mystery amulets?$/i, per: 1 }, { item: /^jades?$/i, per: 100 }],
  // Path to Nowhere: 180 Hypercubes por arresto, 1800 el x10 (guías de appgamer y hostedgg, mismas cifras; la wiki no tiene la tabla de precios).
  ptn: [{ item: /^hypercubes?$/i, per: 180 }],
  // Sword of Convallaria (BlueStacks, "SoC gacha guide"; GameWith, "How To Get Secret Fate"): 150 Hope Luxite o 1 Secret Fate por invocación.
  soc: [{ item: /^(hope )?luxites?$/i, per: 150 }, { item: /^secret fates?$/i, per: 1 }],
  // MONGIL: STAR DIVE (GameWith y Prydwen): el banner limitado usa Compass of Destiny (1 por tirada); 160 Starlight Crystal = 1 Compass.
  // Compass of Memory (artefactos) y Compass of Promise (permanente) no cuentan para el banner de personaje.
  // Suikoden STAR LEAP (Kaiden.gg): 150 Fantasy Stones por tirada ("1,500 Fantasy Stones, enough for a 10-pull"; "24,000 … worth 160 gacha pulls").
  // Los billetes de temporada ("Season 1 Gacha Ticket") = 1. Los "Guaranteed Ticket" de los puntos no son tiradas.
  // Wizardry Variants Daphne: cada "Unique Remains" (limitado) cuesta 200 Gems of Org o se recibe suelto = 1 tirada (guía de la comunidad,
  // wizardry.fasterthoughts.io "Free-to-Play Resources"; la tienda oficial vende 11 por 2000). Los "Remains of …" del intercambio son el
  // destacado garantizado, no una tirada.
  daphne: [{ item: /^gems? of org$/i, per: 200 }, { item: /^unique remains$/i, per: 1 }],
  // Aniimo: el único gacha es Lightweave (trajes); cada tirada es 1 Lightweave Ticket, que la tienda vende por 38 Glimmer (o 38 Lumin Crystals).
  // Glimmer solo compra 20 sueltos más un pack de 5 por traje (allthings.how, gurugamer, oct 2026): la cifra es orientativa.
  aniimo: [{ item: /^glimmer$/i, per: 38 }, { item: /^lightweave tickets?$/i, per: 1 }],
  // StarSavior: 200 Stellagems por Observation (gamingonphone, reseña); cada billete de Observation (destacado, estándar o exclusivo) es 1 tirada.
  // Los "Envelope" son sobres con varios billetes de contenido variable: no se cuentan.
  starsavior: [{ item: /^stellagems?$/i, per: 200 }, { item: /observation tickets?$/i, per: 1 }],
  // Horizon Walker: 100 Extercium por Special Search (gacha.gg, "50 pulls cost 5,000 Extercium"); cada FairyNet Special Search Ticket es 1 tirada.
  // Los Multi-Search Ticket son del banner permanente y los "Piece" hay que juntarlos: no se cuentan.
  horizonwalker: [{ item: /^extercium$/i, per: 100 }, { item: /^fairynet special search tickets?$/i, per: 1 }],
  // MAke Drama: MAD: 120 Seeds por invocación (precio de los banners Rate-Up en los datos del juego); cada Rate-Up Summon Ticket es 1. Los Regular
  // Summon Ticket son del banner permanente: no se cuentan.
  makedrama: [{ item: /^seeds?$/i, per: 120 }, { item: /^rate-up summon tickets?$/i, per: 1 }],
  // Fire Emblem Heroes: una sesión de 5 tiradas cuesta 5+4+4+4+3 = 20 Orbes (wiki, "Summoning"): 4 Orbes por tirada.
  feh: [{ item: /^orbs?$/i, per: 4 }],
  // Sword Master Story: cada Ruby Summon Ticket es 1 tirada. Lo que cuesta una tirada en Rubíes no lo publica ninguna guía: no se convierte.
  // Persona 5X (25 nov 2026; Prydwen "Gacha System", Game8): 150 Meta Jewels por tirada; Platinum Ticket = tirada del contrato limitado y Platinum
  // Milicoin = la del de arma (los nombres globales de Predetermined Fate / Coin).
  persona5x: [{ item: /^meta jewels?$/i, per: 150 }, { item: /^platinum (tickets?|milicoins?)$/i, per: 1 }],
  swordmaster: [{ item: /^ruby summ?on tickets?$/i, per: 1 }],
  suikoden: [{ item: /^fantasy stones?$/i, per: 150 }, { item: /^season \d+ gacha tickets?$/i, per: 1 }],
  mongil: [{ item: /^compass(es)? of destiny$/i, per: 1 }, { item: /^starlight crystals?$/i, per: 160 }],
  // Solo Leveling: ARISE (27 nov 2026; guías de progameguides, oneesports y sportskeeda, mismas cifras): 250 Essence Stones por tirada; el Rate Up Draw
  // Ticket y el Custom Draw Ticket = 1 tirada.
  sla: [{ item: /^essence stones?$/i, per: 250 }, { item: /^(special )?(rate up|custom) draw tickets?$/i, per: 1 }],
  // Pokémon Masters EX (Serebii, "Sync Pair Scout"): 300 Gems por scout (3000 el de 10); Scout Ticket = 1.
  pmex: [{ item: /^gems?$/i, per: 300 }, { item: /^(.+ )?scout tickets?$/i, per: 1 }],
  // Yu-Gi-Oh! Master Duel: 100 Gems por pack (1000 el de 10, en la tienda); cada "Pack Ticket" = 1 pack.
  masterduel: [{ item: /^gems?$/i, per: 100 }, { item: /pack tickets?$/i, per: 1 }],
  // Dragon Ball Legends (guías de sportskeeda y playerassist, mismas cifras): 100 Chrono Crystals por invocación (1000 la de 10).
  dblegends: [{ item: /^chrono crystals?$/i, per: 100 }],
  // Granblue Fantasy (página "Draw" de gbf.wiki): 300 Crystals por tirada (3000 la de 10); Premium Draw Ticket = 1, Premium 10-Part Draw Ticket = 10.
  // Love and Deepspace (página "Wish" de su wiki): 150 Diamonds por deseo; Deepspace Wish (y sus versiones "Limited" y Time Wish: Limited) = 1.
  // Empyrean Wish no: solo sirve en el banner permanente y los especiales.
  lads: [{ item: /^diamonds?$/i, per: 150 }, { item: /^deepspace wish(?:: limited)?$|^time wish: limited$/i, per: 1 }],
  // Azur Promilia (Game8 Japón, "花ノ舞ガチャ": 80 tiradas = 12 800): 160 秘虹晶 (o 星虹, la de pago) por observación.
  // Etheria: Restart (Sportskeeda, Prydwen "Gacha System"): los banners Apex/limitados cuestan 300 Hydra Crystals por tirada.
  // Seven Knights Re:BIRTH: cada vale de invocación («Rate Up Hero Summon Voucher», «… Summon Voucher», «… Summon Ticket») = 1 tirada.
  sk7rebirth: [{ item: /summon (?:voucher|ticket)s?$/i, per: 1 }],
  // BanG Dream! Girls Band Party! (EN): 250 Stars (Star Gems) por tirada; Gacha Ticket = 1 (1 dic 2026: faltaba la regla y sus eventos salían sin tiradas).
  bandori: [{ item: /^stars?$|^star gems?$/i, per: 250 }, { item: /^(?:\d+★ )?gacha tickets?$/i, per: 1 }],
  // HATSUNE MIKU: COLORFUL STAGE!: 300 Crystals por tirada; Gacha Ticket = 1.
  pjsk: [{ item: /^crystals?$/i, per: 300 }, { item: /^gacha tickets?$/i, per: 1 }],
  // The Seven Deadly Sins: Origin (aviso oficial de cada Pick Up; guías de topuplist): 300 Star Fragments por tirada; Hero Pick Up Draw Ticket = 1.
  // Los Regular Hero Draw Tickets son del banner permanente: no cuentan.
  sevendso: [{ item: /^star fragments?$/i, per: 300 }, { item: /^hero pick up draw tickets?$/i, per: 1 }],
  etheria: [{ item: /^hydra crystals?$/i, per: 300 }],
  // Morimens (3 dic 2026; Kaiden "One Awaken: 200 Silver", wiki de Fandom "Awaken"): 200 Silver = 1 tirada; Luminous Core (limitado) y Ethereal
  // Core (regalo de Mythag, también vale en el limitado) = 1. Pure Core es del estándar: no cuenta.
  morimens: [{ item: /^silver$/i, per: 200 }, { item: /^(?:luminous|ethereal) cores?$/i, per: 1 }],
  // Magia Exedra (3 dic 2026, exedra.wiki "Fate Weaves"): 300 Magica Stones por tirada (3000 la de 10); Fate Weave Ticket = 1.
  exedra: [{ item: /^magica stones?$/i, per: 300 }, { item: /^(?:limited )?fate weave tickets?$/i, per: 1 }],
  // CookieRun: OvenBreak (3 dic 2026, cookierun.wiki "Crystals"): sin gacha de Galletas; 2900 Cristales desbloquean una Galleta Épica.
  ovenbreak: [{ item: /^crystals?$/i, per: 2900 }],
  // Cookie Run: Kingdom (10 dic 2026, cookierun.wiki "Gacha (Kingdom)" y los gachas legendarios de cada actualización): 300 Crystals por tirada del
  // Cookie Gacha; Magic Cookie Cutter (destacado) y Special Cookie Cutter (estándar) = 1. El gacha legendario de cada actualización usa su propia
  // moneda (Clarion of the First Times, Light of Resolution…), 100 por tirada: crk.ts la renombra a «Legendary Gacha Token» antes de contar.
  crk: [{ item: /^crystals?$/i, per: 300 }, { item: /^(?:magic|special) cookie cutters?$/i, per: 1 }, { item: /^legendary gacha tokens?$/i, per: 100 }],
  // Petit Planet (4 dic 2026; avisos oficiales de HoYoLAB y outputlag "Gacha Explained"): cada llamada de Starsea Call gasta un silbato. Curio Sea
  // Whistle (New Curios, los limitados) y Sea Whistle (Seasonal Picks) = 1; en la tienda valen 80 y 60 Starberries. Los Lucasprouts no se canjean
  // por silbatos en la versión de lanzamiento: no cuentan.
  petitplanet: [{ item: /^(?:curio )?sea whistles?$/i, per: 1 }, { item: /^starberr(?:y|ies)$/i, per: 80 }],
  // Yu-Gi-Oh! Duel Links (6 dic 2026, duellinksmeta "Gems Report"): 50 Gems por sobre (100 sobres de una Mini Box = 5000 Gems).
  duellinks: [{ item: /^gems?$/i, per: 50 }],
  // Tower of Fantasy (6 dic 2026, su wiki): Red Nucleus (arma limitada) = 1 tirada y cuesta 150 Dark Crystal. Special Voucher (matrices) y Gold
  // Nucleus (permanente) no cuentan: no sirven en el banner de arma limitada, que es el que se calcula.
  tof: [{ item: /^red nucle(?:us|i)$/i, per: 1 }, { item: /^dark crystals?$/i, per: 150 }],
  azurpromilia: [{ item: /^(秘虹晶|星虹)$/, per: 160 }],
  // Heaven Burns Red (10 dic 2026): 300 Quartz por tirada (3000 la de 10). Los billetes "Regular Ticket" y "S-or-Above 10-Roll" sacan del grupo
  // estándar, no del banner del destacado: no cuentan.
  hbr: [{ item: /^quartz$/i, per: 300 }],
  // Silver Palace (15 dic 2026; Game8 "Gacha System Explained" y los avisos oficiales de cada banner): 160 Reactor Crystals por tirada; el Judgement
  // Shot es la tirada del banner limitado de personaje. Simulation Shot (estándar) y Deduction Shot (Motives, el "arma") no cuentan: la calculadora
  // va por el personaje limitado.
  silverpalace: [{ item: /^reactor crystals?$/i, per: 160 }, { item: /^judgement shots?$/i, per: 1 }],
  granblue: [{ item: /^crystals?$/i, per: 300 }, { item: /^premium 10-part draw tickets?$/i, per: 0.1 }, { item: /^premium draw tickets?$/i, per: 1 }],
  // Pokémon TCG Pocket: 12 Pack Hourglass = 1 sobre (la "tirada" del juego); Pack Stamina recarga 1 sobre cada 12 h.
  ptcgp: [{ item: /^pack hourglass(es)?$/i, per: 12 }, { item: /booster$|^promo pack\b/i, per: 1 }],
}

const num = (s: string) => Number(s.replace(/,/g, ''))

export type PullGame = keyof typeof RULES

/** `game` sin reglas (p. ej. Azur Lane): se listan las recompensas, pero no se calculan tiradas. */
export function pullsIn(game: string, lines: string[]): { pulls: number; items: RewardItem[] } {
  const rules = RULES[game] ?? []
  const found = new Map<string, number>()
  // Todas las recompensas "Nombre xN" del bloque (para la ficha del evento), aunque no sean tiradas.
  const all = new Map<string, number>()
  const addAny = (name: string, amount: number) => {
    const n = name.trim().replace(/^.*?(?:rewards?|obtain|get|claim|earn|receive)\s*:?\s*/i, '').replace(/^(and|or|the|a)\s+/i, '').trim()
    const words = n.split(/\s+/)
    if (!amount || !n || words.length > 5 || !/^[A-Z]/.test(n)) return
    all.set(n, (all.get(n) ?? 0) + amount)
  }
  const add = (name: string, amount: number) => {
    // "Players can get Unilog" → se prueban las últimas 1–4 palabras ("Unilog", "get Unilog"…).
    const words = name.trim().split(/\s+/)
    const n = [1, 2, 3, 4, 5].map(k => words.slice(-k).join(' ')).find(c => rules.some(r => r.item.test(c)))
    if (!amount || !n) return
    found.set(n, (found.get(n) ?? 0) + amount)
  }
  for (const raw of lines) {
    // "10-Recruitment Ticket" (Blue Archive) → "Ten Recruitment Ticket": un nombre que empieza por letra, que es lo que leen las expresiones de abajo.
    // "\[Prismatic Hourglass] ×10" (avisos de DNA en Steam): sin los corchetes, que cortaban el nombre antes de la cifra.
    const l = raw.replace(/\b10[- ]Recruitment Ticket/gi, 'Ten Recruitment Ticket').replace(/\b1[- ]Recruitment Ticket/gi, 'Single Recruitment Ticket')
      .replace(/\[([^\][]{2,60})\](?=\s*(?:×|x\s?\d))/gi, '$1')
    // Compensaciones de mantenimiento y precios no son recompensas del evento.
    if (/compensation|price:|cost|consumes|purchase/i.test(l)) continue
    // La x de multiplicar va tras un espacio o pegada a la cifra: "Apex 8" no es "Ape ×8" (BLEACH, "reach Apex 8 or above").
    // Guion solo pegado entre letras ("S-Class Soul Mark", "High-Level Material Supply Chest", PtN): antes se perdía lo de delante del guion.
    // Uno con espacios ("Event - Reward x5") sigue partiendo el nombre.
    for (const m of l.matchAll(/([A-Za-z](?:[A-Za-z'& ]|-(?=[A-Za-z]))*?)(?:\s*×\s?|\s+x\s?|x(?=\d))(\d[\d,]*)/g)) { add(m[1], num(m[2])); addAny(m[1].split(/[,:;]/).pop() ?? '', num(m[2])) }
    for (const m of l.matchAll(/\b(\d[\d,]*)\s+([A-Z][A-Za-z' ]*?)(?=[,.;:)!]|\s+(?:and|to|from|in|for)\b|$)/g)) add(m[2], num(m[1]))
  }
  let pulls = 0
  const items: RewardItem[] = []
  for (const [name, amount] of found) {
    const r = rules.find(r => r.item.test(name))!
    pulls += amount / r.per
    items.push({ name, amount })
  }
  // Primero las de tirada; después el resto de recompensas del aviso (máx. 10 en total).
  for (const [name, amount] of all) if (!items.some(i => i.name.toLowerCase() === name.toLowerCase() || name.toLowerCase().endsWith(i.name.toLowerCase()))) items.push({ name, amount })
  // En la ficha, los billetes de Blue Archive con su nombre del juego.
  const shown = (n: string) => n.replace(/^Ten (?=Recruitment Ticket)/, '10-').replace(/^Single (?=Recruitment Ticket)/, '1-')
  return { pulls: Math.round(pulls * 10) / 10, items: items.slice(0, 10).map(i => ({ ...i, name: shown(i.name) })) }
}

/**
 * Trozo de texto de cada evento: desde su título hasta el siguiente título posterior a su duración. Las cabeceras que no dieron evento
 * (p. ej. "Sign-in Event" con sus partes I y II debajo) se suman al evento siguiente.
 * `titles`: índices de todas las líneas de título; `marks`: título y línea de duración de cada evento, en orden.
 */
export function segments(n: number, titles: number[], marks: { title: number; dur: number }[]): [number, number][] {
  const t = [...titles].sort((a, b) => a - b)
  const own = new Set(marks.map(m => m.title))
  let prevEnd = 0
  return marks.map(m => {
    const end = t.find(x => x > m.dur) ?? n
    let start = m.title
    for (let j = t.indexOf(m.title) - 1; j >= 0 && t[j] >= prevEnd && !own.has(t[j]); j--) start = t[j]
    prevEnd = end
    return [start, end]
  })
}

/**
 * Eventos cuyas tiradas casi nadie consigue (pedido de una usuaria, 15 dic 2026): sorteos, invitaciones y "trae a un amigo". Ejemplo:
 * "New Federation Encounters" de WuWa (30 tiradas sobre el papel, por invitación o sorteo). Se marcan como omitidos por defecto: no cuentan en
 * "tiradas antes de que acabe" ni en la calculadora. El usuario puede volver a contarlos (`AppState.skipped[id] = false`).
 * Solo por el título, salvo invitar a jugadores que vuelven / amigos (eso lo dice la descripción): "Giveaway" en la descripción suele ser un regalo
 * por iniciar sesión (Endfield, GFL2), y los "Invite" de HSR son billetes de moda.
 */
const LOTTERY_TITLE = /federation encounters?|invite[- ]a[- ]friend|friend invitation|refer(?:ral|-a-friend)|\braffle\b|\blotter(?:y|ies)\b|sweepstakes?|lucky draw|\bgiveaway\b/i
const LOTTERY_DESC = /\binvit(?:e|ing) (?:returning|new|your)? ?(?:friends?|players|trailblazers|travel(?:l)?ers)\b|\b(?:raffle|lottery|sweepstakes?|lucky draw)\b/i
export function autoSkip(e: { kind: string; title: string; description?: string }): boolean {
  if (e.kind === 'banner') return false
  return LOTTERY_TITLE.test(e.title) || LOTTERY_DESC.test(e.description ?? '')
}
