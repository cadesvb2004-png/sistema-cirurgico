// Aba "Follow-up" do cadastro do paciente (Dr. Cádes, 01/01/2027, 18h50): a mesma ficha do Follow-up do Marketing (sua-vez.js), com a conversa ao lado e todo o histórico de contatos.
// O histórico fica no lead desta pessoa (l.follow). Paciente que nunca foi lead: em contato:<id do paciente>, fora do funil. Quem grava é o mesmo followPedido (api/whatsapp.js).
// Sem "Encerrar": ele manda o lead para Perdido, e aqui a pessoa já é paciente.
const SP_ACOES = { ligar: 'Ligar de novo', zap: 'Mandar WhatsApp', aval: 'Agendar consulta' };
// sv.pac = { p, wa, lead?: id, contato?: {...} }
const spContato = c => ({ ...c, contato: sv.pac.p.id, id: 'c:' + sv.pac.p.id, nome: sv.pac.p.name || c?.nome || '', fone: sv.pac.fone });
function spSair() { if (!sv.pac) return; svCalar(); sv.pac = null; sv.f = null; sv.sel = null; sv.aberta = sv.conv = false; document.querySelector('#pfContent .sv')?.remove(); }
function spAtual() {
  const { lead, contato, wa } = sv.pac, l = contato || mkt.leads.find(x => x.id === lead);
  return l && { id: l.id, l, c: mktWa.convs.find(c => c.wa === wa) || { wa, msgs: [], nome: l.nome } };
}
async function spAbrir(p, el) {
  const meu = spAbrir.vez = {}, valho = () => spAbrir.vez === meu && state.fichaAba === 'follow' && state.currentPatient?.id === p.id && el.isConnected;
  const aviso = t => { el.innerHTML = `<div class="form-hint">${t}</div>`; };
  document.getElementById('mktContent')?.replaceChildren(); // as duas telas usam os mesmos campos: a do Marketing se refaz ao abrir
  el.innerHTML = '<div class="loading">Carregando os contatos...</div>';
  let l, c, wa, contato, fone = p.particular?.whatsapp || p.conditions?.whatsapp || '';
  try {
    await Promise.all([mktGarantirCarregado(true), fluxoGarantirCarregado(), mktWaChave() ? 0 : mktWaChaveDoBanco()]);
    if (mktWaChave()) { await mktWaVerStatus(); await mktWaCarregar(); await tfCarregar(); }
    l = mkt.leads.find(x => x.pid === p.id) || mkt.leads.find(x => !x.pid && mktMesmoFone(x.fone, fone));
    fone = fone || l?.fone || '';
    c = l && mktWaConvDoLead(l) || mktWa.convs.find(x => mktMesmoFone(x.wa, fone));
    wa = c?.wa || mktNumeroWa(fone);
    if (!l && wa) { const d = (await supaFetch(`/images?select=data&key=eq.${encodeURIComponent('contato:' + p.id)}&limit=1`))?.[0]?.data; contato = d ? typeof d === 'string' ? JSON.parse(d) : d : {}; }
  } catch (e) { if (valho()) aviso('Não consegui carregar os contatos: ' + escapeHtml(e.message)); return; }
  if (!valho()) return;
  if (!mktWaAtiva()) return aviso('O WhatsApp não está ligado neste aparelho. Abra Marketing, Follow-up, para ligar.');
  if (!wa || wa.length < 12) return aviso('Este paciente está sem WhatsApp no cadastro. Preencha o número na aba Cadastro para usar o Follow-up.');
  sv.pac = { p, wa, fone, lead: l?.id }; if (!l) sv.pac.contato = spContato(contato);
  sv.sel = null; sv.f = svVazio(); sv.conv = false;
  spPintar();
}
function spPintar() {
  const el = document.getElementById('pfContent'), x = sv.pac && spAtual();
  if (!x || !el) return;
  svLer();
  const rol = document.querySelector('.sv-conv'), topo = rol && svConvTopo(rol);
  el.innerHTML = `<div class="sv sv-pac aberta${sv.conv ? ' lendo' : ''}"><div class="sv-ficha" data-keep-case>${svFicha(x)}</div>${svConvHtml(x)}</div>`;
  svConvVoltar(rol, topo);
}
function spTopo(x) {
  const outro = !x.l.contato && !x.l.pid && x.l.nome && x.l.nome.split(' ')[0].toUpperCase() !== String(sv.pac.p.name || '').split(' ')[0].toUpperCase();
  return `${outro ? `<div class="form-hint">Este WhatsApp está nas Conversas com o nome ${escapeHtml(x.l.nome)}.</div>` : ''}<div class="sv-bts">${svBtVer}</div>`;
}
// Anotações e mensagens do Follow-up, mais um resumo por dia do que se falou no WhatsApp (a conversa inteira está ao lado)
function spHist(x) {
  const dias = new Map();
  for (const m of x.c.msgs || []) { if (m.status === 'failed' || m.apagada || m.tipo === 'reaction') continue; const d = Follow.dia(m.em); dias.set(d, [...(dias.get(d) || []), m]); }
  const conv = [...dias.values()].map(ms => {
    const dele = ms.filter(m => m.de === 'paciente').pop(), n = ms.length;
    return { em: ms[n - 1].em, c: 'zap', f: dele ? `Última mensagem recebida: ${svUltima({ msgs: [dele] })}` : 'Só mensagens da clínica, sem resposta', a: `${n} ${n === 1 ? 'mensagem' : 'mensagens'} nesse dia` };
  });
  return [...(x.l.follow || []), ...conv].sort((a, b) => a.em - b.em);
}
async function spBaixar(wa) { await mktWaAtualizarConversa(wa).catch(() => {}); if (sv.pac?.wa === wa && !document.activeElement?.closest?.('.sv-ficha')) spPintar(); }
function spAgendar() { const p = sv.pac.p; return fluxoAbrirForm({ pid: p.id, nome: p.name, fone: sv.pac.fone }); }
async function spIr(pid) { state.fichaPacienteId = pid; state.fichaAba = 'follow'; await abrirFichaPaciente(pid); }
(() => {
  const e = document.createElement('style');
  e.textContent = `.sv-pac .sv-volta{display:none} .sv-pac .sv-ficha{position:static;max-height:none}
  .sv.sv-pac{grid-template-columns:minmax(0,1fr);max-width:none} .sv-pac .sv-bts{margin-bottom:8px}
  @media(min-width:1200px){.sv.sv-pac{grid-template-columns:minmax(0,6fr) minmax(0,5fr)} .sv-pac .sv-bts{display:none}}`;
  document.head.appendChild(e);
})();
