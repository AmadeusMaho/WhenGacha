import { useLang, type Lang } from '../i18n'
import { useSupporter } from './premium'

const TXT: Record<Lang, { label: string; tip: string }> = {
  es: { label: 'Founder', tip: 'Founder: apoyaste WhenGacha desde el principio. ¡Gracias! 💛' },
  en: { label: 'Founder', tip: 'Founder: you supported WhenGacha from the start. Thank you! 💛' },
  zh: { label: 'Founder', tip: 'Founder：你从一开始就支持 WhenGacha，谢谢！💛' },
}

/** Insignia "Founder" debajo del nombre de la web (fuera del flujo: la cabecera mide lo mismo con ella y sin ella), para quien donó cuando las skins eran de pago (hasta el 31 dic 2026; antes decía "Premium"). */
export default function SupporterBadge() {
  const lang = useLang()
  const supporter = useSupporter()
  if (!supporter) return null
  const s = TXT[lang] ?? TXT.es
  return <span className="badge-slot"><span className="premium-badge" title={s.tip}>{s.label}</span></span>
}
