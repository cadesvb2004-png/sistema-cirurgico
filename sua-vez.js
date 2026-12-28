// Aba "Sua vez" do Marketing (Dr. Cádes, 28/12/2026): só quem depende dele agora, na ordem de atender, e os lembretes gravados na conversa.
// Quem entra e por quê é decidido em fases.js (vezDe). "Feito" guarda a hora em l.vezEm: a pessoa só volta se acontecer algo novo.
const SV_DIA = 86400000;
function svLista() {
  if (!mkt.carregado) return [];
  const agora = Date.now(), cor = x => MKT_CORES.indexOf(x.ver.calor.cor);
  return mkt.leads.map(l => { const c = mktConvDe(l), v = c && Fases.vezDe(l, c, agora); return v && { l, c, v, ver: mktVer(l) }; }).filter(Boolean)
    .sort((a, b) => a.v.ordem - b.v.ordem || cor(a) - cor(b) || a.v.desde - b.v.desde);
}
const svTarefas = () => tfLista.filter(t => !t.visto && ['agendada', 'parada', 'falhou', 'lembrada'].includes(t.st)).sort((a, b) => a.em - b.em);
function svEspera(ms) {
  const min = Math.max(0, Math.round((Date.now() - ms) / 60000));
  return min < 60 ? `há ${min} min` : min < 24 * 60 ? `há ${Math.floor(min / 60)} h` : min < 48 * 60 ? 'há 1 dia' : `há ${Math.floor(min / 1440)} dias`;
}
function svGratis(c) {
  const ate = Fases.gratisAte(c);
  return ate > Date.now() ? `Grátis até ${mktWaHora(ate)}` : 'Prazo grátis acabou';
}
function svUltima(c) {
  const m = (c.msgs || []).filter(x => x.tipo !== 'reaction' && !x.apagada).pop();
  if (!m) return '';
  const t = m.texto || { image: 'Foto', audio: 'Áudio', video: 'Vídeo', document: 'Documento', sticker: 'Figurinha' }[m.midia?.tipo || m.tipo] || 'Arquivo';
  return `${m.de === 'clinica' ? 'Você: ' : ''}${t.replace(/\s+/g, ' ').slice(0, 110)}`;
}
function svLinha({ l, c, v, ver }) {
  const t = MKT_TEMP[ver.cor], num = mktNumeroWa(l.fone || c.wa);
  return `<div class="sv-item" style="--c:${t.cor}">
    <div class="sv-txt" onclick="mktIrConversa('${l.id}')">
      <div class="sv-l1"><b>${escapeHtml(fluxoNomeCurto(l.nome) || c.nome || l.fone)}</b><span class="sv-cor">${t.nome}</span><span class="sv-fase">${escapeHtml(Fases.nomeFase(ver.fase))}</span></div>
      <div class="sv-mot">${escapeHtml(v.motivo)} · ${svEspera(v.desde)}</div>
      <div class="sv-ult">${escapeHtml(svUltima(c))}</div>
      <div class="sv-gr${Fases.gratisAte(c) > Date.now() ? '' : ' fim'}">${svGratis(c)}</div>
    </div>
    <div class="sv-bts">
      <button onclick="mktIrConversa('${l.id}')" style="${PF_BTN_PRI}">Abrir</button>
      ${num ? `<a href="tel:+${num}" style="${PF_BTN_SEC}">Ligar</a>` : ''}
      <button onclick="svFeito('${l.id}',this)" style="${PF_BTN_SEC}" title="Sai da lista e só volta se acontecer algo novo">Feito</button>
    </div>
  </div>`;
}
function svTarefaLinha(t) {
  const l = mkt.leads.find(x => mktMesmoFone(x.fone, t.wa)), c = mktWa.convs.find(x => x.wa === t.wa);
  const oque = t.st === 'agendada' ? t.tipo === 'mensagem' ? 'Mensagem agendada' : 'Lembrete' : t.st === 'lembrada' ? 'Lembrete' : 'Mensagem não enviada' + (t.porque ? ': ' + t.porque : '');
  return `<div class="sv-item" style="--c:var(--champagne)"><div class="sv-txt" data-wa="${escapeHtml(t.wa)}" onclick="svAbrir(this.dataset.wa)">
      <div class="sv-l1"><b>${escapeHtml(fluxoNomeCurto(l?.nome) || c?.nome || c?.fone || t.nome || '')}</b><span class="sv-fase">${tfQuando(t.em)}</span></div>
      <div class="sv-mot">${escapeHtml(oque)}</div><div class="sv-ult">${escapeHtml(t.texto || '')}</div></div>
    <div class="sv-bts"><button data-wa="${escapeHtml(t.wa)}" onclick="svAbrir(this.dataset.wa)" style="${PF_BTN_SEC}">Abrir</button></div></div>`;
}
function svHtml() {
  if (!mktWaChave() || !mktWa.status?.ok) return mktHtmlWaConfig();
  const lista = svLista(), tar = svTarefas(), fim = new Date(); fim.setHours(23, 59, 59, 999);
  const hoje = tar.filter(t => t.em <= fim.getTime()), depois = tar.filter(t => t.em > fim.getTime());
  const quentes = lista.filter(x => x.ver.calor.cor === 'quente').length;
  return `<div class="sv">
    ${hoje.length ? `<div class="sv-tit">Lembretes de hoje (${hoje.length})</div>${hoje.map(svTarefaLinha).join('')}` : ''}
    <div class="sv-tit">Esperando você (${lista.length})${quentes ? `<span>${quentes} quente${quentes === 1 ? '' : 's'}</span>` : ''}</div>
    ${lista.map(svLinha).join('') || '<div class="mkt-vazio">Ninguém esperando você agora.</div>'}
    ${depois.length ? `<details class="sv-dep"${mkt._svDep ? ' open' : ''} ontoggle="mkt._svDep=this.open"><summary class="sv-tit">Próximos lembretes (${depois.length})</summary>${depois.map(svTarefaLinha).join('')}</details>` : ''}
  </div>`;
}
function svAbrir(wa) {
  mkt.aba = 'conversas'; mktWa.aberta = null;
  mktRender();
  if (mktWa.convs.some(c => c.wa === wa)) mktWaAbrir(wa);
}
// O sistema também grava neste lead (mensagens que chegam): parte sempre do que está no banco
async function svFeito(id, b) {
  if (b.disabled) return;
  b.disabled = true;
  try {
    const d = (await supaFetch(`/images?select=data&key=eq.${encodeURIComponent('lead:' + id)}&limit=1`))?.[0]?.data, l = typeof d === 'string' ? JSON.parse(d) : d;
    if (!l) throw new Error('lead não encontrado');
    l.vezEm = Date.now();
    await MktDB.salvar(l);
    toast('Feito. Só volta se acontecer algo novo');
  } catch (e) { b.disabled = false; toast('Não salvou: ' + e.message, 'danger'); return; }
  if (mktAtivo() && mkt.aba === 'vez') mktRender();
}
(() => {
  const e = document.createElement('style');
  e.textContent = `.sv{max-width:860px;font-family:var(--sans)} .sv-tit{font-size:15px;font-weight:700;color:var(--text);margin:18px 0 8px;display:flex;gap:10px;align-items:center} .sv>.sv-tit:first-child{margin-top:0} .sv-tit span{font-size:12px;font-weight:700;color:#d93025}
  .sv-item{display:flex;gap:14px;align-items:center;background:var(--bg-card);border:1px solid var(--border);border-left:5px solid var(--c);border-radius:10px;padding:12px 14px;margin-bottom:8px} .sv-txt{flex:1;min-width:0;cursor:pointer}
  .sv-l1{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;font-size:15px;color:var(--text)} .sv-cor{background:var(--c);color:#fff;font-size:11px;font-weight:700;border-radius:10px;padding:1px 8px} .sv-fase{font-size:12px;color:var(--text-dim)}
  .sv-mot{font-size:14px;font-weight:600;color:var(--text);margin-top:4px} .sv-ult{font-size:13px;color:var(--text-dim);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap} .sv-gr{font-size:12px;color:var(--success);margin-top:3px} .sv-gr.fim{color:var(--text-dim)}
  .sv-bts{display:flex;gap:6px;flex:none} .sv-bts>*{min-height:40px;padding:8px 14px!important;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;text-decoration:none} .sv-dep summary{cursor:pointer;display:list-item}
  @media(max-width:700px){.sv-item{flex-direction:column;align-items:stretch;gap:10px} .sv-bts>*{flex:1;min-height:44px}}`;
  document.head.appendChild(e);
})();
