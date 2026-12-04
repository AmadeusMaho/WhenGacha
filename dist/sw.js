/* Whengacha service worker: funciona sin conexión y avisa de eventos que terminan. */
const SHELL = 'whengacha-shell-v5' // v5 (5 dic 2026): v4 guardaba también los errores (un 404 de la fuente de runas de Magia Exedra se quedaba para siempre). v4: v3 guardaba respuestas de /api/ (Premium salía desactivado)
const IMGS = 'whengacha-img-v1'
const API = 'whengacha-api-v2'
const KEEP = [SHELL, IMGS, API, 'whengacha-prefs']

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(['./', 'manifest.webmanifest', 'icon-192.png'])).then(() => self.skipWaiting()))
})

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => !KEEP.includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  // API del servidor (Premium, sesión): siempre a la red, nunca desde caché (una respuesta vieja dejaba Premium desactivado).
  if (url.origin === location.origin && url.pathname.startsWith('/api/')) return

  // Datos (fuentes y copias del servidor en /data/): red primero, caché si no hay conexión. Solo se guardan respuestas correctas.
  if (url.hostname === 'api.ennead.cc' || url.pathname === '/proxy' || url.pathname.startsWith('/data/')) {
    e.respondWith(
      fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(API).then(c => c.put(req, copy)) } return res })
        .catch(() => caches.match(req)),
    )
    return
  }
  // Imágenes: caché primero.
  if (req.destination === 'image') {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(IMGS).then(c => c.put(req, copy)) }
        return res
      }).catch(() => hit)),
    )
    return
  }
  // Páginas (index.html): red primero, para que un deploy nuevo se vea en la primera carga; la caché solo sirve sin conexión.
  if (url.origin === location.origin && (req.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html')) {
    e.respondWith(
      fetch(req).then(res => { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)); return res })
        .catch(() => caches.match(req).then(hit => hit || caches.match('./'))),
    )
    return
  }
  // Resto de la app (assets con hash, fuentes, iconos…): caché con actualización en segundo plano. Solo se guardan respuestas correctas
  // (antes también los 404: una fuente que aún no estaba subida se seguía sirviendo rota desde la caché aunque ya existiera).
  if (url.origin === location.origin) {
    e.respondWith(
      caches.match(req).then(hit => {
        const net = fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)) } return res }).catch(() => hit || caches.match('./'))
        return hit || net
      }),
    )
  }
})

async function checkAlerts() {
  const cache = await caches.open('whengacha-prefs')
  const res = await cache.match('alerts.json')
  if (!res) return
  const { enabled, alerts, seen } = await res.json()
  if (!enabled) return
  const now = Date.now()
  const due = alerts.filter(a => a.at <= now && a.end > now && !seen[a.key]).slice(0, 5)
  for (const a of due) {
    await self.registration.showNotification(a.title, { body: a.body, icon: 'icon-192.png', badge: 'icon-192.png', tag: a.key })
    seen[a.key] = now
  }
  if (due.length) await cache.put('alerts.json', new Response(JSON.stringify({ enabled, alerts, seen }), { headers: { 'content-type': 'application/json' } }))
}

self.addEventListener('periodicsync', e => { if (e.tag === 'whengacha-alerts') e.waitUntil(checkAlerts()) })

self.addEventListener('notificationclick', e => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(list => (list[0] ? list[0].focus() : self.clients.openWindow('./'))))
})
