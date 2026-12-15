/**
 * Probabilidad de conseguir al DESTACADO de un banner con N tiradas (pestaña Tiradas, 10 dic 2026; el dueño: "mejorar la calculadora para todos los
 * gachas"). Antes la ficha solo comparaba tus tiradas con el pity ("llegas / te faltan"), y en casi todos los juegos llegar al pity no es tenerlo:
 * hay pity suave, 50/50, garantía tras perderlo y canjes. Aquí va el sistema de cada juego y un cálculo exacto (programación dinámica, sin azar):
 *
 *  - base  = probabilidad de la rareza máxima por tirada.
 *  - soft / inc = desde la tirada `soft` (contando desde el último de rareza máxima), la probabilidad sube `inc` en cada tirada.
 *  - hard  = rareza máxima segura en esa tirada.
 *  - feat  = de cada rareza máxima, la parte que es el destacado que quieres (0,5 = 50/50; 1 = sin 50/50).
 *  - guar  = si pierdes el 50/50, el siguiente es el destacado.
 *  - spark = con esas tiradas se canjea el destacado (puntos de canje, mileage…); `once` = una sola vez por banner; `carry` = los puntos pasan
 *    al banner siguiente (entonces "llevas" cuenta como puntos acumulados).
 *
 * Sin `base` (juegos que no publican tasas o con sistemas raros) solo se calcula la garantía: con cuántas tiradas lo tienes seguro.
 * Las cifras salen de las páginas de reglas de cada juego (las mismas fuentes citadas en `ECON` de pullPlan.ts, más las tablas de probabilidad
 * oficiales de la ventana de detalles del gacha). Pity suave: el de las tablas de la comunidad cuando el juego no lo publica (Genshin/HSR/ZZZ: +6 %
 * por tirada desde la 74, de los análisis de millones de tiradas de paimon.moe y starrailstation; WuWa: desde la 66). Es una estimación: la
 * ficha lo dice ("≈").
 */
export interface Odds {
  base?: number
  soft?: number
  inc?: number
  hard?: number
  feat?: number
  guar?: boolean
  spark?: number
  once?: boolean
  carry?: boolean
}

/** Sistemas por `api` del juego (como ECON). */
export const ODDS: Record<string, Odds> = {
  // HoYoverse: 0,6 % de 5★, pity duro 90, 50/50 con garantía. Genshin: "Capturing Radiance" (desde la 5.0) gana el 50/50 de vez en cuando
  // aunque lo pierdas: ≈ 55 % efectivo (análisis de la comunidad sobre las tiradas de paimon.moe).
  genshin: { base: .006, soft: 74, inc: .06, hard: 90, feat: .55, guar: true },
  starrail: { base: .006, soft: 74, inc: .06, hard: 90, feat: .5, guar: true },
  zenless: { base: .006, soft: 74, inc: .06, hard: 90, feat: .5, guar: true },
  // WuWa: 0,8 %, pity duro 80, 50/50 con garantía; el suave empieza hacia la 66.
  wuwa: { base: .008, soft: 66, inc: .04, hard: 80, feat: .5, guar: true },
  // Reverse: 1999: 1,5 % de 6★, sube desde la 61 y es seguro a las 70; 50/50 con garantía.
  reverse1999: { base: .015, soft: 61, inc: .025, hard: 70, feat: .5, guar: true },
  // Arknights: 2 % de 6★, +2 % por tirada desde la 51 (seguro hacia la 99); en los limitados el 70 % se reparte entre dos destacados (35 % el
  // tuyo) y a las 300 tiradas se canjea uno (una vez por banner).
  arknights: { base: .02, soft: 51, inc: .02, hard: 99, feat: .35, spark: 300, once: true },
  // Endfield: 0,8 % de 6★, seguro a las 80 y el destacado es el 50 %; a las 120 tiradas del mismo banner, el destacado seguro (una vez).
  endfield: { base: .008, soft: 66, inc: .05, hard: 80, feat: .5, spark: 120, once: true },
  // Blue Archive: 3 % de 3★, el destacado 0,7 %; sin pity, canje a las 200 (los puntos no pasan de banner).
  bluearchive: { base: .03, feat: .7 / 3, spark: 200 },
  // NIKKE: 4 % de SSR, el destacado 2 %; Gold Mileage: 200 tiradas = el destacado.
  nikke: { base: .04, feat: .5, spark: 200 },
  // Uma: 3 % de SSR, el destacado 0,75 %; 200 puntos = el destacado.
  uma: { base: .03, feat: .25, spark: 200 },
  // FGO: 1 % de SSR, el destacado (uno solo en el banner) 0,8 %; garantizado a las 330 (una vez por banner, servidores JP y NA).
  fgo: { base: .01, feat: .8, spark: 330, once: true },
  // PGR: en los limitados de construcción el destacado es seguro a las 60 (tasa base 2 % de rango S).
  pgr: { base: .02, hard: 60, feat: 1 },
  // GFL2: 0,6 %, seguro a las 80, 50/50 con garantía (como mucho 160). Sin pity suave publicado: se usa la tasa base hasta el duro (a la baja).
  gfl2: { base: .006, hard: 80, feat: .5, guar: true },
  dna: { hard: 90, feat: .5, guar: true },
  // BLEACH: seguro a las 80 y sin 50/50.
  bleach: { hard: 80, feat: 1 },
  // MHO: SSR a las 90; el destacado, a las 120 (una vez por banner).
  mho: { hard: 90, feat: .5, spark: 120, once: true },
  // Persona 5X, modo "Targeted": el destacado seguro a las 110.
  persona5x: { hard: 110, feat: 1 },
  // Solo Leveling: ARISE: el destacado seguro a las 80.
  sla: { hard: 80, feat: 1 },
  // 7DS Origin: SSR a las 80 (50 % el destacado) y el destacado, a las 120.
  sevendso: { hard: 80, feat: .5, spark: 120, once: true },
  // Love and Deepspace: 5★ a las 70, 50/50 con garantía (140 como mucho).
  lads: { hard: 70, feat: .5, guar: true },
  // Azur Promilia: 5★ a las 90, sin 50/50, el contador pasa de banner.
  azurpromilia: { hard: 90, feat: 1 },
  // Tower of Fantasy: SSR a las 80; el arma destacada, a las 120 (Flame Gold).
  tof: { hard: 80, feat: .5, spark: 120, once: true },
  // Cookie Run: Kingdom: en el gacha legendario de la actualización la Galleta destacada sale con un 0,3006 % por tirada (sus Piedras del Alma
  // aparte) y cada 250 tiradas se recibe una copia (cookierun.wiki, "Clarion of the First Gacha", tabla de probabilidades del juego).
  crk: { base: .003006, feat: 1, spark: 250 },
  // MAke Drama: 2 % el destacado, kilometraje de 200 que pasa al siguiente banner.
  makedrama: { base: .02, feat: 1, spark: 200, carry: true },
  // Canjes puros (sin tasa del destacado fiable o con varias tasas): solo la garantía.
  granblue: { spark: 300 }, pjsk: { spark: 300 }, exedra: { spark: 200 }, trickcal: { spark: 200 }, starsavior: { spark: 200 },
  suikoden: { spark: 200 }, daphne: { spark: 100 }, feh: { spark: 40, carry: true }, pmex: { spark: 134 }, horizonwalker: { spark: 50, carry: true },
  etheria: { hard: 80, feat: .5 }, morimens: { hard: 90, feat: 1, carry: true },
  petitplanet: { hard: 10, feat: 1 },
  // Heaven Burns Red (servidor global): 1 punto de canje por tirada y 150 = la Memoria SS destacada (Yostar lo bajó de los 200 de JP; RPG Site,
  // "Localization Adjustments", nov 2024). Los puntos se pierden al acabar el banner. La tasa del destacado no se publica fuera del juego: solo la garantía.
  hbr: { spark: 150 },
  // Silver Palace (avisos oficiales de "Limited-Time Repertoire", 14 dic 2026): 0,8 % de 5★, de ellos el limitado 0,4 % (50/50 en cada 5★, sin
  // garantía tras perderlo); el limitado es seguro en 100 tiradas y la cuenta pasa al siguiente banner limitado hasta que sale.
  silverpalace: { base: .008, hard: 100, feat: .5, carry: true },
}

/** Tiradas que hacen falta, como mucho, para `k` copias del destacado (null si el juego no tiene garantía). */
export function worstCase(o: Odds, k: number, pity: number, guar: boolean): number | null {
  if (k <= 0) return 0
  let best: number | null = null
  if (o.hard && (o.feat === 1 || o.guar)) {
    // Primera copia: con garantía, `hard - pity`; si no, hasta dos pity (pierdes el 50/50 en el primero). Las demás: lo mismo desde cero.
    const first = o.hard - Math.min(pity, o.hard - 1) + (o.feat === 1 || guar ? 0 : o.hard)
    best = first + (k - 1) * o.hard * (o.feat === 1 ? 1 : 2)
  }
  if (o.spark) {
    const pts = o.carry ? pity : 0
    const bySpark = o.once ? (k === 1 ? o.spark - pts : null) : o.spark * k - pts
    if (bySpark !== null && (best === null || bySpark < best)) best = Math.max(0, bySpark)
  }
  return best
}

/**
 * Probabilidad (0–1) de tener al menos `k` copias del destacado con `n` tiradas, partiendo de `pity` tiradas desde el último de rareza máxima
 * (o puntos de canje, en los juegos con `carry`) y de `guar` (perdiste el 50/50). null si el juego no publica tasas: solo vale la garantía.
 */
export function chance(o: Odds, n: number, k: number, pity: number, guar: boolean): number | null {
  if (k <= 0) return 1
  n = Math.max(0, Math.floor(n))
  // Copias que da el canje con estas tiradas.
  let sparked = 0
  if (o.spark) {
    const pts = n + (o.carry ? pity : 0)
    sparked = o.once ? (pts >= o.spark ? 1 : 0) : Math.floor(pts / o.spark)
  }
  const need = k - sparked
  if (need <= 0) return 1
  if (o.base === undefined) {
    const w = worstCase({ ...o, spark: undefined }, need, pity, guar)
    return w !== null && n >= w ? 1 : null
  }
  const feat = o.feat ?? 1
  const H = o.hard ?? 0
  const P = H || 1                      // estados de pity (sin pity duro, el contador no importa)
  const rate = (p: number) => {         // p = tiradas desde el último (la que se hace ahora es la p+1)
    const t = p + 1
    if (H && t >= H) return 1
    if (o.soft && o.inc && t >= o.soft) return Math.min(1, o.base! + o.inc * (t - o.soft + 1))
    return o.base!
  }
  // dist[c][p][g]: probabilidad de llevar c copias (c < need), p de pity y g = garantizado.
  const idx = (c: number, p: number, g: number) => (c * P + p) * 2 + g
  let dist = new Float64Array(need * P * 2)
  dist[idx(0, H ? Math.min(pity, H - 1) : 0, guar && o.guar ? 1 : 0)] = 1
  let done = 0
  for (let s = 0; s < n; s++) {
    const next = new Float64Array(dist.length)
    for (let c = 0; c < need; c++) for (let p = 0; p < P; p++) for (let g = 0; g < 2; g++) {
      const m = dist[idx(c, p, g)]
      if (!m) continue
      const r = rate(p)
      // No sale la rareza máxima: sube el pity.
      if (r < 1) next[idx(c, H ? Math.min(p + 1, H - 1) : 0, g)] += m * (1 - r)
      // Sale: es el destacado (seguro si vas garantizado) o pierdes el 50/50.
      const win = g ? 1 : feat
      const hit = m * r * win
      if (c + 1 >= need) done += hit; else next[idx(c + 1, 0, 0)] += hit
      const lose = m * r * (1 - win)
      if (lose) next[idx(c, 0, o.guar ? 1 : 0)] += lose
    }
    dist = next
    if (done > 1 - 1e-9) return 1
  }
  return Math.min(1, done)
}

/** Lo que se pregunta en la ficha: "llevas" mide tiradas desde el último (pity) o puntos de canje acumulados. */
export const pityKind = (o: Odds): 'pity' | 'points' | null => (o.hard ? 'pity' : o.spark && o.carry ? 'points' : null)
