/**
 * Cabecera de escritorio en UNA línea (31 dic 2026, dueño: "en ciertas resoluciones se empuja todo hacia abajo"). Cada skin tiene otra letra y
 * otros botones, y cada idioma otros textos, así que en vez de adivinar anchos se mide y se recorta solo lo necesario (`data-head`, sobrio.css):
 *   0 todo · 1 sin el texto de sincronizar · 2 además "Línea" en vez de "Línea de tiempo" · 3 además sin los adornos de la
 *   skin (contadores de Azur Lane, código de barras de PGR, emblema de FGO) · 4 además pestañas algo más pequeñas ·
 *   5 no cabe (tabletas): logo y botones arriba, pestañas debajo a todo el ancho.
 * En móvil (≤ 700 px) manda el CSS de siempre.
 */
export function fitHeader(header: HTMLElement): () => void {
  const nav = header.querySelector<HTMLElement>('nav'), actions = header.querySelector<HTMLElement>('.head-actions')
  const brand = header.querySelector<HTMLElement>('.brand')
  if (!nav || !actions || !brand) return () => {}
  const oneLine = () => {
    const n = nav.getBoundingClientRect(), a = actions.getBoundingClientRect(), b = brand.getBoundingClientRect()
    return a.top < n.bottom && n.top < b.bottom && a.left >= n.right
  }
  const fit = () => {
    if (window.innerWidth <= 700) { delete header.dataset.head; return }
    for (let i = 0; i <= 5; i++) {
      header.dataset.head = String(i)
      if (i < 5 && oneLine()) return
    }
  }
  fit()
  // Avisa al cambiar el ancho de la ventana, la skin, el idioma o cuando llega la letra de la skin: todo eso cambia alguna de estas medidas.
  const ro = new ResizeObserver(fit)
  for (const el of [header, brand, nav, actions]) ro.observe(el)
  return () => ro.disconnect()
}
