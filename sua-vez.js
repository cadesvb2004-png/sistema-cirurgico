// Aba "Follow-up" do Marketing (Dr. Cádes, 01/01/2027; antes "Sua vez", 28/12/2026): uma lista só, na ordem de responder e ligar, e a ficha para anotar a ligação e marcar a próxima ação.
// Quem entra, em que grupo e em que ordem: follow.js. Quem espera resposta: fases.js (vezDe). Quem grava a anotação e a ação é o servidor (followPedido, em api/whatsapp.js).
const SV_ACOES = { ligar: 'Ligar de novo', zap: 'Mandar WhatsApp', aval: 'Marcar avaliação', fim: 'Encerrar' };
const SV_MOTIVOS = ['Não tem interesse', 'Fez em outro lugar', 'Achou caro', 'Não consegue pagar', 'Nunca atende'];
const SV_QUAL = { excelente: ['Excelente', '#1b7a3d', '#fff'], bom: ['Bom', '#ffd43b', '#3d2f00'], ruim: ['Ruim', '#111', '#fff'] };
const sv = { pac: null, conv: false, sel: null, aberta: false, f: null, salvando: false }; // pac: a ficha está na aba Follow-up do cadastro do paciente (follow-paciente.js). aberta: no celular, a ficha fica no lugar da lista. conv: em tela sem espaço para três colunas, a conversa está por cima
// modelo: null = ainda não escolheu a mensagem, '' = ele escreve, id = uma das aprovadas na Meta (as mesmas do "Gravar tarefa", tfMods)
const svVazio = () => ({ canal: '', modelo: null, falou: '', acao: '', dia: '', hora: '09:00', outra: false, texto: '', motivo: '', meu: '', pago: '' });
const svTarefas = () => tfLista.filter(t => !t.visto && ['agendada', 'parada', 'falhou', 'lembrada'].includes(t.st)).sort((a, b) => a.em - b.em);
const SV_LEVE = 'O seu orçamento continua guardado aqui. Se um dia quiser tirar alguma dúvida, estou à disposição, sem compromisso.'; // sugestão para quem não quer contato, 2 dias depois. Só sai se ele mandar
const svFora = x => ['prox', 'nao'].includes(x.grupo); // não conta no número da aba
// Todo mundo da tela, já com o grupo. Lembrete de quem não é lead (ou não tem conversa) entra só com a tarefa
function svTodos() {
  if (!mkt.carregado) return [];
  const agora = Date.now(), tar = svTarefas(), usadas = new Set();
  const gente = mkt.leads.map(l => {
    const c = mktConvDe(l); if (!c) return null;
    const minhas = tar.filter(t => t.leadId ? t.leadId === l.id : !t.contato && t.wa === c.wa), g = Follow.followDe(l, c, agora, minhas);
    minhas.forEach(t => { if (g || t.id === l.acao?.id) usadas.add(t.id); });
    return g && { id: l.id, l, c, ...g, ver: mktVer(l) };
  }).filter(Boolean);
  const soltas = tar.filter(t => !usadas.has(t.id) && (!t.acao || t.contato)).map(t => ({ id: 't:' + t.id, t, grupo: Follow.dia(t.em) <= Follow.dia(agora) ? 'hoje' : 'prox', ordem: 0, desde: t.em }));
  const cor = x => x.ver ? MKT_CORES.indexOf(x.ver.calor.cor) : 9;
  return [...gente, ...soltas].sort((a, b) => a.ordem - b.ordem || (a.grupo === 'esp' ? cor(a) - cor(b) : 0) || a.desde - b.desde);
}
const svLista = () => svTodos().filter(x => !svFora(x)); // o número da aba
function svEspera(ms) {
  const min = Math.max(0, Math.round((Date.now() - ms) / 60000));
  return min < 60 ? `há ${min} min` : min < 24 * 60 ? `há ${Math.floor(min / 60)} h` : min < 48 * 60 ? 'há 1 dia' : `há ${Math.floor(min / 1440)} dias`;
}
function svUltima(c) {
  const m = (c?.msgs || []).filter(x => x.tipo !== 'reaction' && !x.apagada).pop();
  if (!m) return '';
  const t = m.texto || { image: 'Foto', audio: 'Áudio', video: 'Vídeo', document: 'Documento', sticker: 'Figurinha' }[m.midia?.tipo || m.tipo] || 'Arquivo';
  return `${m.de === 'clinica' ? 'Você: ' : ''}${t.replace(/\s+/g, ' ').slice(0, 160)}`;
}
// Por que está na lista: { txt, atraso }
function svPorque(x) {
  const falta = em => Follow.dia(Date.now()) - Follow.dia(em), hora = em => new Date(em).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
  const quando = (nome, em) => { const n = falta(em); return { txt: n > 0 ? `${nome}, atrasada desde ${tfQuando(em).split(',').slice(0, 2).join(',')}` : n === 0 ? `${nome} hoje às ${hora(em)}` : `${nome}: ${tfQuando(em)}`, atraso: n > 0 }; };
  if (x.g) {
    const g = x.g, n = falta(x.desde), p = Follow.PERIODOS[g.periodo], d = em => new Date(em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
    if (g.quer === 'mensagem') return { txt: `Prefere mensagem: espera você escrever, ${svEspera(g.em)}`, atraso: false };
    if (g.quer === 'nao') return { txt: g.leve ? `Mensagem leve enviada em ${d(g.leve)}` : `Não quer contato, disse ${n <= 0 ? 'hoje' : n === 1 ? 'ontem' : `há ${n} dias`}${Follow.levePronta(g) ? '. Mensagem leve pronta' : ''}`, atraso: false };
    if (!p) return { txt: `Aceitou a ligação, ainda não escolheu o horário, ${svEspera(g.em)}`, atraso: false };
    return { txt: n > 0 ? `Aceitou a ligação, atrasada desde ${d(x.desde)} ${p.nome}` : `Aceitou a ligação: ${n === 0 ? 'hoje' : n === -1 ? 'amanhã' : d(x.desde)} ${p.nome}, das ${p.de}h às ${p.ate}h`, atraso: n > 0 };
  }
  if (x.a) {
    if (x.a.saiu) return { txt: `Não respondeu ao WhatsApp de ${tfQuando(x.a.saiu)}${x.l.ligar?.quer === 'mensagem' ? '' : ': ligar'}`, atraso: false };
    if (x.a.parou) return { txt: 'WhatsApp não enviado: ' + x.a.parou, atraso: true };
    return quando(SV_ACOES[x.a.t], x.a.em);
  }
  if (x.t) return x.t.porque ? { txt: 'Mensagem não enviada: ' + x.t.porque, atraso: true } : quando(x.t.tipo === 'mensagem' ? 'Mensagem agendada' : x.t.acao ? SV_ACOES.ligar : 'Lembrete', x.t.em);
  return { txt: x.v ? `${x.v.motivo}, ${svEspera(x.v.desde)}` : `Falou por último ${svEspera(x.c.ultimaRecebidaEm || x.l.criadoEmMs || Date.now())}`, atraso: false };
}
const svNome = x => (x.l && (fluxoNomeCurto(x.l.nome) || x.l.fone)) || fluxoNomeCurto(x.t?.paciente) || (x.c || mktWa.convs.find(c => c.wa === x.t?.wa))?.nome || x.t?.nome || x.t?.wa || '';
function svEtqs(x) {
  if (!x.l) return '';
  const q = SV_QUAL[Fases.qualidadeDe(x.l, x.c)?.id];
  return `<span class="sv-etqs">${x.ver.fase === 'novo' ? '' : `<span class="sv-etq">${escapeHtml(Fases.nomeFase(x.ver.fase))}</span>`}${Fases.semOrcamento(x.l, x.c) ? '<span class="sv-etq">Sem orçamento</span>' : ''}${q ? `<span class="sv-etq" style="background:${q[1]};color:${q[2]}">${q[0]}</span>` : ''}${{ mensagem: '<span class="sv-etq">Prefere mensagem</span>', nao: '<span class="sv-etq">Não quer contato</span>' }[x.l.ligar?.quer === 'nao' ? x.g?.quer : x.l.ligar?.quer] || ''}</span>`;
}
const svTrat = x => { const p = x.l.perfil || {}; return ['mais', 'alguns'].includes(p.implante) ? mktEtqQuantos(p, x.c)[0] : MKT_ETQ[p.implante]?.[0] || ''; };
function svLinha(x) {
  const p = svPorque(x), nota = (x.l?.follow || []).filter(h => h.f).pop()?.f, baixo = x.l ? [svTrat(x), nota ? 'Última anotação: ' + nota : svUltima(x.c)].filter(Boolean).join(' · ') : x.t.texto || '';
  return `<button type="button" class="sv-item${x.id === sv.sel ? ' on' : ''}" data-id="${escapeHtml(x.id)}" onclick="svAbrir(this.dataset.id)"><b>${escapeHtml(svNome(x))}</b>${svEtqs(x)}
    <span class="sv-mot${p.atraso ? ' atraso' : ''}">${escapeHtml(p.txt)}</span><small>${escapeHtml(baixo)}</small></button>`;
}
function svHtml() {
  spSair();
  if (!mktWaChave() || !mktWa.status?.ok) return mktHtmlWaConfig();
  svLer();
  const todos = svTodos(), rol = document.querySelector('.sv-ficha')?.scrollTop || 0;
  if (!svAtual(todos)) { sv.sel = todos.find(x => !svFora(x))?.id || null; sv.f = svVazio(); sv.aberta = sv.conv = false; }
  sv.f = sv.f || svVazio();
  const conv = document.querySelector('.sv-conv'), topo = conv && svConvTopo(conv);
  queueMicrotask(() => { const f = document.querySelector('.sv-ficha'); if (f) f.scrollTop = rol; svConvVoltar(conv, topo); const t = document.getElementById('svResp'); if (t?.value) mktWaAutoAltura(t); }); // refazer a tela não mexe na rolagem da ficha
  const grupo = g => todos.filter(x => x.grupo === g.id), dep = grupo({ id: 'prox' }), nao = grupo({ id: 'nao' }), leves = nao.filter(x => Follow.levePronta(x.g)).length;
  const blocos = Follow.GRUPOS.filter(g => !['prox', 'nao'].includes(g.id)).map(g => { const a = grupo(g); return a.length ? `<div class="sv-tit">${g.nome} (${a.length})<span>${g.sub}</span></div>${a.map(svLinha).join('')}` : ''; }).join('');
  return `<div class="sv${sv.aberta ? ' aberta' : ''}${sv.conv ? ' lendo' : ''}"><div class="sv-lista">${blocos || '<div class="mkt-vazio">Ninguém para responder ou ligar agora.</div>'}
      ${dep.length ? `<details${mkt._svDep ? ' open' : ''} ontoggle="mkt._svDep=this.open"><summary class="sv-tit">Próximas ações (${dep.length})</summary>${dep.map(svLinha).join('')}</details>` : ''}
      ${nao.length ? `<details${mkt._svNao ?? leves > 0 ? ' open' : ''} ontoggle="mkt._svNao=this.open"><summary class="sv-tit">Não querem contato (${nao.length})${leves ? ` · mensagem pronta: ${leves}` : ''}</summary>${nao.map(svLinha).join('')}</details>` : ''}</div>
    <div class="sv-ficha" data-keep-case>${svFicha(svAtual(todos))}</div>${svConvHtml(svAtual(todos))}</div>`;
}
/* ---------- A conversa do WhatsApp ao lado da ficha (Dr. Cádes, 01/01/2027, 18h33), com a caixa para responder (18h52) ---------- */
// Usa o que já está baixado (mktWa.convs). Só olhar não marca como lida; responder marca
const svConvDe = x => x && (x.c || mktWa.convs.find(c => c.wa === x.t?.wa));
const svConvMsgs = (x, c) => mktWaHtmlMsgs(c, x.l, true) || '<div class="mkt-wa-sis">Nenhuma mensagem ainda.</div>';
function svConvHtml(x) {
  const c = svConvDe(x);
  if (!c) return '';
  return `<section class="sv-conv" data-keep-case data-wa="${escapeHtml(c.wa)}" aria-label="Conversa do WhatsApp"><div class="sv-conv-cab"><b>${escapeHtml(svNome(x))}</b><small>Conversa do WhatsApp</small><button type="button" onclick="svConvVer(false)" aria-label="Fechar a conversa">×</button></div><div class="sv-tar">${tfFaixa(c)}</div>
    <div class="mkt-wa-msgs" tabindex="0">${svConvMsgs(x, c)}</div><div class="sv-resp" data-aberta="${mktWaJanelaAberta(c) ? 1 : ''}">${svRespHtml(c)}</div></section>`;
}
// Nas 24 horas: escreve aqui mesmo. Depois delas a Meta só aceita as mensagens aprovadas, e a caixa dá lugar ao atalho para elas
function svRespHtml(c) {
  if (!mktWaJanelaAberta(c)) return c.bloqueado ? '<span>Contato bloqueado.</span>' : `<span>Passaram 24 horas da última mensagem da pessoa. Agora só dá para mandar por "Mandar WhatsApp agora".</span><button type="button" onclick="svIrAgora()" style="${PF_BTN_PRI}">Escolher mensagem</button>`;
  return `<div class="mkt-wa-caixa"><textarea id="svResp" data-frase data-corrige lang="pt-BR" spellcheck="true" autocorrect="on" autocapitalize="sentences" rows="1" placeholder="Digite uma mensagem" aria-label="Mensagem para enviar" data-wa="${escapeHtml(c.wa)}"
    onfocus="mktWaAquecer()" oninput="svRasc[this.dataset.wa]=this.value;mktWaAutoAltura(this)" onkeydown="if(event.key==='Enter'&&!event.shiftKey&&!matchMedia('(pointer:coarse)').matches){event.preventDefault();svResponder();}">${escapeHtml(svRasc[c.wa] || '')}</textarea></div>
    <button type="button" class="mkt-wa-icbtn mkt-wa-enviar" onclick="svResponder()" title="Enviar" aria-label="Enviar">${MKT_WA_IC.enviar}</button>`;
}
const svRasc = {}; // o que ele começou a escrever para cada pessoa
function svIrAgora() { svConvVer(false); if (!svJa()) svAgora(); document.querySelector('.sv-agora')?.scrollIntoView({ block: 'center' }); }
// Igual à resposta nas Conversas (mktWaEnviarTexto): aparece na hora e vai sendo enviada por trás
async function svResponder() {
  const x = svAtual(), t = document.getElementById('svResp'), c = svConvDe(x);
  if (!c || !t || t.dataset.wa !== c.wa) return;
  const l = x.l?.contato ? null : x.l || mkt.leads.find(y => y.id === c.leadId);
  window.Corretor?.conhecer([c.nome, l?.nome]); window.Corretor?.terminar(t);
  const texto = t.value.trim();
  if (!texto) return;
  const p = { id: 'tmp_' + Date.now() + Math.random().toString(36).slice(2, 6), wa: c.wa, de: 'clinica', em: Date.now(), tipo: 'text', texto, status: 'enviando' };
  mktWa.pendentes.push(p); sv.fixo = x.id;
  mktSomEnviado(); mktHaptico();
  t.value = ''; delete svRasc[c.wa]; mktWaAutoAltura(t); t.focus();
  svConvAtualizar(true); mktWaMarcarLida(c);
  try {
    const j = await mktWaEnviar({ para: c.wa, texto, leadId: l?.id, nome: c.nome });
    p.realId = j.id; p.status = 'sent';
    if (l) mktAoResponder(l, 'Respondido pelo Follow-up');
  } catch (e) { p.status = 'erro'; p.erro = e.message; toast('Não enviou: ' + e.message, 'danger'); }
  svConvAtualizar();
  await mktWaAtualizarConversa(c.wa);
}
const svConvTopo = el => { const b = el.querySelector('.mkt-wa-msgs'); return b.scrollHeight - b.scrollTop - b.clientHeight < 60 ? null : b.scrollTop; }; // null: está no fim
// Tela refeita: na mesma conversa, fica onde ele estava lendo. Em outra, abre na última mensagem
function svConvVoltar(antes, topo) {
  const el = document.querySelector('.sv-conv');
  if (!el) return;
  const mesma = antes && antes !== el && antes.dataset.wa === el.dataset.wa;
  const b = el.querySelector('.mkt-wa-msgs');
  b.scrollTop = mesma && topo !== null ? topo : b.scrollHeight;
}
const svOuvindo = () => [...document.querySelectorAll('.sv-conv audio')].some(a => !a.paused); // ouvindo um áudio, a tela não se refaz sozinha
// Chegou mensagem: muda só os balões, sem tocar no que ele está escrevendo na ficha
function svConvAtualizar(fim) {
  const el = document.querySelector('.sv-conv'), x = el && svAtual(), c = svConvDe(x);
  if (!c || c.wa !== el.dataset.wa || !fim && svOuvindo()) return;
  const b = el.querySelector('.mkt-wa-msgs'), topo = fim ? null : svConvTopo(el), pe = el.querySelector('.sv-resp'), ab = mktWaJanelaAberta(c) ? '1' : '';
  if (pe.dataset.aberta !== ab) { pe.dataset.aberta = ab; pe.innerHTML = svRespHtml(c); } // escreveu agora ou o prazo acabou
  b.innerHTML = svConvMsgs(x, c); b.scrollTop = topo === null ? b.scrollHeight : topo;
}
function svConvVer(sim) {
  sv.conv = sim;
  document.querySelector('.sv')?.classList.toggle('lendo', sim);
  const b = document.querySelector('.sv-conv .mkt-wa-msgs'); if (sim && b) b.scrollTop = b.scrollHeight;
}
/* ---------- Ficha ---------- */
// O último valor que saiu para ele: à vista e entrada como estão na mensagem; no cartão, só a maior quantidade de parcelas
function svValor(x) {
  const { l, c } = x, tem = m => c.noite?.nova ? m.noite === 'pfsimulacao' && /R\$/.test(m.texto || '') : /R\$/.test(m.texto || '') && [...m.texto.matchAll(/R\$\s?([\d.]+)/g)].some(v => Number(v[1].replace(/\./g, '')) > 120);
  const m = (c.msgs || []).filter(y => y.de === 'clinica' && y.status !== 'failed' && !y.apagada && tem(y)).pop();
  const linhas = (m?.texto || '').split('\n').map(y => y.trim()).filter(y => /R\$/.test(y)), parc = linhas.filter(y => /^\d+x de/.test(y));
  const txt = (parc.length > 2 ? ['Cartão: ' + parc.pop()] : linhas).join(' · ').slice(0, 180), orc = l.orcEnviadoEm || l.orcAvulso?.enviado && l.orcAvulso.em;
  return txt || (orc ? 'Orçamento da clínica enviado em ' + new Date(orc).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : 'Ainda não recebeu');
}
function svDados(x) {
  const { l, c } = x, p = l.perfil || {}, d = Fases.disse(l, c), paga = p.pagamento || (['pix', 'cartao'].includes(d.paga) ? d.paga : '');
  const nome = { limpo: 'nome limpo', avalista: 'tem avalista', semavalista: 'sem avalista', restricao: 'com restrição' }[d.nome], ate = Fases.gratisAte(c);
  return [['Tratamento', svTrat(x) || 'Ainda não disse'], ['Valor que recebeu', svValor(x)],
    ['Prazo', { logo: 'O quanto antes', ummes: 'Dentro de 1 mês', pesquisa: 'Só pesquisando' }[p.prazo] || 'Ainda não disse'],
    ['Pagamento', [MKT_ETQ[paga]?.[0], nome].filter(Boolean).join(', ') || 'Ainda não disse'],
    ['Exame', l.temExame || ['pan', 'tomo'].includes(p.exame) ? 'Já tem' : p.exame ? 'Não tem' : 'Ainda não disse'],
    ['WhatsApp', ate > Date.now() ? 'Grátis até ' + tfQuando(ate) : 'Prazo grátis acabou']];
}
const svBt = (fn, txt, on) => `<button type="button" class="sv-op${on ? ' on' : ''}" aria-pressed="${!!on}" onclick="${fn}">${txt}</button>`;
const svBtVer = `<button type="button" class="sv-ver" onclick="svConvVer(true)" style="${PF_BTN_SEC}">Ver conversa aqui</button>`; // só onde não cabem três colunas
// A escolha da mensagem: a mesma em "Agora" e em "Próxima ação", nunca nos dois ao mesmo tempo
function svMsg(x) {
  const f = sv.f;
  return `<div class="sv-rot">Qual mensagem</div><div class="sv-mods">${svModelos(x)}</div>
    ${f.modelo === '' ? `<label class="sv-rot" for="svTexto">Mensagem</label><textarea class="form-input" id="svTexto" rows="2" maxlength="500" autocapitalize="sentences" placeholder="Ex.: conseguiu ver o melhor dia para a sua avaliação?" oninput="svPrevia()">${escapeHtml(f.texto)}</textarea>` : ''}
    ${f.modelo !== null ? `<div class="sv-rot">Como vai chegar</div><div class="tf-previa"><span id="svPrevia">${escapeHtml(svTextoFinal(x))}</span>${svModelo() ? `<span class="tf-bts">${svModelo().botoes.map(b => `<i>${escapeHtml(b)}</i>`).join('')}</span>` : ''}</div>` : ''}`;
}
function svFicha(x) {
  if (!x) return '<div class="form-hint">Toque em uma pessoa da lista para abrir a ficha.</div>';
  const volta = '<button type="button" class="sv-volta" onclick="svVoltar()">‹ Voltar para a lista</button>', p = svPorque(x), f = sv.f;
  if (!x.l) return `${volta}<div class="sv-nome">${escapeHtml(svNome(x))}</div><div class="sv-rec"><b>${escapeHtml(p.txt)}</b><br>${escapeHtml(x.t.texto || '')}</div>
    <div class="sv-bts" style="margin-top:12px;"><button type="button" data-wa="${escapeHtml(x.t.wa)}" onclick="svConversa(this.dataset.wa)" style="${PF_BTN_PRI}">Abrir conversa</button>${svConvDe(x) ? svBtVer : ''}${x.t.contato ? `<button type="button" data-pid="${escapeHtml(x.t.contato)}" onclick="spIr(this.dataset.pid)" style="${PF_BTN_SEC}">Abrir cadastro</button>` : ''}${x.t.st === 'agendada' ? '' : `<button type="button" onclick="svFeito(this)" style="${PF_BTN_SEC}">Feito</button>`}</div>`;
  const num = mktNumeroWa(x.l.fone || x.c.wa), dias = [...(svHoraHoje() ? [[0, 'Hoje']] : []), [1, 'Amanhã'], [3, '3 dias'], [7, '1 semana']].map(([n, t]) => [fluxoSomaDias(fluxoHoje(), n), t]);
  const hist = (sv.pac ? spHist(x) : x.l.follow || []).slice().reverse();
  return `${sv.pac ? spTopo(x) : `${volta}
    <div class="sv-cab"><div><div class="sv-nome">${escapeHtml(x.l.nome || x.c.nome || '')}</div>${svEtqs(x)}<div class="sv-fone">${escapeHtml(x.l.fone || x.c.fone || x.c.wa)}</div></div>
      <div class="sv-bts">${svBtVer}<button type="button" onclick="mktIrConversa('${x.l.id}')" style="${PF_BTN_SEC}">Abrir conversa</button>
      ${x.v || ['sim', 'mensagem'].includes(x.g?.quer) || x.t && x.t.st !== 'agendada' ? `<button type="button" onclick="svFeito(this)" style="${PF_BTN_SEC}" title="Sai daqui sem anotar nada e só volta se acontecer algo novo">Feito</button>` : ''}</div></div>
    <div class="sv-rec"><b>${escapeHtml(p.txt)}</b><br>${escapeHtml(x.a?.texto ? 'Mensagem: ' + x.a.texto : x.t ? x.t.texto : 'Última mensagem: ' + (svUltima(x.c) || 'nenhuma'))}</div>`}
    <div class="sv-tar so-ficha">${tfFaixa(x.c)}</div>
    <div class="sv-rot">Agora</div><div class="sv-ops">${num ? `<a class="sv-op" href="tel:+${num}" onclick="svMuda({canal:'lig'})">Ligar agora</a>` : ''}${svBt('svAgora()', 'Mandar WhatsApp agora', svJa())}</div>
    ${svJa() ? `<div class="sv-agora">${svMsg(x)}${svAviso(x)}<button type="button" id="svEnviar" onclick="svSalvar(true)" style="${PF_BTN_PRI}width:100%;min-height:48px;margin-top:14px;">Enviar agora</button></div>` : ''}
    ${sv.pac ? '' : `<div class="sv-dados">${svDados(x).map(([a, b]) => `<div><small>${a}</small>${escapeHtml(b)}</div>`).join('')}</div>`}
    <label class="sv-rot" for="svFalou">O que ele falou</label>
    <div class="sv-ops curtas sv-canal">${[['lig', 'Por ligação'], ['zap', 'Por WhatsApp']].map(([k, t]) => svBt(`svMuda({canal:'${k}'})`, t, svCanal(x) === k)).join('')}</div>
    <div class="od-ditado" id="svDitado"><textarea class="form-input" id="svFalou" rows="3" maxlength="1500" autocapitalize="sentences" placeholder="Ex.: está sem tempo nesta semana">${escapeHtml(f.falou)}</textarea>
      <button type="button" class="od-mic" id="svMicBt" onclick="svMic()" title="Ditar" aria-label="Ditar">${odMic}</button></div>
    <div class="form-hint" id="svVozTxt"></div>
    <div class="sv-ops curtas">${['Não atendeu', 'Está sem tempo', 'Vai pensar'].map(t => svBt(`svRapido('${t}')`, t)).join('')}</div>
    <div class="sv-rot">Próxima ação, para outro momento</div><div class="sv-ops">${Object.entries(sv.pac ? SP_ACOES : SV_ACOES).map(([k, t]) => svBt(k === 'aval' ? 'svAvaliar()' : `svAcao('${k}')`, t, f.acao === k && !svJa())).join('')}</div>
    ${['ligar', 'zap'].includes(f.acao) && !svJa() ? `<div class="sv-rot">Quando</div><div class="sv-ops">${dias.map(([d, t]) => svBt(`svDiaDe('${d}')`, t, !f.outra && f.dia === d)).join('')}${svBt('svMuda({outra:true})', 'Outra data', f.outra)}</div>
      <div class="sv-dh">${f.outra ? `<input type="date" class="form-input" id="svDia" aria-label="Dia" min="${fluxoHoje()}" value="${f.dia}" onchange="svMuda({pago:''})">` : ''}<input type="time" class="form-input" id="svHora" aria-label="Hora" value="${f.hora}" onchange="svMuda({pago:''})"></div>` : ''}
    ${f.acao === 'zap' && !svJa() ? svMsg(x) : ''}
    ${f.acao === 'fim' ? `<label class="sv-rot" for="svMotivo">Motivo</label><select class="form-select" id="svMotivo" onchange="svMuda()"><option value="">Escolha</option>${SV_MOTIVOS.map(t => `<option ${f.motivo === t ? 'selected' : ''}>${t}</option>`).join('')}<option value="outro" ${f.motivo === 'outro' ? 'selected' : ''}>Escrever o meu motivo</option></select>
      ${f.motivo === 'outro' ? `<label class="sv-rot" for="svMeu">Meu motivo</label><input class="form-input" id="svMeu" maxlength="120" autocomplete="off" placeholder="Ex.: vai se mudar de cidade" value="${escapeHtml(f.meu)}">` : ''}` : ''}
    ${svJa() ? '' : svAviso(x)}
    <button type="button" id="svSalvar" onclick="svSalvar()" style="${PF_BTN_PRI}width:100%;min-height:48px;margin-top:14px;">${!f.acao || svJa() ? 'Salvar no histórico' : f.acao === 'zap' ? 'Agendar mensagem' : 'Salvar'}</button>
    <div class="sv-rot">Histórico</div>${hist.map(h => `<div class="sv-hist"><small>${tfQuando(h.em)}${h.c ? h.c === 'zap' ? ' · WhatsApp' : ' · Ligação' : ''}</small>${[h.f && escapeHtml(h.f), h.a && `<b>${escapeHtml(h.a)}</b>`].filter(Boolean).join('<br>')}</div>`).join('') || '<div class="form-hint">Nada anotado ainda.</div>'}`;
}
const svCanal = x => sv.f.canal || (x.l.ligar?.quer === 'mensagem' ? 'zap' : 'lig');
const svModelo = () => sv.f.modelo && tfMods?.modelos.find(m => m.id === sv.f.modelo && m.ok);
// "Hoje" já vem com a próxima meia hora cheia, a pelo menos 15 minutos daqui. '' depois das 23h
function svHoraHoje() { const t = new Date(Math.ceil((Date.now() + 15 * 60000) / 1800000) * 1800000), d = new Date(t - 3 * 3600000).toISOString(); return d.slice(0, 10) === fluxoHoje() ? d.slice(11, 16) : ''; }
function svDiaDe(d) { svLer(); const hoje = d === fluxoHoje(), passou = !(Date.parse(`${d}T${sv.f.hora || '00:00'}:00-03:00`) > Date.now()); svMuda({ dia: d, outra: false, pago: '', ...(hoje && passou ? { hora: svHoraHoje() } : {}) }); }
function svAgora() { if (svJa()) return svMuda({ acao: '', dia: '', pago: '' }); svMuda({ acao: 'zap', dia: 'agora', outra: false, pago: '' }); svLerModelos(); }
function svAcao(k) { svMuda({ acao: k, pago: '', ...(sv.f.dia === 'agora' ? { dia: '' } : {}) }); if (k === 'zap') svLerModelos(); }
function svModelos(x) {
  const op = (id, tit, sub) => `<label class="tf-mod"><input type="radio" name="svMod" ${sv.f.modelo === id ? 'checked' : ''} onchange="svMuda({modelo:'${id}'})"><span><b>${tit}</b>${sub}</span></label>`;
  const ja = m => { const y = (x.c.msgs || []).filter(z => z.de === 'clinica' && z.status !== 'failed' && (z.modelo === m.nome || z.texto === m.texto)).pop(); return y ? `<small>Já enviada em ${tfQuando(y.em)}</small>` : ''; };
  return op('', 'Escrever a mensagem', 'Você escreve ou muda o texto.') + (tfMods?.modelos || []).filter(m => m.ok).map(m => op(escapeHtml(m.id), escapeHtml(m.titulo), escapeHtml(m.texto.replace(/^[^\n]*Aqui é[^\n]*\n/, '')) + ja(m))).join('')
    + (!tfMods ? '<div class="form-hint">Vendo as mensagens aprovadas na Meta...</div>' : tfMods.erro ? '<div class="form-hint">Não consegui ver as mensagens aprovadas na Meta agora. <button type="button" class="sv-de-novo" onclick="tfMods=null;svMuda();svLerModelos()">Tentar de novo</button></div>' : '');
}
// A situação na Meta é lida uma vez ao abrir "Mandar WhatsApp" e relida depois de 10 minutos
async function svLerModelos() {
  if (sv.lendoMods || tfMods && !tfMods.erro && Date.now() - (sv.modsEm || 0) < 600000) return;
  sv.lendoMods = true;
  try { tfMods = await tfPedir({ modelos: true }); sv.modsEm = Date.now(); } catch (e) { console.error('modelos', e); tfMods = tfMods || { erro: true, modelos: [] }; }
  sv.lendoMods = false;
  if (document.querySelector('.sv-mods')) { const a = document.activeElement?.id; if (a !== 'svTexto' && a !== 'svFalou' && a !== 'odTexto') svMuda(); else { const x = svAtual(), e = document.querySelector('.sv-mods'); if (x) e.innerHTML = svModelos(x); } }
}
const svJa = () => sv.f.acao === 'zap' && sv.f.dia === 'agora' && !sv.f.outra; // sai assim que ele salvar
const svQuando = () => svJa() ? Date.now() : sv.f.dia && sv.f.dia !== 'agora' && sv.f.hora ? Date.parse(`${sv.f.dia}T${sv.f.hora}:00-03:00`) : NaN;
const svPaga = x => sv.f.acao === 'zap' && tfVia(x.c, svQuando()) === 'paga';
// O texto inteiro que sai: é o mesmo do "Gravar tarefa" (lib/tarefa.js)
const svTextoFinal = x => svModelo()?.texto || `Oi, ${tfPrimeiro(x.l.nome || x.c.nome) || 'tudo bem'}! Aqui é do atendimento de implantes dentários\n${sv.f.texto.replace(/\s+/g, ' ').trim() || '...'}\nÉ só responder por aqui que a gente continua o seu atendimento`;
function svAviso(x) {
  const f = sv.f, q = svQuando();
  if (f.acao === 'fim') return '<div class="sv-av">Vai para Perdido e Arquivadas, e não recebe mais mensagens.</div>';
  if (!q || !['ligar', 'zap'].includes(f.acao)) return '';
  if (f.acao === 'ligar') return `<div class="sv-av">Volta para a lista em ${tfQuando(q)}, com aviso no seu celular.</div>`;
  if (!svPaga(x)) return `<div class="sv-av ok"><b>GRÁTIS.</b> ${svJa() ? 'Sai assim que você tocar em "Enviar agora".' : `Sai sozinha em ${tfQuando(q)}, se ele não escrever antes.`}</div>`;
  const op = (v, t) => `<label><input type="radio" name="svPago" value="${v}" ${f.pago === v ? 'checked' : ''}> ${t}</label>`;
  return `<div class="sv-av pg"><b>SERÁ COBRADA, ${TF_CUSTO}.</b> ${svJa() ? 'O prazo grátis dessa pessoa já acabou.' : 'Nesse dia o prazo grátis dessa pessoa já terá acabado.'}${op('sim', 'Pode enviar')}${svJa() ? '' : op('nao', 'Não pagar, só me avise no dia')}</div>`;
}
/* ---------- Toques ---------- */
const svAtual = todos => sv.pac ? spAtual() : (todos || svTodos()).find(x => x.id === sv.sel) || svFixo();
// Respondeu à pessoa e ela saiu da lista: a ficha e a conversa continuam abertas até ele escolher outra
function svFixo() {
  const l = sv.sel && sv.fixo === sv.sel && mkt.leads.find(y => y.id === sv.sel), c = l && mktConvDe(l);
  return c ? { id: l.id, l, c, ver: mktVer(l), desde: 0 } : undefined;
}
// O que está escrito na tela vai para sv.f antes de refazer: nada se perde quando a lista se atualiza sozinha
function svLer() {
  if (!sv.f || !document.getElementById('svDitado')) return;
  for (const [id, k] of [['svTexto', 'texto'], ['svDia', 'dia'], ['svHora', 'hora'], ['svMotivo', 'motivo'], ['svMeu', 'meu']]) { const e = document.getElementById(id); if (e) sv.f[k] = e.value; }
  sv.f.falou = document.querySelector('#svDitado textarea').value;
  sv.f.pago = document.querySelector('input[name="svPago"]:checked')?.value || '';
}
function svPintar() { if (sv.pac) return spPintar(); const c = document.getElementById('mktCorpo'); if (c && mktAtivo() && mkt.aba === 'vez') c.innerHTML = svHtml(); }
function svMuda(x = {}) {
  svCalar(); svLer(); Object.assign(sv.f, x);
  const pediu = document.getElementById('svMotivo')?.value === 'outro' && !document.getElementById('svMeu');
  // svLer leria de novo o que está na tela: pinta só a ficha, já com a escolha
  const el = document.querySelector('.sv-ficha'), rol = el.scrollTop; el.innerHTML = svFicha(svAtual()); el.scrollTop = rol;
  if (pediu) document.getElementById('svMeu')?.focus();
}
function svPrevia() { svLer(); const x = svAtual(), e = document.getElementById('svPrevia'); if (x && e) e.textContent = svTextoFinal(x); }
function svRapido(t) { svCalar(); document.getElementById('svFalou').value = t; }
function svAbrir(id) {
  svCalar(); sv.conv = false;
  if (sv.sel !== id) { svLer(); sv.sel = id; sv.fixo = null; sv.f = svVazio(); if (Follow.levePronta(svAtual()?.g)) { Object.assign(sv.f, { acao: 'zap', dia: 'agora', modelo: '', texto: SV_LEVE }); svLerModelos(); } const d = document.getElementById('svDitado'); if (d) d.removeAttribute('id'); }
  if (!sv.aberta) sv.rol = document.scrollingElement.scrollTop;
  sv.aberta = true; svPintar();
  const f = document.querySelector('.sv-ficha'); if (f) { f.scrollTop = 0; if (innerWidth <= 800) document.querySelector('.sv').scrollIntoView(); }
}
function svVoltar() { svCalar(); sv.aberta = false; svPintar(); document.scrollingElement.scrollTop = sv.rol || 0; }
function svConversa(wa) {
  mkt.aba = 'conversas'; mktWa.aberta = null;
  mktRender();
  if (mktWa.convs.some(c => c.wa === wa)) mktWaAbrir(wa);
}
// O microfone do orçamento ditado procura os campos pelos ids dele: esta tela só os empresta enquanto ouve
function svMic() {
  if (odVoz) return svCalar();
  const ids = [['svFalou', 'odTexto'], ['svMicBt', 'odMicBt'], ['svVozTxt', 'odVozTxt']];
  if (document.getElementById('odTexto')) return toast('Feche a outra janela de ditado primeiro', 'warning');
  ids.forEach(([a, b]) => { const e = document.getElementById(a); if (e) e.id = b; });
  odVozLigar();
  if (!odVoz) svCalar();
}
function svCalar() {
  const d = document.getElementById('svDitado');
  if (!d?.querySelector('#odTexto')) return;
  odVozParar();
  for (const [a, b] of [['svFalou', 'odTexto'], ['svMicBt', 'odMicBt'], ['svVozTxt', 'odVozTxt']]) { const e = document.getElementById(b); if (e) e.id = a; }
}
// Depois de salvar: a próxima pessoa da lista (no celular, volta para a lista)
function svProxima() { svCalar(); if (sv.pac) { sv.f = svVazio(); document.getElementById('svDitado')?.removeAttribute('id'); return spPintar(); } document.getElementById('svDitado')?.removeAttribute('id'); sv.sel = null; sv.f = svVazio(); sv.aberta = sv.conv = false; if (mktAtivo() && mkt.aba === 'vez') { mktRender(); if (innerWidth <= 800) document.scrollingElement.scrollTop = sv.rol || 0; } }
async function svPedir(follow) {
  if (!mktWaChave()) await mktWaChaveDoBanco();
  const r = await fetch(MKT_WA_API, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-sistema-chave': mktWaChave() }, body: JSON.stringify({ follow }) }), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || `Erro ${r.status}`);
  return j;
}
const svDono = x => x.l.contato ? { contato: x.l.contato, paciente: x.l.nome } : { leadId: x.l.id };
const svRefazer = () => sv.pac ? spPintar() : mktRender();
function svTrocarLead(l) { if (sv.pac?.contato) { sv.pac.contato = spContato(l); return; } const i = mkt.leads.findIndex(x => x.id === l.id); if (i >= 0) mkt.leads[i] = l; }
// Só anota o que ele falou: continua na mesma pessoa, e ela não muda de lugar na lista
async function svNota(x) {
  sv.salvando = true;
  try {
    const { lead } = await SaveOverlay.durante('Salvando...', () => svPedir({ ...svDono(x), wa: x.c.wa, falou: sv.f.falou, canal: svCanal(x), acao: 'nota' }));
    svTrocarLead(lead); sv.f.falou = ''; document.querySelector('#svDitado textarea').value = '';
    toast('Anotado no histórico'); svRefazer();
  } catch (e) { toast('Não salvou: ' + e.message, 'danger'); }
  finally { sv.salvando = false; }
}
// agora: o botão "Enviar agora". O de baixo nunca envia o que está aberto em "Agora", só anota
async function svSalvar(agora) {
  svCalar(); svLer();
  const x = svAtual(), f = sv.f, q = svQuando(), falta = t => toast(t, 'warning');
  if (!x?.l || sv.salvando) return;
  const nota = !f.acao || svJa() && !agora;
  if (nota && !f.falou.trim()) return falta('Escreva o que ele falou ou escolha a próxima ação');
  if (nota) return svNota(x);
  if (f.acao === 'zap' && f.modelo === null) return falta('Escolha a mensagem');
  if (f.acao !== 'fim' && !q) return falta('Escolha o dia e a hora');
  if (f.acao !== 'fim' && !svJa() && q <= Date.now()) return falta('Escolha um dia e uma hora que ainda não passaram');
  if (f.acao === 'zap' && !svModelo() && !f.texto.trim()) return falta('Escreva a mensagem');
  const paga = svPaga(x);
  if (paga && !f.pago) { if (!document.querySelector('input[name="svPago"]')) svMuda(); return falta('Escolha se a mensagem cobrada pode ser enviada'); }
  const motivo = f.motivo === 'outro' ? f.meu.trim() : f.motivo;
  if (f.acao === 'fim' && !motivo) return falta(f.motivo === 'outro' ? 'Escreva o motivo' : 'Escolha o motivo');
  sv.salvando = true;
  try {
    const { lead } = await SaveOverlay.durante('Salvando...', () => svPedir({ ...svDono(x), wa: x.c.wa, falou: f.falou, canal: svCanal(x), acao: f.acao, modelo: svModelo()?.id, em: q || undefined, agora: svJa() || undefined, texto: f.texto, nome: tfPrimeiro(x.l.nome || x.c.nome), pago: paga ? f.pago === 'sim' : undefined, motivo }));
    svTrocarLead(lead); await tfCarregar();
    toast(`${svNome(x)}: ${lead.follow.slice(-1)[0].a}`);
    // Enviou agora: continua na mesma pessoa, para anotar ou marcar a próxima ação
    if (agora) { sv.fixo = x.id; sv.f = svVazio(); document.getElementById('svDitado')?.removeAttribute('id'); svRefazer(); } else svProxima();
    if (agora && sv.pac) spBaixar(x.c.wa);
  } catch (e) { toast('Não salvou: ' + e.message, 'danger'); }
  finally { sv.salvando = false; }
}
// Abre a janela de agendamento da agenda aqui mesmo. A anotação é guardada junto com o agendamento (svAgendado, chamado por mktVincularAgendamento)
async function svAvaliar() {
  svCalar(); svLer();
  const x = svAtual();
  if (!x?.l) return;
  if (sv.pac) return spAgendar();
  try { await mktAgendar(x.l.id); } catch (e) { return toast('Não abriu a agenda: ' + e.message, 'danger'); }
  if (window._mktLeadAgendar) window._mktLeadAgendar.follow = true;
}
function svAgendado(l, a) {
  if (sv.sel === l.id) svLer();
  const id = l.acao?.id;
  (l.follow = l.follow || []).push({ em: Date.now(), f: sv.sel === l.id ? sv.f.falou.trim() : '', ...(sv.sel === l.id && sv.f.falou.trim() ? { c: svCanal({ l }) } : {}), a: `Avaliação marcada para ${formatDate(a.data)}${a.hora ? ' ' + a.hora : ''}` });
  delete l.acao; l.vezEm = Date.now();
  if (l.retorno?.tarefa === id) delete l.retorno;
  return async () => { // depois de gravar o lead: a ação antiga sai da fila
    const t = id && tfLista.find(y => y.id === id);
    if (t) await tfPedir(t.st === 'agendada' ? { cancelar: id } : { visto: id }).catch(e => console.error('follow', e));
    await tfCarregar(); svProxima();
  };
}
// O sistema também grava neste lead (mensagens que chegam): parte sempre do que está no banco
async function svFeito(b) {
  const x = svAtual();
  if (!x || b.disabled) return;
  b.disabled = true;
  try {
    if (x.t && x.t.st !== 'agendada') await tfPedir({ visto: x.t.id });
    if (x.l && (x.v || x.g)) {
      const d = (await supaFetch(`/images?select=data&key=eq.${encodeURIComponent('lead:' + x.l.id)}&limit=1`))?.[0]?.data, l = typeof d === 'string' ? JSON.parse(d) : d;
      if (!l) throw new Error('lead não encontrado');
      l.vezEm = Date.now();
      await MktDB.salvar(l);
    }
    await tfCarregar();
    toast('Feito. Só volta se acontecer algo novo');
  } catch (e) { b.disabled = false; toast('Não salvou: ' + e.message, 'danger'); return; }
  svProxima();
}
(() => {
  const e = document.createElement('style');
  e.textContent = `.sv{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:16px;align-items:start;max-width:1400px;font-family:var(--sans);color:var(--text)}
  .sv-tit{font-size:15px;font-weight:700;margin:18px 0 8px;display:flex;justify-content:space-between;gap:8px;align-items:baseline} .sv-tit:first-child{margin-top:0} .sv-tit span{font-size:12px;font-weight:500;color:var(--text-dim);text-align:right} .sv-lista summary{display:list-item;cursor:pointer;padding:10px 0}
  .sv-item{display:block;width:100%;text-align:left;background:var(--bg-card);border:1px solid var(--border);border-radius:10px;padding:11px 14px;margin-bottom:7px;cursor:pointer;font-family:var(--sans);color:var(--text)} .sv-item.on{border-color:var(--champagne);box-shadow:0 0 0 1px var(--champagne)}
  .sv-item b{display:block;font-size:16px;font-weight:600} .sv-item small{display:block;font-size:13px;color:var(--text-dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap} .sv-mot{display:block;font-size:14px;font-weight:600} .sv-mot.atraso{color:var(--danger)}
  .sv-etqs{display:flex;flex-wrap:wrap;gap:5px;margin:3px 0} .sv-etq{font-size:12px;line-height:1.3;font-weight:600;border-radius:10px;padding:2px 9px;background:var(--bg-input);color:var(--text-dim)}
  .sv-ficha{background:var(--bg-card);border:1px solid var(--border);border-radius:12px;padding:16px 18px;position:sticky;top:12px;max-height:calc(100vh - 24px);overflow-y:auto} .sv-nome{font-size:22px;font-weight:700;line-height:1.2} .sv-fone{font-size:19px;font-weight:600}
  .sv-cab{display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between} .sv-cab>div:first-child{flex:1 1 220px;min-width:0} .sv-bts{display:flex;gap:6px;flex-wrap:wrap;align-items:flex-start} .sv-bts>*{min-height:44px;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;text-decoration:none}
  .sv-rec{background:var(--bg-input);border-radius:8px;padding:9px 12px;margin-top:12px;font-size:14px;overflow-wrap:anywhere} .sv-dados{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 18px;margin:12px 0;padding:12px 0;border:solid var(--border);border-width:1px 0;font-size:14px;font-weight:600} .sv-dados small{display:block;font-size:12px;font-weight:500;color:var(--text-dim)}
  .sv-rot{display:block;font-size:14px;font-weight:700;margin:14px 0 6px} .sv-ops{display:flex;flex-wrap:wrap;gap:7px} .sv-op{flex:1 1 auto;min-height:44px;padding:8px 12px;border:1px solid var(--border-strong);border-radius:8px;background:transparent;color:var(--text);font-family:var(--sans);font-size:14px;font-weight:600;cursor:pointer} .sv-op.on{background:var(--text);border-color:var(--text);color:var(--bg-card)}
  .sv-ops.curtas{margin-top:7px} .curtas .sv-op{flex:0 0 auto;border-radius:22px;font-size:13px;font-weight:500} .sv-dh{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px} .sv-previa{white-space:pre-line;font-size:13px;color:var(--text-dim);border-left:3px solid var(--border-strong);padding-left:10px;margin-top:8px;overflow-wrap:anywhere}
  a.sv-op{display:inline-flex;align-items:center;justify-content:center;text-decoration:none;box-sizing:border-box} .sv-agora{margin-top:8px;padding:2px 14px 14px;border:1px solid var(--champagne);border-radius:10px}
  .so-ficha{margin-top:10px} .so-ficha .tf-linha{border:1px solid #bcd7f0;border-radius:8px;margin-bottom:6px;flex-wrap:wrap;padding:8px 12px} .so-ficha .tf-linha>div{flex:1 1 200px} .sv-tar{flex:0 0 auto} .sv-tar .tf-linha button{min-height:44px}
  .sv-canal{margin:0 0 8px!important} .sv-mods .tf-mod{min-height:44px;box-sizing:border-box} .sv-mods small{display:block;font-size:12px;color:var(--text-dim)} .sv-de-novo{border:0;background:none;color:inherit;font:inherit;text-decoration:underline;cursor:pointer;min-height:44px}
  .sv-av{border-radius:8px;padding:10px 12px;margin-top:10px;font-size:14px;background:var(--bg-input)} .sv-av.ok{background:#dcf3e4;color:#12492b} .sv-av.pg{background:#ffe3df;color:#7c1f1a} .sv-av label{display:flex;gap:8px;align-items:center;min-height:44px;color:#1a1814} .sv-av input{width:20px;height:20px;flex:none}
  .sv-hist{border-top:1px solid var(--border);padding:8px 0;font-size:14px;overflow-wrap:anywhere} .sv-hist small{display:block;font-size:12px;color:var(--text-dim)} .sv-volta{display:none;min-height:44px;margin-bottom:10px;padding:8px 14px;border:1px solid var(--border);border-radius:8px;background:transparent;color:var(--text);font-family:var(--sans);font-size:14px;cursor:pointer}
  .sv-conv{display:none;flex-direction:column;min-width:0;border:1px solid var(--wa-borda);border-radius:12px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Helvetica Neue",Helvetica,Arial,sans-serif;color:var(--wa-txt)} .sv-conv *{box-sizing:border-box}
  .sv-conv-cab{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;background:var(--wa-cab);border-bottom:1px solid var(--wa-borda);padding:9px 14px} .sv-conv-cab b{font-size:16px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap} .sv-conv-cab small{grid-row:2;font-size:13px;color:var(--wa-sec)} .sv-conv-cab button{display:none;grid-area:1/2/3/3;width:44px;height:44px;border:0;background:none;font-size:28px;line-height:1;color:var(--wa-icone);cursor:pointer}
  .sv-conv .mkt-wa-msgs{min-height:0;padding:12px 4% 10px;overscroll-behavior:contain} .sv-resp{display:flex;gap:8px;align-items:flex-end;padding:3px 12px;background:var(--wa-cab);flex:0 0 auto;font-size:13px;color:var(--wa-sec)} .sv-resp>span{flex:1;align-self:center;padding:8px 0;line-height:1.35} .sv-resp>span+button{align-self:center;min-height:44px;flex:0 0 auto}
  .sv-conv .mkt-wa-msg{max-width:88%;overflow-wrap:anywhere}
  @media(min-width:1200px){.sv{grid-template-columns:minmax(0,4fr) minmax(0,6fr) minmax(0,5fr);max-width:none} .sv-conv{display:flex;position:sticky;top:12px;height:calc(100vh - 160px);min-height:420px} .sv-ver,.so-ficha{display:none!important}}
  @media(max-width:1199px){.sv.lendo .sv-conv{display:flex;position:fixed;z-index:900;inset:0 0 0 auto;width:min(460px,100%);border-radius:0;box-shadow:-6px 0 24px rgba(0,0,0,.25);padding-top:env(safe-area-inset-top);background:var(--wa-cab)} .sv-conv-cab button{display:block} .sv-resp{padding-bottom:calc(5px + env(safe-area-inset-bottom))} .sv-resp textarea{font-size:16px}}
  @media(max-width:800px){.sv{grid-template-columns:minmax(0,1fr)} .sv-ficha{display:none;position:static;max-height:none;padding:14px} .sv.aberta .sv-ficha{display:block} .sv.aberta .sv-lista{display:none} .sv-volta{display:block}}`;
  document.head.appendChild(e);
})();
