import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import './sobrio.css' // capa sobria: para volver a la versión anterior, borra esta línea
import './botones.css' // botones y navegación más pulidos (prueba): para quitarlo, borra esta línea
import './lite' // modo ligero (html.lite) para móviles de gama muy baja o que no aguantan la página: ver src/lite.ts
import './lite.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
}
