// Service worker do sistema: só cuida das notificações do WhatsApp (não guarda páginas em cache).
// Um site não escolhe o som da notificação. Lead novo com o sistema aberto: quem toca a caixa registradora é a página, e a notificação sai sem som;
// com ele fechado, ou se a página não puder tocar, vale o som do aparelho (Dr. Cádes, 27/12/2026)
const pedirSom = (c, wa) => new Promise(ok => {
  const canal = new MessageChannel(), t = setTimeout(() => ok(false), 500);
  canal.port1.onmessage = ev => { clearTimeout(t); ok(ev.data === true); };
  c.postMessage({ tocarAviso: true, wa }, [canal.port2]);
});
async function paginaTocou(wa) {
  const lista = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  lista.sort((a, b) => (b.visibilityState === 'visible') - (a.visibilityState === 'visible'));
  for (const c of lista.slice(0, 4)) if (await pedirSom(c, wa).catch(() => false)) return true; // uma só página toca
  return false;
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { titulo: 'Nova mensagem', texto: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    // Número de mensagens não lidas em cima do ícone do sistema
    if (typeof d.naoLidas === 'number' && self.navigator.setAppBadge) await (d.naoLidas ? self.navigator.setAppBadge(d.naoLidas) : self.navigator.clearAppBadge()).catch(() => {});
    const tocou = d.som === 'caixa' && await paginaTocou(d.wa || '').catch(() => false); // só na primeira mensagem do lead
    // Uma notificação por mensagem (tag única por mensagem), como o WhatsApp
    await self.registration.showNotification(d.titulo || 'Nova mensagem no WhatsApp', {
    body: d.texto || '',
    tag: d.tag || undefined,
    renotify: true,
    icon: '/icones/icone-192.png',
    badge: '/icones/icone-192.png',
    ...(tocou ? { silent: true } : { vibrate: [200, 100, 200] }), // os dois juntos dão erro no navegador
    data: { wa: d.wa || '', grupo: d.grupo || '' }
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
