/* Service Worker · Cumpleaños MBA IUB
   - Caché de la app (funciona sin señal)
   - Notificaciones push de Firebase Cloud Messaging (con la app cerrada)
   - Revisión periódica local (Chrome Android con la app instalada)
   Sube VERSION en cada entrega para que el botón "Actualizar" traiga lo nuevo. */
const VERSION = 'v2.0.0';
const SHELL = `cumple-shell-${VERSION}`;
const RUNTIME = 'cumple-runtime';
const DATA = 'cumple-data'; // copia de los cumpleaños para la revisión periódica

const SHELL_FILES = [
  './', './index.html', './manifest.json',
  './icons/icon-96.png', './icons/icon-192.png', './icons/icon-512.png',
  './icons/apple-touch-icon.png', './icons/logo.png', './icons/badge.png'
];

/* ---------- Firebase Cloud Messaging (segundo plano) ---------- */
try {
  importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');
  firebase.initializeApp({
    apiKey: "AIzaSyDmk2mpWvlR8NbZicA7alTh7XFZw1KCtjA",
    authDomain: "cumple-mba.firebaseapp.com",
    projectId: "cumple-mba",
    storageBucket: "cumple-mba.firebasestorage.app",
    messagingSenderId: "34399858328",
    appId: "1:34399858328:web:45f1925353e3348e396aed"
  });
  const messaging = firebase.messaging();
  // Mensajes solo de datos (sin bloque "notification"): los mostramos nosotros
  messaging.onBackgroundMessage((payload) => {
    if (payload.notification) return; // el SDK ya la muestra
    const d = payload.data || {};
    self.registration.showNotification(d.title || 'Cumpleaños MBA', {
      body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/badge.png',
      tag: d.tag || 'cumple', data: { url: d.link || './' }
    });
  });
} catch (e) {
  // Sin red al instalar o navegador sin soporte: la caché sigue funcionando
  console.warn('FCM no disponible en el SW', e);
}

/* ---------- Ciclo de vida ---------- */
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)));
  // No hacemos skipWaiting automático: lo pide el botón "Actualizar"
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('cumple-shell-') && k !== SHELL).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data === 'GET_VERSION' && event.ports[0]) event.ports[0].postMessage(VERSION);
});

/* ---------- Estrategia de red ---------- */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Firestore / Google APIs: nunca interceptar (Firestore tiene su propia caché)
  if (url.hostname.endsWith('googleapis.com') || url.hostname.endsWith('firebaseio.com')) return;

  // Navegación: red primero para recibir actualizaciones, caché si no hay señal
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const c = await caches.open(SHELL); c.put('./index.html', fresh.clone());
        return fresh;
      } catch {
        return (await caches.match('./index.html')) || (await caches.match('./'));
      }
    })());
    return;
  }

  // Archivos propios: caché primero
  if (url.origin === self.location.origin) {
    event.respondWith(caches.match(req).then((r) => r || fetch(req)));
    return;
  }

  // Librerías de Firebase y fuentes: usar caché y refrescar en segundo plano
  if (url.hostname === 'www.gstatic.com' || url.hostname.includes('fonts.')) {
    event.respondWith((async () => {
      const c = await caches.open(RUNTIME);
      const cached = await c.match(req);
      const net = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => cached);
      return cached || net;
    })());
  }
});

/* ---------- Revisión periódica local (sin servidor) ----------
   Solo Chrome/Edge en Android con la app instalada; el navegador decide cuándo corre. */
async function revisarCumpleanosLocal() {
  const c = await caches.open(DATA);
  const res = await c.match('./__cumples.json');
  if (!res) return;
  const lista = await res.json();
  const hoy = new Date();
  const clave = `${hoy.getFullYear()}-${hoy.getMonth()}-${hoy.getDate()}`;
  const ultimo = await c.match('./__ultimo-aviso');
  if (ultimo && (await ultimo.text()) === clave) return; // ya avisamos hoy
  const cumplen = lista.filter((b) => b.month === hoy.getMonth() && b.day === hoy.getDate());
  if (!cumplen.length) return;
  const nombres = cumplen.map((b) => b.name).join(', ');
  await self.registration.showNotification('🎂 ¡Hoy hay cumpleaños en el MBA!', {
    body: `${nombres}. Toca para enviarle tu felicitación por WhatsApp.`,
    icon: 'icons/icon-192.png', badge: 'icons/badge.png', tag: 'cumple-' + clave,
    data: { url: './?felicitar=1' }
  });
  await c.put('./__ultimo-aviso', new Response(clave));
}

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'cumple-check') event.waitUntil(revisarCumpleanosLocal());
});

/* ---------- Al tocar la notificación ---------- */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destino = (event.notification.data && (event.notification.data.url || event.notification.data.FCM_MSG?.notification?.click_action)) || './?felicitar=1';
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of all) {
      if ('focus' in client) { client.postMessage({ tipo: 'abrir-felicitar' }); return client.focus(); }
    }
    return self.clients.openWindow(destino);
  })());
});
