// Orçamento ditado: o doutor fala os procedimentos, a IA organiza (api/orcamento.js), o sistema faz a conta (orcamento-conta.js),
// ele confere e corrige e, só depois do "Está certo", sai o PDF com Pix, cartão e boleto, que pode ir direto para a conversa.
// Cada orçamento fica em orcditado:<id> (tabela images), ligado ao lead (leadId) ou ao paciente (pid). Preços guardados: config:orcamento.
const OD_API = '/api/orcamento', OD_PRECOS_KEY = 'config:orcamento', OD_PRE = 'orcditado:';
let od = null; // orçamento aberto: { id, leadId, pid, fone, nome, texto, opcoes, duvida, usd, ... }
let odPrecos = {}, odVoz = null, odConversa = ''; // odConversa: aberto pelo botão da conversa, que também dita mensagem (recado-ditado.js)

const odB = (txt, fn, pri, extra = '', id = '') => `<button ${id ? `id="${id}"` : ''} onclick="${fn}" style="${pri ? PF_BTN_PRI : PF_BTN_SEC}${extra}">${txt}</button>`;
const odMic = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const odLinha = x => { try { return typeof x === 'string' ? JSON.parse(x) : x; } catch (_) { return null; } };

/* ---------- Abrir ---------- */
async function odAbrir(quem = {}) {
  for (const id of ['mktLead', 'tfOverlay', 'rcOverlay']) document.getElementById(id)?.remove(); // tarefa e mensagem ditadas usam os mesmos ids do microfone
  od = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), leadId: quem.leadId || '', pid: quem.pid || '', fone: quem.fone || '', nome: quem.nome || '', texto: quem.texto || '', opcoes: [], duvida: '', usd: 0 };
  odTela('<div class="loading">Abrindo...</div>');
  odConversa = quem.conversa || '';
  if (await odPreparar()) odPintar();
}
function odAbrirLead(id) { const l = mkt.leads.find(x => x.id === id); if (l) odAbrir({ leadId: l.id, pid: l.pid, fone: l.fone, nome: toUpperNoAccent(document.getElementById('mktLdNome')?.value || l.nome || '').trim() }); }
function odAbrirPaciente() { const p = state.currentPatient; if (p?.id) odAbrir({ pid: p.id, nome: p.name, fone: p.particular?.whatsapp || p.conditions?.whatsapp || '' }); }
function odAbrirConversa(wa, texto = '') {
  const c = mktWa.convs.find(x => x.wa === wa), l = c && mkt.leads.find(x => x.id === c.leadId || mktMesmoFone(x.fone, c.wa));
  if (c) return odAbrir({ leadId: l?.id, pid: l?.pid, fone: c.wa, nome: toUpperNoAccent(l?.nome || c.nome || ''), conversa: wa, texto });
}
async function odReabrir(id) {
  document.getElementById('mktLead')?.remove();
  odTela('<div class="loading">Abrindo...</div>');
  if (!await odPreparar()) return;
  const x = odLinha(await DB.getXray(OD_PRE + id));
  if (!x) { odFechar(true); return toast('Não encontrei este orçamento', 'danger'); }
  od = x; odConversa = '';
  odPintar();
}
// Quadro de valores, taxas, chave do sistema e preços guardados
async function odPreparar() {
  try {
    if (!window.OrcConta) await carregarScript('/orcamento-conta.js');
    await mktGarantirCarregado();
    if (!mktWaChave()) await mktWaChaveDoBanco();
    if (!mktInfo()) throw new Error('não consegui ler o quadro de valores');
    odPrecos = odLinha(await DB.getXray(OD_PRECOS_KEY)) || {};
    return true;
  } catch (e) { console.error('orçamento ditado:', e); odFechar(true); toast('Não consegui abrir: ' + e.message, 'danger'); return false; }
}
function odTela(corpo) {
  let ov = document.getElementById('odOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'odOverlay';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:9000;display:flex;align-items:flex-start;justify-content:center;padding:16px 10px;overflow-y:auto;';
    document.body.appendChild(ov);
  }
  const y = ov.scrollTop, yCx = ov.firstElementChild?.scrollTop || 0; // depois de movida, quem rola é a caixa
  ov.innerHTML = `<div class="od-cx"><div class="od-topo"><b>Ditar orçamento</b><button onclick="odFechar()" aria-label="Fechar">×</button></div>${corpo}</div>`;
  ov.scrollTop = y; ov.firstElementChild.scrollTop = yCx;
}
function odFechar() { if (_odEspera && od?.opcoes.length && document.getElementById('odPag_0')) odGuardar(); odVozParar(); document.getElementById('odOverlay')?.remove(); }

/* ---------- Tela ---------- */
// Quem já ouviu o preço de antes no cartão continua com ele (OrcConta.taxasDoLead)
function odAntigas(quem) {
  if (!quem?.leadId && !quem?.fone) return null;
  const c = mktConvDe({ id: quem.leadId || '-', fone: quem.fone || '' }), v = mktInfo().valores, t = window._taxas || FIN_TAXAS_PADRAO;
  return c?.msgs ? OrcConta.taxasDoLead(c.msgs, v, t.creditoOutras, c.msgs.some(m => (mkt.infoPadrao.anunciosParcela || []).includes(String(m.anuncio?.id || ''))) ? v.parcelaAnuncio : 0) : null;
}
const odCtx = quem => { const t = window._taxas || FIN_TAXAS_PADRAO; return { valores: mktInfo().valores, taxas: t.creditoOutras, antigas: odAntigas(quem), tarifa: t.boleto || 0, precos: odPrecos }; };
const odCalcular = () => OrcConta.calcular(od.opcoes, odCtx(od));
function odPintar() {
  odVozParar();
  const tem = od.opcoes.length > 0;
  odTela(`${!tem && odConversa ? rcAbas(odConversa, 'orc') : ''}${odHtmlQuem()}
    ${tem ? odHtmlConferir() : ''}
    ${tem ? `<div style="${ORC_SEC}">Corrigir</div>` : ''}
    ${odHtmlDitado(tem)}
    ${tem ? odHtmlFim() : '<div id="odRecentes"></div>'}`);
  if (!tem) odPintarLista(document.getElementById('odRecentes'), { titulo: 'Orçamentos ditados', leadId: od.leadId, pid: od.pid, todos: !od.leadId && !od.pid && !od.fone });
}
function odHtmlQuem() {
  return `<div class="od-quem"><div style="position:relative;">${orcCampo('Nome no orçamento', 'odNome', od.nome, { attrs: 'autocomplete="off" oninput="odQuemMudou();odSugerir()"' })}<div id="odSug" class="od-sug" hidden></div></div>
    ${orcCampo('WhatsApp', 'odFone', od.fone ? mktDig(od.fone) : '', { attrs: 'inputmode="tel" placeholder="Com DDD" oninput="odQuemMudou(true)"' })}</div>`;
}
function odHtmlDitado(correcao) {
  return `<div class="od-ditado" data-keep-case>
      <textarea class="form-input" id="odTexto" rows="${correcao ? 2 : 5}" autocapitalize="sentences" placeholder="${correcao ? 'Ex.: na verdade são 4 implantes, e coloca entrada de 3 mil' : 'Ex.: 5 implantes na arcada superior com levantamento de seio do lado esquerdo, e um protocolo inferior. Me passa só a superior, só a inferior e os dois juntos.'}">${correcao ? '' : escapeHtml(od.texto)}</textarea>
      <button id="odMicBt" class="od-mic" onclick="odVozTrocar()" title="Ditar" aria-label="Ditar">${odMic}</button>
    </div>
    <div class="od-acoes"><span class="form-hint" id="odVozTxt">Toque no microfone e fale, ou escreva.</span>${odB(correcao ? 'Corrigir' : 'Montar orçamento', 'odMontar()', !correcao, '', 'odMontarBt')}</div>`;
}
function odHtmlConferir() {
  return `${od.duvida ? `<div class="fx-aviso" style="margin-top:14px;">${escapeHtml(od.duvida)}</div>` : ''}${odCalcular().map(odHtmlOpcao).join('')}`;
}
const OD_FONTE = { ditado: 'preço ditado', quadro: 'quadro de valores', guardado: 'preço guardado' };
function odHtmlOpcao(r, n) {
  const op = od.opcoes[n];
  const forma = (f, t) => `<label><input type="checkbox" ${op.formas.includes(f) ? 'checked' : ''} onchange="odForma(${n},'${f}',this)"> ${t}</label>`;
  const campo = (rotulo, k, x) => `<label>${rotulo} <input class="form-input ${x ? 'campo-reais' : ''}" data-od="${k}" ${x ? 'style="width:104px;"' : ''} value="${x ? orcValorInput(op[k]) : op[k].join(', ')}" inputmode="${x ? 'decimal' : 'text'}" oninput="odCampo(${n},'${k}',this.value)"></label>`;
  return `<div class="od-op"><div class="od-tit"><span>${od.opcoes.length > 1 ? n + 1 + '. ' : ''}${escapeHtml(r.titulo)}</span>${od.opcoes.length > 1 ? `<button class="od-x" onclick="odTirarOpcao(${n})" title="Tirar este orçamento" aria-label="Tirar este orçamento">×</button>` : ''}</div>
    ${op.junta.length ? `<div class="form-hint" style="margin-bottom:6px;">Soma ${op.junta.map(x => 'do ' + x).join(' e ')}. Para mudar um procedimento, mude no orçamento dele.</div>` : ''}
    <div id="odSoma_${n}">${odHtmlSoma(r, n)}</div>${r.itens.map((i, x) => i.de === n ? odHtmlItem(r, n, i, x) : '').join('')}
    ${r.observacao ? `<div class="form-hint" style="margin-top:6px;">Observação: ${escapeHtml(r.observacao)}</div>` : ''}
    <div id="odPag_${n}">${odHtmlPag(r)}</div>
    <div class="od-aj">${forma('pix', 'Pix')}${forma('cartao', 'Cartão')}${forma('boleto', 'Boleto')}${campo('Vezes no cartão', 'cartao')}${campo('Boletos', 'boletos')}${campo('Entrada', 'entrada', true)}${campo('Fechar no Pix por', 'total_pix', true)}
      <label><input type="checkbox" ${op.programado ? 'checked' : ''} onchange="odProgramado(${n},this.checked)"> Tratamento programado</label>${op.programado ? `${campo('Começa com', 'minimo', true)}` : ''}</div>
    <div id="odAv_${n}">${odHtmlAvisos(r)}</div></div>`;
}
// Procedimentos que vêm dos orçamentos somados: só leitura
const odHtmlSoma = (r, n) => r.itens.map((i, x) => i.de === n ? '' : `<div class="od-item"><span>${x + 1}.</span><div><div class="od-txt">${escapeHtml(i.texto)}</div></div><div class="od-valor"><b>${i.pix > 0 ? orcFmtBRL(i.pix) : 'sem preço'}</b></div><span></span></div>`).join('');
function odHtmlFonte(r, n, i) {
  const falta = i.fonte === 'falta';
  return `${falta ? (r.faltas.length ? '<b style="color:var(--danger);">Falta o preço</b>' : 'dentro do valor fechado') : OD_FONTE[i.fonte]}${i.fonte === 'ditado' && !OrcConta.TIPOS[i.item.tipo].modo && !OrcConta.TIPOS[i.item.tipo].arcada && !OrcConta.TIPOS[i.item.tipo].parte ? ` · <a href="#" onclick="odGuardarPreco(${n},${i.k});return false;">guardar para os próximos</a>` : ''}`;
}
function odHtmlItem(r, n, i, x) {
  return `<div class="od-item"><span>${x + 1}.</span>
      <div data-keep-case><textarea class="od-txt" rows="1" aria-label="Texto do procedimento" onfocus="odAltura(this)" oninput="odAltura(this);odItem(${n},${i.k},'texto',this.value)">${escapeHtml(i.texto)}</textarea>
        <small id="odFt_${n}_${i.k}">${odHtmlFonte(r, n, i)}</small></div>
      <div class="od-valor"><input class="form-input campo-reais" value="${orcValorInput(i.pix)}" inputmode="decimal" placeholder="Preço no Pix" aria-label="Preço no Pix" oninput="odItem(${n},${i.k},'valor',this.value)"></div>
      <button class="od-x" onclick="odTirar(${n},${i.k})" title="Tirar" aria-label="Tirar">×</button></div>`;
}
function odHtmlPag(r) {
  if (r.faltas.length || !(r.pix > 0)) return `<div class="fx-aviso" style="margin-top:10px;">Preencha ${r.faltas.length > 1 ? 'os preços que faltam' : 'o preço que falta'} para ver as formas de pagamento.</div>`;
  return `<div class="od-pag">
      ${r.formas.includes('pix') ? `<div><span>À vista no Pix</span><b>${orcFmtBRL(r.pix)}</b></div>` : ''}
      ${r.cartao.map(c => `<div><span>Cartão de crédito</span><b>${c.n}x de ${orcFmtBRL(c.parcela)}</b></div>`).join('')}
      ${r.boletos.map(b => `<div><span>Boleto</span><b>entrada de ${orcFmtBRL(r.entrada)} + ${b.k}x de ${orcFmtBRL(b.parcela)}</b></div>`).join('')}
      ${r.programado && r.boletos.length ? `<div class="od-sem"><span>Tratamento programado</span><em>${escapeHtml(OrcConta.textoProgramado(r))}</em></div>` : ''}
      ${r.semBoleto ? `<div class="od-sem"><span>Boleto</span><em>${escapeHtml(r.semBoleto)}</em></div>` : ''}</div>
      ${r.cartao.length + r.boletos.length ? `<details class="od-tot"><summary>Se o paciente perguntar o total</summary>${[...r.cartao.map(c => `Cartão em ${c.n}x: ${orcFmtBRL(c.total)}`), ...r.boletos.map(b => `Boleto em ${b.k}x: ${orcFmtBRL(b.total)}`)].join('<br>')}</details>` : ''}`;
}
const odHtmlAvisos = r => r.avisos.length ? `<div class="fx-aviso" style="margin-top:10px;">Só para você: ${escapeHtml(r.avisos.join(' '))}</div>` : '';
const odFalta = l => l.some(r => r.faltas.length || !(r.pix > 0));
// Regra do doutor (24/12/2026): o total do cartão e do boleto não vai no texto nem no PDF. Só o Pix mostra o valor total.
// Refaz só as contas, sem trocar os campos: quem está digitando não perde o lugar nem o toque no botão
let _odEspera = null;
function odRecalcular() {
  const l = odCalcular();
  l.forEach((r, n) => {
    const por = (id, h) => { const e = document.getElementById(id); if (e && e.innerHTML !== h) e.innerHTML = h; };
    por(`odSoma_${n}`, odHtmlSoma(r, n)); por(`odPag_${n}`, odHtmlPag(r)); por(`odAv_${n}`, odHtmlAvisos(r));
    r.itens.filter(i => i.de === n).forEach(i => por(`odFt_${n}_${i.k}`, odHtmlFonte(r, n, i)));
  });
  const b = document.getElementById('odPdfBt');
  if (b) b.disabled = odFalta(l);
  const m = document.getElementById('odMsgBt');
  if (m) m.disabled = !l.every(OrcConta.ehProgramado);
  clearTimeout(_odEspera);
  _odEspera = setTimeout(odGuardar, 800);
}
function odHtmlFim() {
  // Tratamento programado: o que vai para o paciente é a mensagem que o doutor aprovou; o PDF fica como segunda opção
  const l = odCalcular(), prog = od.opcoes.every(o => o.programado) || l.every(OrcConta.ehProgramado);
  return `<div class="od-fim">${odB('Começar de novo', 'odDeNovo()', false, 'border-color:var(--border);color:var(--text-dim);')}${odB('Copiar texto', 'odCopiar()', false)}
      <button id="odPdfBt" ${odFalta(l) ? 'disabled' : ''} onclick="odPdf()" style="${prog ? PF_BTN_SEC : PF_BTN_PRI}">${prog ? 'Gerar PDF' : 'Está certo, gerar PDF'}</button>
      ${prog ? `<button id="odMsgBt" ${l.every(OrcConta.ehProgramado) ? '' : 'disabled'} onclick="odMsg()" style="${PF_BTN_PRI}">Está certo, ver mensagem</button>` : ''}</div>
    ${od.usd ? `<div class="form-hint" style="text-align:right;margin-top:8px;">IA usada neste orçamento: US$ ${od.usd.toFixed(4).replace('.', ',')}</div>` : ''}`;
}
const odAltura = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
function odRefazer() {
  odLerQuem();
  const t = document.getElementById('odTexto')?.value || '';
  odPintar();
  const n = document.getElementById('odTexto'); if (n) n.value = t;
  document.querySelectorAll('textarea.od-txt').forEach(odAltura);
  odGuardar();
}

/* ---------- Mudanças na tela ---------- */
function odItem(n, k, campo, v) {
  const i = od.opcoes[n].itens[k];
  if (campo === 'texto') { const t = v.replace(/\s+/g, ' ').trim(); i.texto = t === OrcConta.textoItem({ ...i, texto: '' }) ? '' : t; }
  else { i.valor = orcParseValor(v); i.valor_por = i.valor ? 'total' : 'nao_disse'; }
  odRecalcular();
}
function odTirar(n, k) { od.opcoes[n].itens.splice(k, 1); if (!od.opcoes[n].itens.length && !od.opcoes[n].junta.length) return odTirarOpcao(n); odRefazer(); }
function odTirarOpcao(n) {
  od.opcoes.splice(n, 1);
  od.opcoes.forEach(o => { o.junta = o.junta.filter(x => x !== n + 1).map(x => x > n + 1 ? x - 1 : x); });
  od.opcoes = od.opcoes.filter(o => o.itens.length || o.junta.length);
  odRefazer();
}
function odForma(n, f, el) {
  const o = od.opcoes[n], l = ['pix', 'cartao', 'boleto'].filter(x => x === f ? el.checked : o.formas.includes(x));
  if (!l.length) { el.checked = true; return toast('Deixe pelo menos uma forma de pagamento', 'warning'); }
  o.formas = l;
  odRecalcular();
}
// Entrada menor, e o tratamento só começa quando os pagamentos completam o mínimo (a conta fica em orcamento-conta.js)
function odProgramado(n, sim) {
  const o = od.opcoes[n];
  o.programado = sim;
  if (sim && !o.formas.includes('boleto')) o.formas = [...o.formas, 'boleto'];
  if (!sim) o.minimo = 0;
  odRefazer();
}
function odCampo(n, campo, v) {
  const max = campo === 'cartao' ? 18 : 36;
  od.opcoes[n][campo] = ['entrada', 'total_pix', 'minimo'].includes(campo) ? orcParseValor(v)
    : [...new Set((v.match(/\d+/g) || []).map(Number).filter(x => x >= 1 && x <= max))].sort((a, b) => a - b).slice(0, 6);
  odRecalcular();
}
async function odGravarPreco(chave, preco, antes) {
  try {
    const p = odLinha(await DB.getXray(OD_PRECOS_KEY)) || {};
    p[chave] = { ...(p[chave]?.entrada ? { entrada: p[chave].entrada } : {}), ...preco, em: Date.now() };
    await DB.saveXray(OD_PRECOS_KEY, JSON.stringify(p));
    odPrecos = p;
    antes?.();
    odRefazer();
    toast(`Guardado: ${preco.nome}, ${orcFmtBRL(preco.pix)}${p[chave].entrada ? `, entrada de ${orcFmtBRL(p[chave].entrada)}` : ''}`);
  } catch (e) { toast('Não consegui guardar o preço: ' + e.message, 'danger'); }
}
// Preço que vale para os próximos orçamentos, por unidade
function odGuardarPreco(n, k) {
  const i = od.opcoes[n].itens[k], um = i.valor_por === 'cada' ? i.valor : orcR2(i.valor / i.qtd), nome = i.tipo === 'outro' ? i.nome : OrcConta.TIPOS[i.tipo].nome;
  // Entrada desse procedimento no boleto: só dá para saber quando ele está sozinho no orçamento
  const entrada = od.opcoes[n].entrada && od.opcoes[n].itens.length === 1 && !od.opcoes[n].junta.length ? orcR2(od.opcoes[n].entrada / i.qtd) : 0;
  return odGravarPreco(OrcConta.chaveDe(i), { nome, pix: um, ...(entrada ? { entrada } : {}) }, () => { i.valor = 0; i.valor_por = 'nao_disse'; if (entrada) od.opcoes[n].entrada = 0; });
}
function odDeNovo() { od.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); od.opcoes = []; od.duvida = ''; od.trato = ''; od.usd = 0; delete od.enviadoEm; delete od.pdfEm; odLerQuem(); odPintar(); }

/* ---------- Para quem é ---------- */
function odLerQuem() {
  const n = document.getElementById('odNome'), f = document.getElementById('odFone');
  if (n) od.nome = n.value.trim();
  if (f && f.value.trim() !== mktDig(od.fone)) od.fone = f.value.trim();
}
// Trocou o número: deixa de ser o lead ou o paciente que estava ligado
function odQuemMudou(fone) {
  if (fone && (od.leadId || od.pid) && !mktMesmoFone(document.getElementById('odFone').value, od.fone)) { od.leadId = ''; od.pid = ''; }
  odLerQuem();
}
async function odSugerir() {
  const box = document.getElementById('odSug'), q = solNorm(document.getElementById('odNome').value.trim());
  if (od.leadId || od.pid || q.length < 2) { box.hidden = true; return; }
  const pacs = await pacCarregarLista();
  if (solNorm(document.getElementById('odNome')?.value.trim() || '') !== q) return;
  const l = [...mkt.leads.filter(x => x.nome && solNorm(x.nome).includes(q)).map(x => ({ t: 'lead', id: x.id, nome: x.nome, sub: x.fone || 'lead' })), ...pacs.filter(p => p.chave.includes(q)).map(p => ({ t: 'pac', id: p.id, nome: p.nome, sub: 'paciente ' + p.prontuario }))].slice(0, 8);
  box.innerHTML = l.map(x => `<div data-t="${x.t}" data-id="${escapeHtml(String(x.id))}" onmousedown="event.preventDefault()" onclick="odEscolher(this.dataset.t,this.dataset.id)"><b>${escapeHtml(x.nome)}</b><small>${escapeHtml(x.sub)}</small></div>`).join('');
  box.hidden = !l.length;
}
async function odEscolher(t, id) {
  if (t === 'lead') { const l = mkt.leads.find(x => x.id === id); Object.assign(od, { leadId: l.id, pid: l.pid || '', nome: toUpperNoAccent(l.nome), fone: l.fone || '' }); }
  else {
    let p = null;
    try { p = (await supaFetch(`/patients?select=id,name,particular,conditions&id=eq.${encodeURIComponent(id)}&limit=1`))?.[0]; } catch (e) { return toast('Erro ao ler o paciente: ' + e.message, 'danger'); }
    if (!p) return;
    Object.assign(od, { leadId: '', pid: p.id, nome: p.name, fone: p.particular?.whatsapp || p.conditions?.whatsapp || '' });
  }
  document.getElementById('odNome').value = od.nome;
  document.getElementById('odFone').value = mktDig(od.fone);
  document.getElementById('odSug').hidden = true;
}

/* ---------- Voz ---------- */
// Reconhecimento de voz do próprio navegador: não gasta crédito da IA. Sem ele, vale o microfone do teclado do celular
function odVozTrocar() { odVoz ? odVozParar() : odVozLigar(); }
function odVozMsg(t, erro) { const e = document.getElementById('odVozTxt'); if (e) { e.textContent = t; e.style.color = erro ? 'var(--danger)' : ''; } }
function odVozLigar() {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition, t = document.getElementById('odTexto');
  if (!R) { t.focus(); return odVozMsg('Este navegador não ouve por aqui. Use o microfone do teclado do celular.', true); }
  const v = odVoz = { base: t.value.trim(), ligado: true }, android = /android/i.test(navigator.userAgent);
  const comecar = () => {
    const r = v.r = new R();
    r.lang = 'pt-BR'; r.interimResults = true; r.continuous = !android; // no Android o modo contínuo repete as frases
    r.onresult = e => {
      if (odVoz !== v) return;
      v.dito = [...e.results].map(x => x[0].transcript.trim()).filter(Boolean).join(' ');
      const el = document.getElementById('odTexto');
      if (!el) return odVozParar(); // a janela foi fechada
      el.value = [v.base, v.dito].filter(Boolean).join(' ');
      el.scrollTop = el.scrollHeight;
    };
    r.onerror = e => {
      if (odVoz !== v || ['no-speech', 'aborted'].includes(e.error)) return;
      odVozParar();
      odVozMsg(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'O microfone está bloqueado para este site. Libere nas permissões ou use o microfone do teclado.' : 'Não consegui ouvir agora. Tente de novo ou use o microfone do teclado.', true);
    };
    // O navegador para sozinho no silêncio: continua até ele tocar de novo
    r.onend = () => { if (odVoz !== v) return; const el = document.getElementById('odTexto'); if (!el) return odVozParar(); v.base = el.value.trim(); v.dito = ''; try { comecar(); } catch (_) { odVozParar(); } };
    r.start();
  };
  try { comecar(); } catch (_) { odVoz = null; return odVozMsg('Não consegui ligar o microfone. Use o microfone do teclado.', true); }
  document.getElementById('odMicBt')?.classList.add('ouvindo');
  odVozMsg('Ouvindo. Toque no microfone quando terminar.');
}
function odVozParar() {
  const v = odVoz; odVoz = null;
  if (!v) return;
  try { v.r.stop(); } catch (_) {}
  document.getElementById('odMicBt')?.classList.remove('ouvindo');
  odVozMsg('Confira o texto e toque no botão ao lado.');
}

/* ---------- IA ---------- */
async function odMontar() {
  odVozParar();
  odLerQuem();
  const b = document.getElementById('odMontarBt'), texto = document.getElementById('odTexto').value.trim(), correcao = od.opcoes.length > 0;
  if (!texto) return toast(correcao ? 'Dite ou escreva o que mudar' : 'Dite ou escreva os procedimentos', 'warning');
  if (b.disabled) return;
  b.disabled = true;
  const este = od;
  try {
    const guardados = Object.values(odPrecos).filter(p => p.nome).map(p => p.nome);
    const j = await SaveOverlay.durante(correcao ? 'Corrigindo o orçamento...' : 'Montando o orçamento...', async () => {
      const r = await fetch(OD_API, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-sistema-chave': mktWaChave() }, body: JSON.stringify({ texto, guardados, ...(correcao ? { atual: { opcoes: od.opcoes } } : {}) }) });
      const x = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(x.erro || `Erro ${r.status}`);
      return x;
    });
    if (od !== este) return;
    od.usd = (od.usd || 0) + (j.usd || 0);
    od.texto = correcao ? `${od.texto}\n${texto}` : texto;
    od.duvida = j.orcamento.duvida;
    od.trato = j.orcamento.trato || (correcao ? od.trato : '') || '';
    if (j.orcamento.opcoes.length) od.opcoes = j.orcamento.opcoes;
    else { toast(od.duvida || 'Não entendi os procedimentos. Tente ditar de outro jeito.', 'warning'); return; }
    odPintar();
    document.querySelectorAll('textarea.od-txt').forEach(odAltura);
    document.getElementById('odOverlay').scrollTop = 0;
    odGuardar();
  } catch (e) { console.error('orçamento ditado:', e); toast(e.message, 'danger'); }
  finally { b.disabled = false; }
}

/* ---------- Guardar e listar ---------- */
let _odFila = Promise.resolve();
// Direto no banco, sem a tela de "Salvando..." do DB.saveXray, que cobriria os campos enquanto ele digita
function odGuardar() {
  clearTimeout(_odEspera);
  if (!od.opcoes.length) return _odFila;
  const { id } = od, x = JSON.stringify({ ...od, pix: odCalcular().map(r => r.pix), em: Date.now() });
  return _odFila = _odFila.then(() => supaFetch('/images', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: JSON.stringify({ key: OD_PRE + id, data: x, created_at: Date.now() }) })).then(() => true).catch(() => { toast('Não consegui guardar o orçamento. Confira a internet.', 'warning'); return false; });
}
async function odPintarLista(el, { titulo, leadId, pid, todos }) {
  if (!el || (!leadId && !pid && !todos)) return;
  let l = [];
  try { l = ((await supaFetch(`/images?select=data&key=like.${encodeURIComponent(OD_PRE)}%25&order=created_at.desc&limit=300`)) || []).map(r => odLinha(r.data)).filter(Boolean); } catch (_) { return; }
  const meus = l.filter(x => todos || (leadId && x.leadId === leadId) || (pid && x.pid === pid)).sort((a, b) => b.em - a.em).slice(0, todos ? 10 : 20);
  if (!meus.length || !el.isConnected) return;
  el.innerHTML = `<div style="${ORC_SEC}">${titulo}</div>` + meus.map(x => `<div class="od-rec"><div><b>${escapeHtml(todos ? x.nome || 'Sem nome' : x.opcoes.map(o => o.titulo).join(' · '))}</b>
      <small>${(x.pix || []).filter(v => v > 0).map(orcFmtBRL).join(' · ')}${x.pix?.some(v => v > 0) ? ' no Pix · ' : ''}${x.enviadoEm ? 'enviado em ' + mktWaHora(x.enviadoEm) : x.pdfEm ? 'PDF gerado, não enviado por aqui' : 'ainda sem PDF'}</small></div>
      ${odB('Abrir', `odReabrir('${escapeHtml(x.id)}')`, false, 'padding:7px 12px;')}${odB('Excluir', `odExcluir('${escapeHtml(x.id)}',this)`, false, 'padding:7px 10px;border-color:var(--border);color:var(--text-faint);')}</div>`).join('');
}
async function odExcluir(id, b) {
  if (b.dataset.certeza !== '1') { b.dataset.certeza = '1'; b.textContent = 'Excluir mesmo?'; return; }
  try { await supaFetch(`/images?key=eq.${encodeURIComponent(OD_PRE + id)}`, { method: 'DELETE', prefer: 'return=minimal' }); b.closest('.od-rec').remove(); }
  catch (e) { toast('Erro ao excluir: ' + e.message, 'danger'); }
}

/* ---------- Texto e PDF ---------- */
function odValidade(hoje) { const d = new Date(hoje + 'T12:00:00'); d.setDate(d.getDate() + 7); return orcDataBR(fluxoISO(d)); }
// Lista para o paciente: o orçamento que só soma outros diz quais são, sem repetir tudo
const odLista = (o, n) => { const x = od.opcoes[n]; return x.junta.length && !x.itens.length ? [`Todos os procedimentos dos orçamentos ${x.junta.join(' e ')}`] : o.itens.map(i => i.texto); };
function odTextoZap() {
  const varios = od.opcoes.length > 1, r = odCalcular();
  if (r.length && r.every(OrcConta.ehProgramado)) return OrcConta.mensagemProgramado(r, od);
  return r.map((o, n) => [`*${varios ? `ORÇAMENTO ${n + 1}: ` : 'ORÇAMENTO: '}${o.titulo.toUpperCase()}*`,
    ...odLista(o, n).map(t => `- ${t}`), ...(o.observacao ? [o.observacao] : []), '',
    o.formas.includes('pix') ? `Valor total à vista no Pix: ${orcFmtBRL(o.pix)}` : '',
    ...o.cartao.map(c => `Cartão: ${c.n}x de ${orcFmtBRL(c.parcela)}`),
    ...o.boletos.map(b => `Boleto: entrada de ${orcFmtBRL(o.entrada)} + ${b.k} boletos de ${orcFmtBRL(b.parcela)}`),
    ...(OrcConta.textoProgramado(o) ? ['', `*Tratamento programado:* ${OrcConta.textoProgramado(o)}`] : [])].filter((x, k, l) => x || (k && l[k - 1] && l[k - 1].startsWith('- ')) || (o.observacao && l[k - 1] === o.observacao) || (k && /^\*Tratamento programado/.test(l[k + 1] || ''))).join('\n')).join('\n\n')
    + `\n\n${r.some(o => o.boletos.length) ? 'Boleto sujeito a análise de crédito.\n' : ''}Orçamento prévio, válido por 7 dias. Pode mudar após a avaliação.`;
}
async function odCopiar() {
  if (odCalcular().some(r => r.faltas.length)) return toast('Falta preencher preço', 'warning');
  try { await navigator.clipboard.writeText(odTextoZap()); toast('Texto copiado'); } catch (_) { toast('Este navegador não deixou copiar', 'danger'); }
}
function odHtmlPdf(hoje) {
  const e = escapeHtml, r = odCalcular(), varios = r.length > 1;
  const linhas = o => [
    o.formas.includes('pix') ? `<tr><td>Valor total à vista no Pix</td><td class="r">—</td><td class="r"><b>${orcFmtBRL(o.pix)}</b></td></tr>` : '',
    ...o.cartao.map(c => `<tr><td>Cartão de crédito</td><td class="r">—</td><td class="r"><b>${c.n}x de ${orcFmtBRL(c.parcela)}</b></td></tr>`),
    ...o.boletos.map(b => `<tr><td>Boleto mensal</td><td class="r">${orcFmtBRL(o.entrada)}</td><td class="r"><b>${b.k}x de ${orcFmtBRL(b.parcela)}</b></td></tr>`)].join('');
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Orçamento prévio - ${e(od.nome)}</title><style>${DOC_A4_CSS} .doc-a4 .op{font-weight:700;background:#f9f8f6;}</style></head><body><div class="doc-a4">
  ${cabecalhoDocA4(hoje)}
  <div class="doc-title">Orçamento prévio</div>
  <div class="parte"><div class="parte-titulo">Paciente</div><p class="campo"><b>${e(od.nome)}</b></p></div>
  ${r.map((o, n) => `<h2>${varios ? n + 1 + ' · ' : ''}${e(o.titulo)}</h2>${od.opcoes[n].junta.length && !od.opcoes[n].itens.length ? `<p>${e(odLista(o, n)[0])}.</p>` : o.itens.map((i, k) => `<p class="campo">${o.itens.length > 1 ? k + 1 + '. ' : ''}${e(i.texto)}</p>`).join('')}${o.observacao ? `<p>${e(o.observacao)}</p>` : ''}`).join('')}
  <h2>Formas de pagamento</h2>
  <table><thead><tr><th>Forma</th><th class="r">Entrada</th><th class="r">Valor</th></tr></thead><tbody>
  ${r.map((o, n) => (varios ? `<tr><td colspan="3" class="op">${n + 1} · ${e(o.titulo)}</td></tr>` : '') + linhas(o)).join('')}</tbody></table>
  ${r.map((o, n) => OrcConta.textoProgramado(o) ? `<p style="margin-top:12px;"><b>Tratamento programado${varios ? ` (${n + 1} · ${e(o.titulo)})` : ''}.</b> ${e(OrcConta.textoProgramado(o))}</p>` : '').join('')}
  ${r.some(o => o.boletos.length) ? '<p class="nota">Boleto sujeito a análise de crédito.</p>' : ''}
  <p style="margin-top:16px;font-size:12px;"><b>Orçamento válido por 7 dias</b> (até ${odValidade(hoje)}).</p>
  <p style="font-size:12px;">Este é um orçamento prévio e pode sofrer alterações após a avaliação presencial.</p>
  <div class="footer">Orçamento emitido em ${orcDataBR(hoje)} — Sistema Dr. Cádes Viana</div></div></body></html>`;
}
// Mensagem do tratamento programado: ele confere, ajusta e envia como texto na conversa
let odMsgWa = null;
async function odMsg() {
  odLerQuem();
  const c = mktDig(od.fone).length >= 10 ? await SaveOverlay.durante('Abrindo a mensagem...', () => fluxoConversaDe(od.fone)).catch(() => null) : null;
  odMsgWa = mktWaJanelaAberta(c) ? c.wa : null;
  const aviso = odMsgWa ? '' : `<div class="fx-aviso" style="margin-bottom:12px;">${c ? 'Passaram 24 h da última mensagem desta pessoa e a Meta não deixa enviar por aqui.' : 'Não achei conversa com esta pessoa no WhatsApp do sistema.'} Copie o texto e mande pelo seu celular.</div>`;
  const ov = finOverlay('odPrevia', 'Confira a mensagem', `${aviso}<div class="od-aj" style="margin:0 0 10px;padding:0;border:0;">Chamar de ${[['senhor', 'Sr.'], ['senhora', 'Sra.'], ['', 'Você']].map(([k, t]) => `<label><input type="radio" name="odTrato" style="accent-color:var(--champagne);width:16px;height:16px;" ${(od.trato || '') === k ? 'checked' : ''} onchange="odTrato('${k}')"> ${t}</label>`).join('')}</div>
    <div data-keep-case><textarea class="form-input" id="odMsgTx" rows="17" maxlength="4000" aria-label="Mensagem" style="font-size:16px;line-height:1.45;">${escapeHtml(odTextoZap())}</textarea></div>
    ${odMsgWa ? `<div class="form-hint" style="margin-top:10px;">Vai para a conversa de <b>${escapeHtml(c.nome || od.nome)}</b>, ${escapeHtml(c.fone || c.wa)}. O texto entre asteriscos chega em negrito.</div>` : ''}`,
    `${odB('Copiar', 'odMsgCopiar()', !odMsgWa)}${odMsgWa ? odB('Enviar pelo WhatsApp', 'odMsgEnviar()', true, '', 'odMsgEnviarBt') : ''}`);
  const pe = ov.firstElementChild.lastElementChild;
  pe.style.flexWrap = 'wrap';
  pe.firstElementChild.textContent = 'Voltar e corrigir';
}
function odTrato(k) { od.trato = k; document.getElementById('odMsgTx').value = odTextoZap(); odGuardar(); }
async function odMsgCopiar() {
  try { await navigator.clipboard.writeText(document.getElementById('odMsgTx').value); toast('Texto copiado'); } catch (_) { toast('Este navegador não deixou copiar', 'danger'); }
}
async function odMsgEnviar() {
  const b = document.getElementById('odMsgEnviarBt'), wa = odMsgWa, texto = document.getElementById('odMsgTx').value.trim();
  if (!wa || b.disabled) return;
  if (!texto) return toast('Escreva a mensagem', 'warning');
  b.disabled = true;
  try {
    const c = mktWa.convs.find(i => i.wa === wa);
    const j = await SaveOverlay.durante('Enviando o orçamento...', () => mktWaEnviar({ para: wa, texto, leadId: od.leadId || c?.leadId, nome: c?.nome }));
    mktWa.pendentes.push({ id: 'tmp_' + Date.now(), realId: j.id, wa, de: 'clinica', em: Date.now(), tipo: 'text', texto, status: 'sent' });
    od.enviadoEm = Date.now();
    await odGuardar();
    document.getElementById('odPrevia')?.remove();
    odFechar();
    toast('Orçamento enviado');
    await mktAbrirConversaDoAviso(wa);
  } catch (e) { console.error('orçamento ditado:', e); b.disabled = false; toast('Orçamento não enviado: ' + e.message, 'danger'); }
}
let odArq = null; // PDF pronto para conferir: { blob, url, nome, wa }
async function odPdf() {
  odLerQuem();
  if (!od.nome) { document.getElementById('odNome').focus(); return toast('Informe o nome no orçamento', 'warning'); }
  try {
    const hoje = orcHojeISO();
    const { blob, c } = await SaveOverlay.durante('Gerando o PDF...', async () => {
      const blob = await gerarPdfDocA4(odHtmlPdf(hoje));
      const c = mktDig(od.fone).length >= 10 ? await fluxoConversaDe(od.fone) : null;
      return { blob, c };
    });
    if (odArq) URL.revokeObjectURL(odArq.url);
    odArq = { blob, url: URL.createObjectURL(blob), hoje, wa: mktWaJanelaAberta(c) ? c.wa : null, nome: `Orçamento prévio - ${od.nome}`.replace(/[\\/:*?"<>|]/g, '') + '.pdf' };
    od.pdfEm = Date.now();
    odGuardar();
    const aviso = odArq.wa ? '' : `<div class="fx-aviso" style="margin-bottom:12px;">${c ? 'Passaram 24 h da última mensagem desta pessoa e a Meta não deixa enviar por aqui.' : 'Não achei conversa com esta pessoa no WhatsApp do sistema.'} Baixe o PDF e mande pelo seu celular.</div>`;
    const ov = finOverlay('odPrevia', 'Confira o PDF', `${aviso}<div id="odPreviaPags" style="background:#e9e6e0;border:1px solid var(--border);padding:10px;overflow-y:auto;min-height:0;"><div class="loading">Abrindo...</div></div>
      ${odArq.wa ? `<div class="form-hint" style="margin-top:10px;">Vai para a conversa de <b>${escapeHtml(c.nome || od.nome)}</b>, ${escapeHtml(c.fone || c.wa)}.</div>` : ''}`,
      `${odB('Baixar PDF', 'odBaixar()', !odArq.wa)}${odArq.wa ? odB('Enviar pelo WhatsApp', 'odEnviar()', true, '', 'odEnviarBt') : ''}`);
    const cx = ov.firstElementChild;
    cx.style.cssText += 'max-width:820px;display:flex;flex-direction:column;overflow:hidden;';
    cx.lastElementChild.style.flexWrap = 'wrap';
    cx.lastElementChild.firstElementChild.textContent = 'Voltar e corrigir';
    await pdfNaTela(document.getElementById('odPreviaPags'), blob, odArq.url);
  } catch (e) { console.error('orçamento ditado:', e); toast('Erro ao gerar o PDF: ' + (e.message || e), 'danger'); }
}
function odBaixar() {
  const a = document.createElement('a');
  a.href = odArq.url; a.download = odArq.nome;
  document.body.appendChild(a); a.click(); a.remove();
  toast('PDF baixado');
}
async function odEnviar() {
  const b = document.getElementById('odEnviarBt'), x = odArq;
  if (!x?.wa || b.disabled) return;
  b.disabled = true;
  try {
    const c = mktWa.convs.find(i => i.wa === x.wa);
    const rs = odCalcular().filter(o => OrcConta.textoProgramado(o)), prog = rs.length === 1 ? OrcConta.textoProgramado(rs[0]) : rs.length ? 'a explicação de cada opção está no PDF.' : '';
    const texto = `Segue o seu orçamento prévio${od.enviadoEm ? ' atualizado' : ''}. Ele pode sofrer alterações após a avaliação presencial e é válido por 7 dias (até ${odValidade(x.hoje)}).${prog ? `\n\n*Tratamento programado:* ${prog}` : ''}`;
    const j = await SaveOverlay.durante('Enviando o orçamento...', async () => {
      const b64 = await new Promise((ok, erro) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = () => erro(new Error('não foi possível ler o PDF')); fr.readAsDataURL(x.blob); });
      return mktWaEnviar({ para: x.wa, documento: { b64, nome: x.nome }, texto, leadId: od.leadId || c?.leadId, nome: c?.nome });
    });
    mktWa.pendentes.push({ id: 'tmp_' + Date.now(), realId: j.id, wa: x.wa, de: 'clinica', em: Date.now(), tipo: 'document', texto, nomeArq: x.nome, localUrl: x.url, status: 'sent' });
    odArq = null; // o endereço do PDF continua valendo na conversa
    od.enviadoEm = Date.now();
    await odGuardar();
    document.getElementById('odPrevia')?.remove();
    odFechar();
    toast('Orçamento enviado');
    await mktAbrirConversaDoAviso(x.wa);
  } catch (e) { console.error('orçamento ditado:', e); b.disabled = false; toast('Orçamento não enviado: ' + e.message, 'danger'); }
}
