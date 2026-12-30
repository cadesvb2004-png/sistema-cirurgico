// Enviar arquivo na conversa (Dr. Cádes, 30/12/2026): botão do clipe, arrastar para dentro da conversa ou colar (Ctrl+V).
// Sempre abre a janela de confirmação, com a prévia e a legenda, como no WhatsApp. O servidor manda para a Meta (subirArquivo, em api/whatsapp.js).
const ARQ_MB = 1024 * 1024, ARQ_LIMITE = 16 * ARQ_MB, ARQ_QTD = 10;
const ARQ_DIRETO = 2.8 * ARQ_MB;   // até aqui vai num pedido só (a Vercel recusa acima de 4,5 MB, já contando o base64)
const ARQ_PEDACO = 2.25 * ARQ_MB;  // múltiplo de 3: os pedaços em base64 não ficam com sobra no meio
const ARQ_MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4', m4v: 'video/mp4', '3gp': 'video/3gpp', pdf: 'application/pdf', txt: 'text/plain', doc: 'application/msword', xls: 'application/vnd.ms-excel', ppt: 'application/vnd.ms-powerpoint',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
const ARQ_CONVERTE = ['webp', 'heic', 'heif', 'bmp', 'gif', 'avif', 'tif', 'tiff', 'jfif']; // viram JPEG, se este aparelho souber abrir
const ARQ_IC = {
  clipe: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.500 11.500l-8.600 8.600a5.500 5.500 0 0 1-7.800-7.800l8.900-8.900a3.700 3.700 0 0 1 5.200 5.200l-8.900 8.900a1.800 1.800 0 0 1-2.600-2.600l8.200-8.200"/></svg>',
  doc: '<svg viewBox="0 0 24 24" width="24" height="24"><path fill="#7f66ff" d="M6 2a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6H6zm7 7V3.500L18.500 9H13z"/></svg>',
  foto: '<svg viewBox="0 0 24 24" width="24" height="24"><path fill="#007bfc" d="M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2zM8.500 13.500l2.500 3 3.500-4.500 4.500 6H5l3.500-4.500z"/></svg>',
  camera: '<svg viewBox="0 0 24 24" width="24" height="24"><path fill="#ff2e74" d="M12 9a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM9 3L7.200 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.200L15 3H9z"/></svg>'
};
document.head.appendChild(Object.assign(document.createElement('style'), { textContent: `
.mkt-wa-clipe { width:38px; height:42px; padding:0; margin:0 0 5px -6px; flex:0 0 auto; }
.arq-menu { position:fixed; z-index:100000; min-width:210px; padding:8px; background:#fff; color:#3b4a54; border-radius:14px; box-shadow:0 6px 28px rgba(11,20,26,.28); }
.arq-menu label { display:flex; align-items:center; gap:14px; min-height:44px; padding:0 12px; border-radius:9px; font:400 15px/1.2 var(--sans); letter-spacing:0; text-transform:none; cursor:pointer; }
.arq-menu label:hover, .arq-menu label:focus-within { background:#f0f2f5; }
.arq-menu input { position:absolute; opacity:0; width:1px; height:1px; }
.mkt-wa-envio .mkt-wa-caixa, .mkt-wa-envio textarea { min-width:0; }
@media (max-width:800px) { #arqOverlay .arq-prev { height:24vh; } }
.arq-solte { position:fixed; z-index:8600; pointer-events:none; display:flex; align-items:center; justify-content:center; text-align:center; padding:20px; box-sizing:border-box; background:rgba(240,242,245,.93); color:#41525d; font:500 19px/1.4 var(--sans); }
.arq-solte::before { content:''; position:absolute; inset:14px; border:2px dashed #00a884; border-radius:14px; }
.arq-prev { height:min(38vh,340px); display:flex; align-items:center; justify-content:center; background:#e9edef; border-radius:8px; overflow:hidden; color:#41525d; }
.arq-prev img, .arq-prev video, .arq-prev canvas { max-width:100%; max-height:100%; object-fit:contain; }
.arq-cartao { text-align:center; padding:16px; }
.arq-cartao i { display:inline-flex; width:66px; height:80px; margin-bottom:10px; border-radius:8px; background:#667781; color:#fff; font:700 17px/1 var(--sans); align-items:center; justify-content:center; }
.arq-nome { margin:10px 0 0; font-size:13px; line-height:1.4; overflow-wrap:anywhere; }
.arq-nome small { color:var(--text-dim); font-size:12px; }
.arq-tipo { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:12px; }
.arq-tipo label { display:flex; gap:8px; align-items:flex-start; padding:9px 10px; border:1px solid var(--border); border-radius:8px; font-size:13px; line-height:1.3; cursor:pointer; }
.arq-tipo label:has(:checked) { border-color:#00a884; background:rgba(0,168,132,.08); }
.arq-tipo input { margin:1px 0 0; accent-color:#00a884; flex:0 0 auto; }
.arq-tipo small { display:block; color:var(--text-dim); }
.arq-leg { width:100%; box-sizing:border-box; margin-top:12px; padding:10px 14px; border:1px solid var(--border); border-radius:20px; background:#fff; color:#111b21; font:400 16px/21px var(--sans); resize:none; outline:none; }
.arq-leg:focus { border-color:#00a884; }
.arq-tiras { display:flex; gap:8px; margin-top:12px; overflow-x:auto; padding:6px 6px 2px 0; }
.arq-tiras > div, .arq-tiras > label { position:relative; flex:0 0 54px; height:54px; border-radius:7px; }
.arq-tiras button { padding:0; border:0; cursor:pointer; }
.arq-tiras .arq-ver { width:54px; height:54px; border-radius:7px; background:#667781 center/cover; color:#fff; font:700 11px/1 var(--sans); }
.arq-tiras .on .arq-ver { outline:3px solid #00a884; outline-offset:-1px; }
.arq-tiras .arq-tirar { position:absolute; top:-6px; right:-6px; width:22px; height:22px; border-radius:50%; background:#111b21; color:#fff; font:400 14px/22px var(--sans); }
.arq-tiras > label { display:flex; align-items:center; justify-content:center; border:1px dashed var(--border); font-size:24px; color:var(--text-dim); cursor:pointer; box-sizing:border-box; }
` }));

let arq = null; // { wa, i, itens: [{ file, nome, mime, url, img, doc, legenda }] }
const arqTam = n => n >= ARQ_MB ? (n / ARQ_MB).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const arqExt = nome => (/\.([a-z0-9]{2,5})$/i.exec(nome || '')?.[1] || '').toLowerCase();
const arqConversa = () => { const c = mktWa.convs.find(x => x.wa === mktWa.aberta); return c && mktAtivo() && mkt.aba === 'conversas' && document.getElementById('mktWaMsgs') ? c : null; };
const arqLead = c => mkt.leads.find(x => x.id === c.leadId || mktMesmoFone(x.fone, c.wa));

// ---------- Menu do clipe ----------
function arqMenuFechar() { document.getElementById('arqMenu')?.remove(); document.removeEventListener('pointerdown', arqMenuFora, true); document.removeEventListener('keydown', arqMenuEsc, true); }
function arqMenuFora(e) { if (!e.target.closest?.('#arqMenu, #mktWaClipe')) arqMenuFechar(); }
function arqMenuEsc(e) { if (e.key === 'Escape') { e.stopPropagation(); arqMenuFechar(); } }
const arqDocs = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,image/jpeg,image/png';
function arqMenu(btn) {
  if (document.getElementById('arqMenu')) return arqMenuFechar();
  const m = document.createElement('div'), op = (ic, t, a) => `<label>${ARQ_IC[ic]}${t}<input type="file" ${a}></label>`;
  m.id = 'arqMenu'; m.className = 'arq-menu';
  m.innerHTML = op('doc', 'Documento', `accept="${arqDocs}" multiple data-doc="1"`) + op('foto', 'Fotos e vídeos', 'accept="image/*,video/mp4,video/3gpp" multiple') + (docNoCelular() ? op('camera', 'Câmera', 'accept="image/*" capture="environment"') : '');
  m.addEventListener('change', e => { const fs = [...e.target.files], doc = !!e.target.dataset.doc; arqMenuFechar(); arqAbrir(fs, doc); });
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.bottom = innerHeight - r.top + 8 + 'px';
  document.addEventListener('pointerdown', arqMenuFora, true);
  document.addEventListener('keydown', arqMenuEsc, true);
}

// ---------- Preparar cada arquivo ----------
// maxLado: a foto grande é reduzida, como o próprio WhatsApp faz
async function arqJpeg(file, maxLado) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url; await img.decode();
    const k = Math.min(1, maxLado / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement('canvas');
    cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
    const b = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.9));
    if (!b) throw new Error('imagem');
    return b;
  } finally { URL.revokeObjectURL(url); }
}
async function arqPreparar(file, doc) {
  const ext = arqExt(file.name);
  let mime = Object.values(ARQ_MIME).includes(file.type) ? file.type : ARQ_MIME[ext], nome = file.name || 'imagem', blob = file;
  if (!file.size) throw new Error(`"${nome}" está vazio ou é uma pasta`);
  if (!mime && (file.type.startsWith('image/') || ARQ_CONVERTE.includes(ext))) {
    try { blob = await arqJpeg(file, 4096); } catch (_) { throw new Error(`Não consegui abrir a imagem "${nome}". Salve como JPG ou PDF e tente de novo.`); }
    mime = 'image/jpeg'; nome = nome.replace(/\.[a-z0-9]{2,5}$/i, '') + '.jpg';
  }
  if (!mime) throw new Error(/^video\//.test(file.type) || ext === 'mov' ? `O WhatsApp só aceita vídeo em MP4. "${nome}" está em outro formato.` : ext === 'dcm' || ext === 'zip' || ext === 'rar' ? `O WhatsApp não aceita arquivo ${ext.toUpperCase()} por aqui. Envie o exame em PDF ou JPG.` : `O WhatsApp não aceita o tipo do arquivo "${nome}"`);
  if (blob.size > ARQ_LIMITE) throw new Error(`"${nome}" tem ${arqTam(blob.size)}. O máximo é 16 MB.`);
  const img = mime.startsWith('image/');
  return { file: blob, nome, mime, img, video: mime.startsWith('video/'), doc: !!doc || !(img || mime.startsWith('video/')), url: URL.createObjectURL(blob.type === mime ? blob : new Blob([blob], { type: mime })), legenda: '' };
}
async function arqAbrir(files, doc) {
  const aberta = arq && document.getElementById('arqOverlay'), c = aberta ? mktWa.convs.find(x => x.wa === arq.wa) : arqConversa();
  files = [...files];
  if (!c || !files.length) return;
  if (!mktWaJanelaAberta(c)) return toast('Passaram 24 horas da última mensagem desta pessoa. Pela regra da Meta, o arquivo só pode ir quando ela escrever de novo.', 'warning');
  const itens = [], wa = c.wa;
  for (const f of files.slice(0, ARQ_QTD)) { try { itens.push(await arqPreparar(f, doc)); } catch (e) { toast(e.message, 'danger'); } }
  if (!itens.length) return;
  if (arq?.wa === wa && document.getElementById('arqOverlay')) { arqGuardar(); arq.i = arq.itens.length; arq.itens.push(...itens); }
  else arq = { wa, i: 0, itens };
  if (files.length > ARQ_QTD || arq.itens.length > ARQ_QTD) { toast(`Vão até ${ARQ_QTD} arquivos por vez`, 'warning'); arq.itens = arq.itens.slice(0, ARQ_QTD); arq.i = Math.min(arq.i, ARQ_QTD - 1); }
  arqTela();
}

// ---------- Janela de confirmação ----------
function arqGuardar() { const t = document.getElementById('arqLegenda'), x = arq?.itens[arq.i]; if (t && x) x.legenda = t.value; }
function arqVer(i) { arqGuardar(); arq.i = i; arqTela(); }
function arqTirar(i) {
  arqGuardar(); arq.itens.splice(i, 1);
  if (!arq.itens.length) return arqFechar();
  if (arq.i > i || arq.i >= arq.itens.length) arq.i--;
  arqTela();
}
function arqFechar() { document.getElementById('arqOverlay')?.remove(); arq = null; }
const arqCartao = x => `<div class="arq-cartao"><i style="${x.mime === 'application/pdf' ? 'background:#d93025' : ''}">${escapeHtml((arqExt(x.nome) || 'arq').toUpperCase())}</i><div>Prévia não disponível</div></div>`;
function arqTela() {
  const x = arq.itens[arq.i], c = mktWa.convs.find(y => y.wa === arq.wa), l = arqLead(c), n = arq.itens.length;
  const ov = finOverlay('arqOverlay', `Enviar para ${escapeHtml(l?.nome || c.nome || c.fone || c.wa)}`, `<div data-keep-case>
    <div class="arq-prev" id="arqPrev">${x.img ? `<img src="${x.url}" alt="Prévia">` : x.video ? `<video src="${x.url}" controls playsinline></video>` : arqCartao(x)}</div>
    <div class="arq-nome"><b>${escapeHtml(x.nome)}</b><br><small>${arqTam(x.file.size)}</small></div>
    ${x.img ? `<div class="arq-tipo"><label><input type="radio" name="arqTipo" ${x.doc ? '' : 'checked'} onchange="arq.itens[arq.i].doc=false"><span>Como foto<small>Aparece na conversa</small></span></label>
      <label><input type="radio" name="arqTipo" ${x.doc ? 'checked' : ''} onchange="arq.itens[arq.i].doc=true"><span>Como documento<small>Qualidade original</small></span></label></div>` : ''}
    <textarea id="arqLegenda" class="arq-leg" data-frase data-corrige lang="pt-BR" spellcheck="true" autocapitalize="sentences" rows="1" maxlength="1024" placeholder="Adicione uma legenda" aria-label="Legenda"
      oninput="this.style.height='auto';this.style.height=Math.min(this.scrollHeight+2,110)+'px'" onkeydown="if(event.key==='Enter'&&!event.shiftKey&&!docNoCelular()){event.preventDefault();arqEnviar()}"></textarea>
    <div class="arq-tiras">${n > 1 ? arq.itens.map((y, i) => `<div class="${i === arq.i ? 'on' : ''}"><button type="button" class="arq-ver" onclick="arqVer(${i})" aria-label="Ver ${escapeHtml(y.nome)}" style="${y.img ? `background-image:url('${y.url}')` : ''}">${y.img ? '' : escapeHtml(arqExt(y.nome).toUpperCase())}</button><button type="button" class="arq-tirar" onclick="arqTirar(${i})" aria-label="Tirar ${escapeHtml(y.nome)}">×</button></div>`).join('') : ''}
      ${n < ARQ_QTD ? `<label title="Adicionar outro arquivo">+<input type="file" multiple accept="${arqDocs},image/*,video/mp4,video/3gpp" aria-label="Adicionar outro arquivo" style="position:absolute;opacity:0;width:1px;height:1px" onchange="arqAbrir(this.files,arq.itens[arq.i].doc)"></label>` : ''}</div></div>`,
    `<button id="arqEnviarBt" onclick="arqEnviar()" style="${PF_BTN_PRI}">Enviar${n > 1 ? ` ${n} arquivos` : ''}</button>`);
  ov._fechar = arqFechar;
  const t = document.getElementById('arqLegenda'); t.value = x.legenda;
  if (!docNoCelular()) t.focus();
  if (x.mime === 'application/pdf') arqPdf(x);
}
// Primeira página do PDF; se o leitor não carregar, fica o cartão com o nome
async function arqPdf(x) {
  try {
    if (!x.capa) {
      const lib = await carregarPdfJs(), pdf = await lib.getDocument({ data: new Uint8Array(await x.file.arrayBuffer()) }).promise, pg = await pdf.getPage(1), v = pg.getViewport({ scale: 1 });
      const vp = pg.getViewport({ scale: Math.min(3, 1000 / Math.max(v.width, v.height)) }), cv = document.createElement('canvas');
      cv.width = vp.width; cv.height = vp.height;
      await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      x.capa = cv;
    }
    if (arq?.itens[arq.i] === x) document.getElementById('arqPrev')?.replaceChildren(x.capa);
  } catch (e) { console.warn('prévia do PDF:', e.message); }
}

// ---------- Enviar ----------
const arqB64 = blob => new Promise((ok, erro) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1] || ''); fr.onerror = () => erro(new Error('não foi possível ler o arquivo')); fr.readAsDataURL(blob); });
async function arqSubir(blob) {
  if (blob.size <= ARQ_DIRETO) return { b64: await arqB64(blob) };
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 12).padEnd(10, '0'), partes = Math.ceil(blob.size / ARQ_PEDACO);
  for (let i = 0; i < partes; i++) {
    const body = JSON.stringify({ pedaco: { id, i, b64: await arqB64(blob.slice(i * ARQ_PEDACO, (i + 1) * ARQ_PEDACO)) } });
    for (let vez = 0; ; vez++) {
      try {
        const r = await fetch(MKT_WA_API, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-sistema-chave': mktWaChave() }, body });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro || `Erro ${r.status}`);
        break;
      } catch (e) { if (vez) throw e; }
    }
  }
  return { id, partes };
}
async function arqEnviar() {
  const b = document.getElementById('arqEnviarBt');
  if (!arq || !b || b.disabled) return;
  b.disabled = true;
  arqGuardar();
  window.Corretor?.terminar(document.getElementById('arqLegenda'));
  arqGuardar();
  const { wa, itens } = arq, c = mktWa.convs.find(x => x.wa === wa), l = arqLead(c);
  arqFechar();
  const resp = mktWaTomarResp(wa); // a resposta citada vai só no primeiro
  // Aparecem na conversa na hora, com o reloginho, e sobem por trás, um de cada vez para manter a ordem
  const ps = itens.map((x, i) => ({ id: 'tmp_' + Date.now() + '_' + i + Math.random().toString(36).slice(2, 6), wa, de: 'clinica', em: Date.now() + i, tipo: x.doc ? 'document' : x.video ? 'video' : 'image', texto: x.legenda.trim(), nomeArq: x.nome, localUrl: x.url, status: 'enviando', ...(resp && !i ? { resp } : {}) }));
  mktWa.pendentes.push(...ps);
  mktSomEnviado(); mktHaptico();
  mktWaRedesenharMsgs(true);
  let foi = 0;
  for (const [i, x] of itens.entries()) {
    const p = ps[i];
    try {
      let { file, mime, nome } = x;
      if (x.img && !x.doc && file.size > ARQ_DIRETO) { file = await arqJpeg(file, 2560); mime = 'image/jpeg'; }
      const j = await mktWaEnviar({ para: wa, arquivo: { ...(await arqSubir(file)), mime, nome, tipo: p.tipo }, texto: p.texto, leadId: l?.id, nome: c.nome, responder: p.resp?.id });
      p.realId = j.id; p.status = 'sent'; foi++;
    } catch (e) { p.status = 'erro'; p.erro = e.message; toast(`"${x.nome}" não foi enviado: ${e.message}`, 'danger'); }
    if (mktWa.aberta === wa) mktWaRedesenharMsgs(i === itens.length - 1);
  }
  if (foi && l) mktAoResponder(l, 'Respondido pelas Conversas (arquivo)');
  mktWaAtualizarConversa(wa);
}

// ---------- Arrastar para dentro da conversa e colar ----------
let arqInterno = false; // foto da própria tela sendo arrastada: não é arquivo novo
document.addEventListener('dragstart', () => { arqInterno = true; });
document.addEventListener('dragend', () => { arqInterno = false; });
const arqArrasta = e => !arqInterno && [...(e.dataTransfer?.types || [])].includes('Files') && !!arqConversa() && (!document.querySelector('.ov-janela') || !!document.getElementById('arqOverlay'));
const arqDentro = e => !!e.target.closest?.('.mkt-wa-chat, #arqOverlay');
function arqSolte(mostra) {
  let d = document.getElementById('arqSolte');
  if (!mostra) return d?.remove();
  if (d) return;
  const r = document.querySelector('.mkt-wa-chat').getBoundingClientRect(), c = arqConversa();
  d = Object.assign(document.createElement('div'), { id: 'arqSolte', className: 'arq-solte', textContent: mktWaJanelaAberta(c) ? `Solte aqui para enviar para ${arqLead(c)?.nome || c.nome || c.fone}` : 'Passaram 24 horas da última mensagem: não dá para enviar agora' });
  d.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;`;
  document.body.appendChild(d);
}
document.addEventListener('dragover', e => {
  if (!arqArrasta(e)) return;
  const dentro = arqDentro(e);
  e.preventDefault(); // também fora da conversa: senão o navegador abriria o arquivo no lugar do sistema
  e.dataTransfer.dropEffect = dentro ? 'copy' : 'none';
  arqSolte(dentro && !document.getElementById('arqOverlay'));
});
document.addEventListener('dragleave', e => { if (!e.relatedTarget) arqSolte(false); });
document.addEventListener('drop', e => {
  arqSolte(false);
  if (!arqArrasta(e)) return;
  e.preventDefault();
  if (arqDentro(e)) arqAbrir(e.dataTransfer.files);
});
document.addEventListener('paste', e => {
  const fs = [...(e.clipboardData?.files || [])];
  if (!fs.length || e.clipboardData.types.includes('text/plain') || !e.target.closest?.('#mktWaTexto, #arqOverlay') || !arqConversa()) return;
  e.preventDefault();
  arqAbrir(fs);
});
