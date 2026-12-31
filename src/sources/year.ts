const DAY = 86_400_000

/**
 * Año de una fecha que no lo trae, a partir de la fecha del aviso: "January 7" publicado el 30 dic es del año siguiente, y "December 17" en un
 * aviso de enero, del anterior. Con más de 240 días de distancia se cambia de año (deja margen a eventos que duran meses).
 * Hasta el 31 dic 2026 varios lectores usaban el año del aviso sin más: lo anunciado en diciembre para enero salía un año atrás y se descartaba.
 */
export function yearNear(year: number, month0: number, day: number, posted?: number): number {
  if (posted === undefined) return year
  const at = Date.UTC(year, month0, day)
  return at < posted - 240 * DAY ? year + 1 : at > posted + 240 * DAY ? year - 1 : year
}
