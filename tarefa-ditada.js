// Tarefa ditada na conversa do lead: o doutor fala, a IA separa o que fazer, o dia e o texto, ele confere e confirma.
// Quem cumpre é o servidor (tarefasRodar, em api/whatsapp.js), mesmo com o computador desligado. Cada tarefa fica em tarefa:<id>.
// O microfone é o mesmo do orçamento ditado (orcamento-ditado.js), por isso os campos usam os mesmos ids: odTexto, odMicBt e odVozTxt.
const TF_CUSTO = 'cerca de R$ 0,32';
// Prancheta com um certo: diferente do microfone, que é o do orçamento
const TF_IC = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4a3 3 0 0 1 6 0M9 13l2.200 2.200L15.500 11"/></svg>';
let tf = null; // tarefa aberta (modelo: id do modelo da Meta, '' = texto dele, null = ainda não escolheu; manual: entrou sem ditar): { wa, trocar, ditado, tipo, dia, hora, nome, texto, sempre, pago, duvida }
let tfLista = [], tfMods = null; // tfMods: { recado: aprovado?, modelos: [{ id, titulo, texto, botoes, ok }] }

const tfConv = wa => mktWa.convs.find(x => x.wa === wa);
const tfLead = c => mkt.leads.find(x => x.id === c.leadId || mktMesmoFone(x.fone, c.wa));
const tfQuando = em => new Date(em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace('.', '');
const tfEm = () => tf.dia && tf.hora ? Date.parse(`${tf.dia}T${tf.hora}:00-03:00`) : NaN;
const tfPrimeiro = nome => { const x = String(nome || '').replace(/[^\p{L}' -]/gu, '').trim().split(/\s+/)[0]; return x ? x[0].toUpperCase() + x.slice(1).toLowerCase() : ''; };
// As mesmas regras de lib/tarefa.js: até 24 h da última mensagem dele, no prazo grátis do anúncio (informado pela Meta), ou cobrada
const tfVia = (c, em) => em < (c.ultimaRecebidaEm || 0) + 24 * 3600000 - 5 * 60000 ? 'livre' : em < (c.gratisAte || 0) - 10 * 60000 ? 'gratis' : 'paga';
const tfModelo = () => tf.modelo && tfMods?.modelos.find(m => m.id === tf.modelo && m.ok);
const tfTextoFinal = () => tf.modelo === null ? 'Escolha a mensagem acima' : tfModelo()?.texto || `Oi, ${tf.nome.trim() || 'tudo bem'}! Aqui é do atendimento de implantes dentários\n${tf.texto.replace(/\s+/g, ' ').trim() || '...'}\nÉ só responder por aqui que a gente continua o seu atendimento`;

async function tfPedir(tarefa) {
  if (!mktWaChave()) await mktWaChaveDoBanco();
  const r = await fetch(MKT_WA_API, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-sistema-chave': mktWaChave() }, body: JSON.stringify({ tarefa }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || `Erro ${r.status}`);
  return j;
}

/* ---------- Faixa no alto da conversa: só aparece quando há tarefa ---------- */
async function tfCarregar() {
  try { tfLista = ((await supaFetch(`/images?select=data&key=like.${encodeURIComponent('tarefa:')}%25&order=created_at&limit=2000`)) || []).map(r => odLinha(r.data)).filter(Boolean); } catch (_) { return; }
  tfPintarFaixa();
}
// A conversa da vez: a do Follow-up (sua-vez.js), se estiver na tela, ou a das Conversas
const tfAqui = () => document.querySelector('.sv-conv')?.dataset.wa || mktWa.aberta;
function tfPintarFaixa() {
  const wa = tfAqui(), c = wa && (tfConv(wa) || { wa });
  if (c) for (const el of document.querySelectorAll('#mktWaTarefa, .sv-tar')) { const h = tfFaixa(c); if (el._h !== h) { el.innerHTML = h; el._h = h; } }
}
function tfFaixa(c) {
  const minhas = tfLista.filter(t => t.wa === c.wa && !t.visto && ['agendada', 'rodando', 'parada', 'falhou', 'lembrada'].includes(t.st)).sort((a, b) => a.em - b.em);
  const bt = (t, fn, txt) => `<button data-id="${escapeHtml(t.id)}" onclick="${fn}">${txt}</button>`;
  return minhas.map(t => {
    const msg = t.tipo === 'mensagem', custo = msg && t.st === 'agendada' ? tfVia(c, t.em) !== 'paga' ? ' · grátis' : t.pago ? ` · cobrada, ${TF_CUSTO}` : ' · passa do prazo grátis: só vou te avisar' : '';
    const tit = t.st === 'agendada' ? `${msg ? 'Mensagem' : t.acao ? 'Ligar de novo' : 'Lembrete'} em ${tfQuando(t.em)}${custo}` : t.st === 'rodando' ? 'Cumprindo a tarefa agora' : t.st === 'lembrada' ? t.acao ? 'Ligar de novo' : 'Lembrete' : 'Mensagem não enviada: ' + (t.porque || '');
    return `<div class="tf-linha ${['parada', 'falhou', 'lembrada'].includes(t.st) ? 'ver' : ''}"><div><b>${escapeHtml(tit)}</b><span>${escapeHtml(t.texto)}</span></div>
      ${t.st === 'agendada' ? (t.contato ? '' : bt(t, 'tfMudar(this.dataset.id)', 'Mudar')) + bt(t, 'tfCancelar(this)', 'Cancelar') : t.st === 'rodando' ? '' : (msg ? bt(t, 'tfEnviarJa(this)', 'Enviar agora') : '') + bt(t, 'tfVisto(this)', msg ? 'Não enviar' : 'Feito')}</div>`;
  }).join('');
}
async function tfAcao(btn, pedido, ok) {
  btn.disabled = true;
  try { await tfPedir({ ...pedido, wa: tfAqui() }); toast(ok); } catch (e) { toast(e.message, 'danger'); }
  btn.disabled = false;
  await tfCarregar();
  if (document.querySelector('.sv-conv')) { await MktDB.carregar().catch(() => {}); svRefazer(); }
}
// Cancelar e enviar pedem um segundo toque
function tfCerteza(btn, txt) { if (btn.dataset.certeza) return true; btn.dataset.certeza = '1'; btn.textContent = txt; return false; }
function tfCancelar(btn) { if (tfCerteza(btn, 'Cancelar mesmo?')) return tfAcao(btn, { cancelar: btn.dataset.id }, 'Tarefa cancelada'); }
function tfVisto(btn) { return tfAcao(btn, { visto: btn.dataset.id }, 'Pronto'); }
async function tfEnviarJa(btn) {
  const paga = tfVia(tfConv(tfAqui()), Date.now()) === 'paga';
  if (!tfCerteza(btn, paga ? `Enviar? Será cobrada, ${TF_CUSTO}` : 'Enviar? É grátis')) { btn.dataset.paga = paga ? '1' : ''; return; }
  await tfAcao(btn, { enviarJa: btn.dataset.id, pago: btn.dataset.paga === '1' }, 'Mensagem enviada');
  mktWaAtualizarConversa();
}

/* ---------- Janela ---------- */
function tfTela(corpo) {
  odVozParar();
  for (const id of ['odOverlay', 'rcOverlay']) document.getElementById(id)?.remove(); // todos usam os mesmos ids do microfone
  let ov = document.getElementById('tfOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'tfOverlay';
    ov.className = 'ov-solta'; // sem escurecer e sem travar a conversa, que ele lê enquanto dita
    ov.style.cssText = 'position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-start;justify-content:center;padding:16px 10px;overflow-y:auto;';
    document.body.appendChild(ov);
  }
  const c = tfConv(tf.wa), l = tfLead(c);
  ov.innerHTML = `<div class="od-cx" style="max-width:600px;" data-keep-case><div class="od-topo"><b>Gravar tarefa</b><button onclick="tfFechar()" aria-label="Fechar">×</button></div>
    <div class="form-hint">Conversa com ${escapeHtml(l?.nome || c.nome || c.fone)}</div>${corpo}</div>`;
}
function tfFechar() { odVozParar(); document.getElementById('tfOverlay')?.remove(); }
function tfAbrir(wa) {
  const c = tfConv(wa); if (!c) return;
  tf = { wa, ditado: '', tipo: 'mensagem', dia: '', hora: '09:00', nome: tfPrimeiro(tfLead(c)?.nome || c.nome), texto: '', modelo: '', sempre: false, duvida: '' };
  tfDitar(); tfLerModelos();
}
function tfMudar(id) {
  const t = tfLista.find(x => x.id === id), c = tfConv(tfAqui()); if (!t || !c) return;
  const [dia, hora] = new Date(t.em - 3 * 3600000).toISOString().slice(0, 16).split('T');
  tf = { wa: c.wa, trocar: id, ditado: t.ditado || '', tipo: t.tipo, dia, hora, nome: t.nome === 'tudo bem' ? '' : t.nome || tfPrimeiro(tfLead(c)?.nome || c.nome), texto: t.modelo ? '' : t.texto, modelo: t.modelo?.id || '', sempre: !!t.sempre, pago: tfVia(c, t.em) === 'paga' ? !!t.pago : undefined, duvida: '' };
  tfConferir(); tfLerModelos();
}
// Situação dos modelos na Meta agora. Só os aprovados podem ser escolhidos
async function tfLerModelos() {
  const este = tf;
  try { tfMods = await tfPedir({ modelos: true }); } catch (e) { console.error('modelos', e); tfMods = tfMods || { erro: true, modelos: [] }; }
  if (tf === este && document.getElementById('tfModelos')) { tfPintarModelos(); tfMexeu(); }
}
function tfEscolher(id) { tf.modelo = id; tfPintarModelos(); tfMexeu(); }
function tfPintarModelos() {
  const el = document.getElementById('tfModelos'), livre = document.getElementById('tfLivre');
  if (!el) return;
  if (tf.modelo && tfMods && !tfModelo()) { if (!tfMods.erro) toast('O modelo desta tarefa não está mais aprovado. Escolha outro', 'warning'); tf.modelo = tf.manual ? null : ''; }
  const op = (id, tit, sub) => `<label class="tf-mod"><input type="radio" name="tfMod" ${tf.modelo === id ? 'checked' : ''} onchange="tfEscolher('${id}')"><span><b>${tit}</b>${sub}</span></label>`;
  const prontos = (tfMods?.modelos || []).filter(m => m.ok), espera = (tfMods?.modelos || []).filter(m => !m.ok);
  const meu = op('', tf.manual ? 'Escrever outro texto' : 'Meu texto', `${tf.manual ? 'Você escreve a mensagem.' : 'O que você ditou.'} Nenhum modelo novo é criado na Meta por causa dele.`);
  el.innerHTML = (tf.manual ? '' : meu)
    + prontos.map(m => op(escapeHtml(m.id), 'Modelo aprovado: ' + escapeHtml(m.titulo), escapeHtml(m.texto.replace(/^[^\n]*Aqui é[^\n]*\n/, '')))).join('') + (tf.manual ? meu : '')
    + `<div class="form-hint">${!tfMods ? 'Vendo os modelos aprovados na Meta...' : tfMods.erro ? 'Não consegui ver os modelos aprovados agora.' : espera.length ? 'Em análise na Meta, aparecem aqui quando forem aprovados: ' + espera.map(m => escapeHtml(m.titulo)).join(', ') + '.' : ''}</div>`;
  livre.hidden = tf.modelo !== '';
}
function tfDitar() {
  tfTela(`<div class="od-ditado"><textarea class="form-input" id="odTexto" rows="5" autocapitalize="sentences" placeholder="Ex.: depois das festas, mandar uma mensagem perguntando se ela quer marcar a avaliação. Ou: me lembrar de ligar para ela dia 5 às 10 horas.">${escapeHtml(tf.ditado)}</textarea>
      <button id="odMicBt" class="od-mic" onclick="odVozTrocar()" title="Ditar" aria-label="Ditar">${odMic}</button></div>
    <div class="od-acoes"><span class="form-hint" id="odVozTxt">Toque no microfone e fale, ou escreva.</span><div class="tf-dois">${odB('Escolher modelo', 'tfManual()', false)}${odB('Montar tarefa', 'tfMontar()', true, '', 'tfMontarBt')}</div></div>
    <div class="form-hint" style="margin-top:12px;">Nada é enviado agora. Você confere o dia, o texto e se tem custo antes de confirmar.</div>`);
}
// Sem ditar e sem gastar a IA: abre direto a tela de conferir, com os modelos aprovados. O dia já vem se o lead tinha dito quando volta
function tfManual() {
  const l = tfLead(tfConv(tf.wa)), volta = l?.retorno && !l.retorno.avisado && l.retorno.em > Date.now() ? new Date(l.retorno.em - 3 * 3600000).toISOString().slice(0, 10) : '';
  Object.assign(tf, { ditado: document.getElementById('odTexto').value.trim(), manual: true, tipo: 'mensagem', modelo: null, dia: tf.dia || volta, duvida: '' });
  tfConferir();
}
async function tfMontar() {
  odVozParar();
  const b = document.getElementById('tfMontarBt'), texto = document.getElementById('odTexto').value.trim(), este = tf;
  if (!texto) return toast('Dite ou escreva a tarefa', 'warning');
  if (b.disabled) return;
  b.disabled = true;
  tf.ditado = texto;
  try {
    const { tarefa } = await SaveOverlay.durante('Montando a tarefa...', () => tfPedir({ interpretar: { wa: tf.wa, texto } }));
    if (tf !== este || !document.getElementById('tfOverlay')) return;
    if (tarefa.tipo === 'nenhuma') return toast(tarefa.duvida || 'Não entendi a tarefa. Tente ditar de outro jeito.', 'warning');
    Object.assign(tf, tarefa, { pago: undefined, modelo: '', manual: false });
    tfConferir();
  } catch (e) { toast(e.message, 'danger'); }
  finally { b.disabled = false; }
}
function tfConferir() {
  const msg = tf.tipo === 'mensagem', tipo = (v, t) => `<label><input type="radio" name="tfTipo" ${tf.tipo === v ? 'checked' : ''} onchange="tf.tipo='${v}';tfConferir()"> ${t}</label>`;
  tfTela(`${tf.duvida ? `<div class="fx-aviso" style="margin-top:12px;">${escapeHtml(tf.duvida)}</div>` : ''}
    <div class="tf-op">${tipo('mensagem', 'Mandar mensagem para o lead')}${tipo('lembrete', 'Só me lembrar')}</div>
    <div class="tf-campos"><div><label class="form-label" for="tfDia">Dia</label><input type="date" class="form-input" id="tfDia" value="${tf.dia}" min="${fluxoHoje()}" oninput="tfMexeu('dia',this.value)"></div>
      <div><label class="form-label" for="tfHora">Hora</label><input type="time" class="form-input" id="tfHora" value="${tf.hora}" oninput="tfMexeu('hora',this.value)"></div>
    </div>
    ${msg ? '<div class="form-label" style="margin-top:14px;">Qual mensagem</div><div id="tfModelos"></div>' : ''}
    <div id="tfLivre">${msg ? `<div style="margin-top:12px;"><label class="form-label" for="tfNome">Nome na mensagem</label><input class="form-input" id="tfNome" value="${escapeHtml(tf.nome)}" maxlength="40" autocomplete="off" oninput="tfMexeu('nome',this.value)"></div>` : ''}
    <label class="form-label" for="tfTexto" style="margin-top:12px;">${msg ? 'Mensagem' : 'Lembrete'}</label>
    <textarea class="form-input" id="tfTexto" rows="5" maxlength="500" style="font-size:16px;line-height:1.5;" oninput="tfMexeu('texto',this.value)">${escapeHtml(tf.texto)}</textarea></div>
    ${msg ? `<div class="form-label" style="margin-top:12px;">Como vai chegar</div><div class="tf-previa" id="tfPrevia"></div><div id="tfAprova"></div>
    <label class="tf-sempre"><input type="checkbox" ${tf.sempre ? '' : 'checked'} onchange="tf.sempre=!this.checked"> Se a pessoa escrever antes desse dia, não mandar e me avisar</label>` : ''}
    <div id="tfCusto"></div>
    <div class="od-fim">${odB(tf.manual ? 'Ditar' : 'Ditar de novo', 'tfDitar()', false)}${odB(tf.trocar ? 'Salvar mudança' : 'Confirmar tarefa', 'tfConfirmar()', true, '', 'tfConfirmarBt')}</div>`);
  tfPintarModelos();
  tfMexeu();
}
function tfMexeu(campo, v) {
  if (campo) tf[campo] = v;
  const p = document.getElementById('tfPrevia'), el = document.getElementById('tfCusto'), h = tfHtmlCusto();
  if (p) {
    p.innerHTML = escapeHtml(tfTextoFinal()) + (tfModelo() ? `<span class="tf-bts">${tfModelo().botoes.map(b => `<i>${escapeHtml(b)}</i>`).join('')}</span>` : '');
    const em = tfEm(), espera = tf.modelo === '' && tfMods && !tfMods.erro && !tfMods.recado && em > Date.now() && tfVia(tfConv(tf.wa), em) !== 'livre';
    document.getElementById('tfAprova').innerHTML = espera ? '<div class="fx-aviso" style="margin-top:8px;">Para sair nesse dia, a Meta ainda precisa aprovar o formato usado em todos os textos ditados. Já foi pedido e vale uma vez só. Se não aprovar até lá, a mensagem não sai, nada é cobrado e você é avisado.</div>' : '';
  }
  if (el._h !== h) { el.innerHTML = h; el._h = h; }
}
// Sempre à vista, antes de confirmar: se a mensagem é grátis ou cobrada no dia escolhido
function tfHtmlCusto() {
  if (tf.tipo !== 'mensagem') return '<div class="tf-custo gratis"><b>SEM CUSTO</b>Aviso no seu celular e nesta conversa. Nada vai para o lead.</div>';
  const c = tfConv(tf.wa), em = tfEm();
  if (!(em > Date.now())) return `<div class="tf-custo">${em ? 'Esse horário já passou. Escolha outro' : 'Escolha o dia e a hora'} para ver se a mensagem é grátis ou cobrada.</div>`;
  const via = tfVia(c, em);
  if (via !== 'paga') return `<div class="tf-custo gratis"><b>GRÁTIS</b>${via === 'livre' ? 'Sai antes de completar 24 horas da última mensagem da pessoa.' : `Está dentro do prazo grátis da Meta, que vai até ${mktChamarAte(c)}.`}</div>`;
  const op = (v, t) => `<label><input type="radio" name="tfPago" ${tf.pago === v ? 'checked' : ''} onchange="tf.pago=${v}"> ${t}</label>`;
  return `<div class="tf-custo paga"><b>SERÁ COBRADA: ${TF_CUSTO}</b>${c.gratisAte ? `O prazo grátis desta conversa ${c.gratisAte > Date.now() ? 'vai' : 'foi'} até ${mktChamarAte(c)}.${c.gratisAte > Date.now() ? ' Para sair grátis, escolha um horário antes disso.' : ''}` : 'A Meta não informou prazo grátis para esta conversa, então conte com a cobrança.'}
    ${op(true, 'Pode enviar, mesmo cobrada')}${op(false, 'Não pagar: se no dia não estiver grátis, só me avise no celular')}</div>`;
}
async function tfConfirmar() {
  const b = document.getElementById('tfConfirmarBt'), em = tfEm(), msg = tf.tipo === 'mensagem', c = tfConv(tf.wa);
  if (msg && tf.modelo === null) return toast('Escolha qual mensagem enviar', 'warning');
  if (!(msg && tf.modelo) && !tf.texto.trim()) return toast(msg ? 'Escreva a mensagem' : 'Escreva o lembrete', 'warning');
  if (!(em > Date.now())) return toast('Escolha um dia e uma hora que ainda não passaram', 'warning');
  if (msg && tfVia(c, em) === 'paga' && typeof tf.pago !== 'boolean') return toast('Escolha se a mensagem pode ser cobrada', 'warning');
  if (b.disabled) return;
  b.disabled = true;
  try {
    await SaveOverlay.durante('Guardando a tarefa...', () => tfPedir({ criar: { wa: tf.wa, trocar: tf.trocar, tipo: tf.tipo, em, texto: tf.texto, modelo: msg ? tf.modelo : '', nome: tf.nome, sempre: tf.sempre, pago: tf.pago, ditado: tf.ditado } }));
    tfFechar();
    toast(`Tarefa guardada para ${tfQuando(em)}`);
    await Promise.all([tfCarregar(), MktDB.carregar()]);
    if (document.querySelector('.sv-conv')) svRefazer();
  } catch (e) { b.disabled = false; toast(e.message, 'danger'); }
}
