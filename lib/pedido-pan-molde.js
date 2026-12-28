// Refaz o pedido-pan.json a partir do pedido que a tela gera. Uso, na raiz do projeto: node lib/pedido-pan-molde.js (precisa do Playwright).
// Com "tomo" no fim, refaz o pedido-tomo.json (tomografia da maxila total); com "arcadas", o pedido-tomo-arcadas.json (maxila e mandíbula total). Os dois usam a letra do pedido-pan.json.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { chromium } = require('playwright');
const RAIZ = path.join(__dirname, '..'), PT = 72 / 25.4, MARGEM = { x: 18, topo: 14, base: 18 };
const TOMO = ['tomo', 'arcadas'].includes(process.argv[2]) && process.argv[2];
const CAMPOS = { '@@NOME@@': 'nome', '2001-02-03': 'nascimento', '@@FONE@@': 'fone' };

async function letra() {
  const css = await (await fetch('https://fonts.googleapis.com/css2?family=Montserrat:wght@400', { headers: { 'User-Agent': 'Wget' } })).text();
  const ttf = Buffer.from(await (await fetch(/url\((https:[^)]+\.ttf)\)/.exec(css)[1])).arrayBuffer()), tab = {};
  for (let i = 0; i < ttf.readUInt16BE(4); i++) { const p = 12 + 16 * i; tab[ttf.toString('latin1', p, p + 4)] = ttf.readUInt32BE(p + 8); }
  const em = ttf.readUInt16BE(tab.head + 18), k = v => Math.round(v * 1000 / em), nh = ttf.readUInt16BE(tab.hhea + 34);
  let c4 = 0;
  for (let i = 0; i < ttf.readUInt16BE(tab.cmap + 2); i++) { const s = tab.cmap + ttf.readUInt32BE(tab.cmap + 8 + 8 * i); if (ttf.readUInt16BE(s) === 4) c4 = s; }
  const seg = ttf.readUInt16BE(c4 + 6) / 2;
  const glifo = c => { for (let i = 0; i < seg; i++) { const fim = ttf.readUInt16BE(c4 + 14 + 2 * i), a = c4 + 16 + 2 * seg + 2 * i, ini = ttf.readUInt16BE(a); if (c > fim) continue; if (c < ini) return 0;
    const delta = ttf.readUInt16BE(a + 2 * seg), r = a + 4 * seg, ro = ttf.readUInt16BE(r); if (!ro) return (c + delta) & 0xffff; const g = ttf.readUInt16BE(r + ro + 2 * (c - ini)); return g ? (g + delta) & 0xffff : 0; } return 0; };
  const larguras = Array.from({ length: 224 }, (_, i) => k(ttf.readUInt16BE(tab.hmtx + 4 * Math.min(glifo(i + 32), nh - 1))));
  return { larguras, ttf, fonte: { dados: zlib.deflateSync(ttf, { level: 9 }).toString('base64'), tamanho: ttf.length, caixa: [36, 38, 40, 42].map(o => k(ttf.readInt16BE(tab.head + o))), sobe: k(ttf.readInt16BE(tab.hhea + 4)), desce: k(ttf.readInt16BE(tab.hhea + 6)) } };
}

(async () => {
  const f = await letra(), nav = await chromium.launch(), tela = await nav.newPage();
  await tela.route('**/*', r => r.request().url() === 'http://molde.local/' ? r.fulfill({ contentType: 'text/html', body: fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8') }) : r.abort());
  await tela.goto('http://molde.local/', { waitUntil: 'domcontentloaded' });
  const html = await tela.evaluate(tomo => {
    // O mesmo pedido que a tela de Solicitações gera para "Tomografia da maxila total" ou "Tomografia da maxila e mandíbula total"
    const TC = 'Tomografia computadorizada de feixe cônico (TCFC)';
    const item = tomo === 'arcadas' ? { titulo: `${TC} — Maxila e mandíbula total`, detalhe: 'Região: maxila total e mandíbula total.', custo: FENELON.precos.arcadas } : { titulo: `${TC} — Maxila total`, detalhe: 'Região: maxila total (arcada superior).', custo: FENELON.precos.arcada };
    if (tomo) { const pan = gerarHtmlSolicitacaoImagem; gerarHtmlSolicitacaoImagem = (p, itens, fim, obs, dados) => pan(p, [item], fim, imgObsPadrao(true), dados); }
    return fluxoPedidoPanHtml({ nome: '@@NOME@@', nascimento: '2001-02-03', fone: '@@FONE@@' });
  }, TOMO);
  const cw = 210 - 2 * MARGEM.x, ch = 297 - MARGEM.topo - MARGEM.base, base = Math.round(cw * 96 / 25.4);
  const doc = await (await nav.newContext({ deviceScaleFactor: 2.2, viewport: { width: base, height: 1200 } })).newPage();
  await doc.setContent(html.replace(/<link[^>]+>/, '').replace('</head>', '<style>html,body{margin:0!important;padding:0!important;background:#fff}body>.doc-a4{max-width:none!important;padding:0!important;margin:0!important}</style></head>'));
  await doc.evaluate(async pesos => { for (const [p, b] of pesos) { const x = new FontFace('Montserrat', `url(data:font/ttf;base64,${b})`, { weight: p }); await x.load(); document.fonts.add(x); } }, await Promise.all(['400', '600', '700'].map(async p => {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Montserrat:wght@${p}`, { headers: { 'User-Agent': 'Wget' } })).text();
    return [p, Buffer.from(await (await fetch(/url\((https:[^)]+\.ttf)\)/.exec(css)[1])).arrayBuffer()).toString('base64')];
  })));
  let larg = base, alt = 0;
  for (let k = 1; k < 2.5; k += 0.02) { larg = Math.round(base * k); await doc.setViewportSize({ width: larg, height: 1200 }); alt = await doc.evaluate(() => Math.ceil(document.querySelector('.doc-a4').getBoundingClientRect().height)); if (alt <= ch * larg / cw) break; }
  // Troca cada dado por uma marca vazia e anota onde ele começa
  const achados = await doc.evaluate(campos => {
    const saida = {}, raiz = document.querySelector('.doc-a4'), hoje = new Date().toLocaleDateString('pt-BR');
    const anda = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT), nos = [];
    while (anda.nextNode()) nos.push(anda.currentNode);
    const marcar = (no, texto, id) => {
      const i = no.data.indexOf(texto), r = document.createRange();
      r.setStart(no, i); r.setEnd(no, i + texto.length);
      const b = r.getBoundingClientRect(), s = getComputedStyle(no.parentElement), px = parseFloat(s.fontSize), cv = document.createElement('canvas').getContext('2d');
      cv.font = `${s.fontWeight} ${px}px Montserrat`;
      const m = cv.measureText('x'), celula = no.parentElement.closest('.info-grid > div')?.getBoundingClientRect();
      const linha = b.top + (b.height - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
      saida[id] = { x: s.textAlign === 'right' ? b.right : b.left, y: linha, px, direita: s.textAlign === 'right', cor: s.color.match(/\d+/g).slice(0, 3).map(v => (v / 255).toFixed(2)).join(' '), max: id === 'nome' ? celula.right - b.left : 0 };
      const oco = document.createElement('span'); oco.style.visibility = 'hidden'; r.surroundContents(oco);
    };
    for (const no of nos) {
      const t = no.data, c = Object.entries(campos).find(([k]) => t.includes(k) || k === '2001-02-03' && t.includes('03/02/2001'));
      if (c) marcar(no, c[1] === 'nascimento' ? '03/02/2001' : c[0], c[1]);
      else if (t.trim() === hoje) marcar(no, hoje, 'data');
      else if (/^Brasília\/DF, /.test(t.trim())) marcar(no, t.trim().slice(13), 'extenso');
    }
    return saida;
  }, CAMPOS);
  const jpeg = await doc.locator('.doc-a4').screenshot({ type: 'jpeg', quality: 82 }), k = cw * PT / larg, H = 297 * PT, r2 = v => Number(v.toFixed(2));
  const px = await doc.evaluate(b => new Promise(ok => { const i = new Image(); i.onload = () => ok([i.naturalWidth, i.naturalHeight]); i.src = 'data:image/jpeg;base64,' + b; }), jpeg.toString('base64'));
  const campos = Object.fromEntries(Object.entries(achados).map(([id, a]) => [id, { x: r2(MARGEM.x * PT + a.x * k), y: r2(H - MARGEM.topo * PT - a.y * k), tam: r2(a.px * k), cor: a.cor, ...(a.direita ? { direita: true } : {}), ...(a.max ? { max: r2(a.max * k) } : {}) }]));
  if (Object.keys(campos).length !== 5) throw new Error('Faltou um dado no molde: ' + Object.keys(campos));
  fs.writeFileSync(path.join(__dirname, TOMO ? `pedido-tomo${TOMO === 'arcadas' ? '-arcadas' : ''}.json` : 'pedido-pan.json'), JSON.stringify({ campos, ...(TOMO ? {} : { larguras: f.larguras, fonte: f.fonte }), img: { x: r2(MARGEM.x * PT), y: r2(H - MARGEM.topo * PT - px[1] / 2.2 * k), w: r2(cw * PT), h: r2(px[1] / 2.2 * k), px: px[0], py: px[1], jpeg: jpeg.toString('base64') } }));
  console.log(campos, px, 'largura', larg, 'altura', alt);
  await nav.close();
})();
