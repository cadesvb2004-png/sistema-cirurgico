// Mensagem ditada na conversa do lead: o doutor fala o que dizer e o que o caso precisa ("é protocolo superior e inferior"), a IA escreve, ele confere e envia.
// O atendimento automático fica ligado e segue como se o lead tivesse escolhido aquilo. O servidor faz tudo (recadoPedido, em api/whatsapp.js; regras em lib/recado.js).
// Fica no botão de ditar da conversa, ao lado do orçamento (orcamento-ditado.js), e usa o mesmo microfone: por isso os ids odTexto, odMicBt e odVozTxt.
const RC_SEGUE = [['ambas', 'Protocolo superior e inferior'], ['superior', 'Protocolo superior'], ['inferior', 'Protocolo inferior'], ['um', 'Um implante'], ['mais', 'Mais de um implante'], ['nada', 'Só mandar a mensagem e esperar a resposta']];
let rc = null; // { wa, ditado, texto, segue, quantos, duvida, depois: o que o automático manda em seguida (null enquanto lê) }

const rcAbas = (wa, qual) => `<div class="rc-abas">${[['orc', 'Orçamento'], ['msg', 'Mensagem']].map(([k, t]) => `<button type="button" class="${k === qual ? 'on' : ''}" aria-pressed="${k === qual}" ${k === qual ? '' : `onclick="rcTrocar('${wa}','${k}')"`}>${t}</button>`).join('')}</div>`;
function rcTrocar(wa, para) {
  const texto = document.getElementById('odTexto')?.value || '';
  odVozParar();
  if (para === 'msg') { odFechar(); return rcAbrir(wa, texto); }
  rcFechar(); odAbrirConversa(wa, texto);
}
async function rcPedir(recado) {
  if (!mktWaChave()) await mktWaChaveDoBanco();
  const r = await fetch(MKT_WA_API, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-sistema-chave': mktWaChave() }, body: JSON.stringify({ recado }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || `Erro ${r.status}`);
  return j;
}
function rcTela(corpo) {
  odVozParar();
  for (const id of ['odOverlay', 'tfOverlay']) document.getElementById(id)?.remove();
  let ov = document.getElementById('rcOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'rcOverlay';
    ov.className = 'ov-solta'; // sem travar a conversa, que ele lê enquanto dita
    ov.style.cssText = 'position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-start;justify-content:center;padding:16px 10px;overflow-y:auto;';
    document.body.appendChild(ov);
  }
  const c = tfConv(rc.wa), l = tfLead(c);
  ov.innerHTML = `<div class="od-cx" style="max-width:600px;" data-keep-case><div class="od-topo"><b>Ditar mensagem</b><button onclick="rcFechar()" aria-label="Fechar">×</button></div>
    <div class="form-hint">Conversa com ${escapeHtml(l?.nome || c.nome || c.fone)}</div>${corpo}</div>`;
}
function rcFechar() { odVozParar(); document.getElementById('rcOverlay')?.remove(); }
function rcAbrir(wa, texto = '') {
  if (!tfConv(wa)) return;
  rc = { wa, ditado: texto, texto: '', segue: 'nada', quantos: 0, duvida: '', depois: [] };
  rcDitar();
}
// Por que não dá para mandar agora, ou ''. O servidor confere de novo
function rcImpede() {
  const c = tfConv(rc.wa), l = tfLead(c);
  if (Date.now() > (c.ultimaRecebidaEm || 0) + 24 * 3600000 - 5 * 60000) return 'Passaram 24 horas da última mensagem da pessoa. Pela regra da Meta, só dá para escrever de novo quando ela responder.';
  if (!mktCfg().auto.ativo) return 'As Mensagens automáticas estão desligadas na Régua. Ligue antes, para o atendimento continuar sozinho.';
  const nao = mktWaRobo(c, l).nao;
  return nao ? `O automático não atende esta conversa: ${nao}. Mande a mensagem pela própria conversa.` : '';
}
function rcDitar() {
  const nao = rcImpede();
  rcTela(`${rcAbas(rc.wa, 'msg')}${nao ? `<div class="fx-aviso" style="margin-top:14px;">${escapeHtml(nao)}</div>` : `
    <div class="od-ditado"><textarea class="form-input" id="odTexto" rows="5" autocapitalize="sentences" placeholder="Ex.: fala que o caso dela é de protocolo superior e inferior. Ou: diz que são 3 implantes.">${escapeHtml(rc.ditado)}</textarea>
      <button id="odMicBt" class="od-mic" onclick="odVozTrocar()" title="Ditar" aria-label="Ditar">${odMic}</button></div>
    <div class="od-acoes"><span class="form-hint" id="odVozTxt">Toque no microfone e fale, ou escreva.</span>${odB('Montar mensagem', 'rcMontar()', true, '', 'rcMontarBt')}</div>
    <div class="form-hint" style="margin-top:12px;">Nada é enviado agora. Você confere a mensagem antes. Depois dela, o automático continua a conversa sozinho.</div>`}`);
}
async function rcMontar() {
  odVozParar();
  const b = document.getElementById('rcMontarBt'), texto = document.getElementById('odTexto').value.trim(), este = rc;
  if (!texto) return toast('Dite ou escreva a mensagem', 'warning');
  if (b.disabled) return;
  b.disabled = true;
  rc.ditado = texto;
  try {
    const { recado } = await SaveOverlay.durante('Montando a mensagem...', () => rcPedir({ interpretar: { wa: rc.wa, texto } }));
    if (rc !== este || !document.getElementById('rcOverlay')) return;
    // Ditou um orçamento na aba errada: segue na aba Orçamento, com o mesmo texto
    if (recado.orcamento) { const { wa } = rc; rcFechar(); await odAbrirConversa(wa, texto); if (document.getElementById('odMontarBt')) await odMontar(); return; }
    if (!recado.mensagem) return toast(recado.duvida || 'Não entendi. Tente ditar de outro jeito.', 'warning');
    Object.assign(rc, { texto: recado.mensagem, segue: recado.segue, quantos: recado.quantos, duvida: recado.duvida });
    rcConferir();
  } catch (e) { toast(e.message, 'danger'); }
  finally { b.disabled = false; }
}
function rcConferir() {
  const qtd = `<select class="form-input rc-qtd" id="rcQtd" aria-label="Quantos implantes" onchange="rcEscolher('mais',this.value)">${[0, 2, 3, 4, 5, 6, 7, 8, 9, 10].concat(rc.quantos > 10 ? rc.quantos : []).map(q => `<option value="${q}" ${q === rc.quantos ? 'selected' : ''}>${q || 'Não sei quantos'}</option>`).join('')}</select>`;
  rcTela(`${rc.duvida ? `<div class="fx-aviso" style="margin-top:12px;">${escapeHtml(rc.duvida)}</div>` : ''}
    <label class="form-label" for="rcTexto" style="margin-top:14px;">Mensagem</label>
    <textarea class="form-input" id="rcTexto" rows="4" maxlength="1000" style="font-size:16px;line-height:1.5;" oninput="rc.texto=this.value;rcPintar()">${escapeHtml(rc.texto)}</textarea>
    <div class="form-label" style="margin-top:14px;">Depois dela, o automático segue como</div>
    <div class="rc-ops">${RC_SEGUE.map(([k, t]) => `<div><label><input type="radio" name="rcSegue" value="${k}" ${rc.segue === k ? 'checked' : ''} onchange="rcEscolher('${k}')"> ${t}</label>${k === 'mais' ? qtd : ''}</div>`).join('')}</div>
    <div class="form-label" style="margin-top:14px;">O que a pessoa vai receber agora</div>
    <div id="rcPrevia"></div>
    <div class="od-fim">${odB('Ditar de novo', 'rcDitar()', false)}${odB('Enviar', 'rcEnviar()', true, '', 'rcEnviarBt')}</div>`);
  rcVer();
}
function rcEscolher(segue, quantos) {
  rc.segue = segue;
  if (quantos !== undefined) rc.quantos = Number(quantos);
  document.querySelector(`input[name=rcSegue][value=${segue}]`).checked = true;
  rcVer();
}
// A próxima mensagem do automático, perguntada ao servidor, que sabe o que o lead já respondeu. Não gasta a IA
async function rcVer() {
  const este = rc, vez = rc.vez = (rc.vez || 0) + 1;
  rc.depois = rc.segue === 'nada' ? [] : null;
  rcPintar();
  if (rc.depois) return;
  let d;
  try { d = (await rcPedir({ ver: { wa: rc.wa, segue: rc.segue, quantos: rc.quantos } })).depois; } catch (e) { console.error('recado', e); d = []; }
  if (rc === este && rc.vez === vez) { rc.depois = d; rcPintar(); }
}
function rcPintar() {
  const el = document.getElementById('rcPrevia');
  if (el) el.innerHTML = [{ texto: rc.texto.trim() || '...' }, ...(rc.depois || [])].map(p => `<div class="tf-previa">${escapeHtml(p.texto)}${p.botoes?.length ? `<span class="tf-bts">${p.botoes.map(b => `<i>${escapeHtml(b)}</i>`).join('')}</span>` : ''}</div>`).join('')
    + (rc.depois ? '' : '<div class="form-hint">Vendo a próxima mensagem do automático...</div>');
}
async function rcEnviar() {
  const b = document.getElementById('rcEnviarBt'), { wa, segue, quantos } = rc, texto = rc.texto.trim();
  if (!texto) return toast('Escreva a mensagem', 'warning');
  if (b.disabled) return;
  b.disabled = true;
  try {
    await SaveOverlay.durante('Enviando...', () => rcPedir({ enviar: { wa, texto, segue, quantos } }));
    rcFechar();
    toast('Mensagem enviada. O automático continua a conversa');
    await Promise.all([mktWaAtualizarConversa(wa), MktDB.carregar()]);
    mktWaRedesenharMsgs(); mktWaListaAtualizar();
  } catch (e) { b.disabled = false; toast(e.message, 'danger'); mktWaAtualizarConversa(wa); }
}
