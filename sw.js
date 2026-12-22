// Service worker do sistema: só cuida das notificações do WhatsApp (não guarda páginas em cache).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { titulo: 'Nova mensagem', texto: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    // Mesmo lead: troca a notificação anterior pela nova (que já traz todas as mensagens dele).
    // Lead diferente: notificação separada.
    if (d.tag) { const velhas = await self.registration.getNotifications({ tag: d.tag }).catch(() => []); velhas.forEach(n => n.close()); }
    await self.registration.showNotification(d.titulo || 'Nova mensagem no WhatsApp', {
    body: d.texto || '',
    tag: d.tag || undefined,
    renotify: true,
    icon: '/icones/icone-192.png',
    badge: '/icones/icone-192.png',
    vibrate: [200, 100, 200],
    data: { wa: d.wa || '' }
    });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const wa = e.notification.data?.wa || '';
  e.waitUntil((async () => {
    const lista = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of lista) {
      if (new URL(c.url).origin === self.location.origin) {
        c.postMessage({ abrirWa: wa });
        return c.focus();
      }
    }
    return self.clients.openWindow('/' + (wa ? '?wa=' + encodeURIComponent(wa) : ''));
  })());
});
