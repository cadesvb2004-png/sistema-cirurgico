// Custos reais do protocolo: ao salvar uma cirurgia de protocolo, o sistema abre um caso por arcada e lembra o doutor de anotar
// tudo o que gastou, até ele fechar o caso. A 2ª etapa (definitiva) não é cirurgia no sistema, por isso é aberta pela 1ª.
// Cada caso fica em custo:<cirurgia>:<arcada> (a 2ª etapa termina em :2) na tabela images. Os últimos preços digitados e a data da
// conferência com a planilha ficam em config:custos. Nenhum preço fica neste arquivo: o repositório é público.
const CP_PRE = 'custo:', CP_CFG = 'config:custos', CP_REVISAO = '2027-01-25';
const CP_TIPOS = { imediata: 'Carga imediata (cirurgia + definitiva)', etapa1: '1ª etapa (cirurgia + dentadura)', etapa2: '2ª etapa (definitiva)' };
const CP_FORMAS = { pix: 'Pix ou dinheiro', cartao: 'Cartão', boleto: 'Boleto' };
// q: tem quantidade e preço de cada; op: pode ficar em branco; em: tipos em que o gasto existe
const CP_GASTOS = [
  { sec: 'Cirurgia', em: ['imediata', 'etapa1'], itens: [
    { k: 'implante', rot: 'Implantes', q: 'Quantos' },
    { k: 'material', rot: 'Material da cirurgia e das extrações' },
    { k: 'enxerto', rot: 'Enxerto ou levantamento de seio, se teve', op: true }] },
  { sec: 'Prótese', em: ['imediata', 'etapa1', 'etapa2'], itens: [
    { k: 'ucla', rot: 'UCLAs', q: 'Quantas', em: ['imediata', 'etapa2'] },
    { k: 'labBarra', rot: 'Laboratório da prótese com barra', em: ['imediata', 'etapa2'] },
    { k: 'labDentadura', rot: 'Laboratório da dentadura provisória', em: ['etapa1'] }] },
  { sec: 'Clínica', em: ['imediata', 'etapa1', 'etapa2'], itens: [
    { k: 'diaria', rot: 'Dias inteiros alugados só para este paciente', q: 'Quantos' },
    { k: 'turno', rot: 'Turnos de 4 horas alugados só para este paciente', q: 'Quantos' },
    { k: 'auxiliar', rot: 'Auxiliar', q: 'Dias' },
    { k: 'gasolina', rot: 'Gasolina', q: 'Dias', dias: true },
    { k: 'comida', rot: 'Alimentação', q: 'Dias', dias: true }] }
];
const cp = { casos: [], cfg: {}, carregado: false, aberto: null };
let cpTimer = null, cpFila = Promise.resolve();

const cpNum = t => { const n = parseFloat(String(t ?? '').replace(/[^\d,.]/g, '').replace(',', '.')); return isNaN(n) ? null : n; };
const cpValor = t => String(t ?? '').trim() === '' ? null : orcParseValor(t);
const cpItens = tipo => CP_GASTOS.filter(g => g.em.includes(tipo)).flatMap(g => g.itens.filter(i => !i.em || i.em.includes(tipo)));
const cpAbertos = () => cp.casos.filter(c => c.st === 'aberto');
const cpNomeArcada = c => c.arcada === 'superior' ? 'Arcada superior' : c.arcada === 'inferior' ? 'Arcada inferior' : 'Protocolo';
const cpRevisaoVence = () => !cp.cfg.revisadoEm && (cp.cfg.revisaoEm || CP_REVISAO) <= orcHojeISO();
const cpDepoisDe = dias => { const d = new Date(); d.setDate(d.getDate() + dias); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/* ---------- Banco ---------- */
async function cpCarregar() {
  const [casos, cfg] = await Promise.all([
    supaFetch(`/images?select=data&key=like.${encodeURIComponent(CP_PRE)}%25&order=created_at&limit=2000`),
    supaFetch(`/images?select=data&key=eq.${encodeURIComponent(CP_CFG)}&limit=1`)]);
  cp.casos = (casos || []).map(r => odLinha(r.data)).filter(c => c?.key);
  cp.cfg = odLinha(cfg?.[0]?.data) || {};
  cp.carregado = true;
}
// Direto no banco, sem o aviso "Salvando..." do DB, que cobriria a tela a cada pausa na digitação
const cpPor = (key, x) => supaFetch('/images', { method: 'POST', body: JSON.stringify({ key, data: JSON.stringify(x), created_at: Date.now() }), headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' }, prefer: 'resolution=merge-duplicates,return=minimal' });
const cpGravar = c => cpPor(c.key, c);
const cpGravarCfg = () => cpPor(CP_CFG, cp.cfg);

/* ---------- Lembrete ---------- */
async function cpAoEntrar() {
  try { await cpCarregar(); } catch (e) { console.error('custos', e); }
  cpPintarAviso();
}
function cpPintarAviso() {
  const el = document.getElementById('cpAviso');
  if (!el) return;
  const n = cpAbertos().length, linhas = [];
  if (n) linhas.push(`<div><span><b>${n === 1 ? '1 protocolo espera' : `${n} protocolos esperam`} os custos reais.</b> ${escapeHtml(cpAbertos().map(c => c.nome).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3).join(', '))}</span>${odB('Anotar', n === 1 ? `cpAbrir('${cpAbertos()[0].key}')` : 'cpAbrir()', true)}</div>`);
  if (cp.carregado && cpRevisaoVence()) linhas.push(`<div><span><b>Conferir os custos do protocolo com a planilha.</b></span>${odB('Ver', 'cpAbrir()')}</div>`);
  el.innerHTML = linhas.join('');
}

// Um caso por arcada de protocolo feita na cirurgia. Salvar a cirurgia de novo não repete o caso, nem traz de volta o que foi excluído.
function cpArcadas(p, s) {
  const procs = (s.procedimentos || []).filter(i => s.procedimentosConfirmados?.[i] !== 'nao').map(i => p.planejamento?.procedimentos?.[i]);
  return [...new Set(procs.filter(x => x?.tipo?.startsWith('protocolo')).map(x => x.arcada || 'arcada'))];
}
async function cpCriarDaCirurgia(p, s) {
  const novos = [];
  try {
    const arcadas = cpArcadas(p, s);
    if (!arcadas.length) return novos;
    await cpCarregar();
    for (const arcada of arcadas) {
      const key = `${CP_PRE}${s.id}:${arcada}`;
      if (cp.casos.some(c => c.key === key)) continue;
      const c = await cpPreencher({ key, sid: s.id, pid: p.id, nome: p.name || '', arcada, tipo: '', data: s.date || orcHojeISO(), st: 'aberto', criadoEm: new Date().toISOString(), q: {}, v: {}, duas: arcadas.length > 1 }, p, s);
      await cpGravar(c);
      cp.casos.push(c); novos.push(c);
    }
  } catch (e) { console.error('custos', e); toast('A cirurgia foi salva, mas o lembrete dos custos não. Abra Custos do protocolo para criar.', 'warning'); }
  cpPintarAviso();
  return novos;
}
// O que o sistema já sabe: implantes e materiais da cirurgia, duração, preço combinado e forma de pagamento
async function cpPreencher(c, p, s) {
  await almoxGarantirCarregado().catch(() => {});
  const custo = x => Number(almox.itens.find(i => i.id === x.itemId)?.custoUnit) || 0;
  const daArcada = pos => !['superior', 'inferior'].includes(c.arcada) || !/^[1-4]\d$/.test(pos) || (pos[0] <= '2') === (c.arcada === 'superior');
  const imps = (s.implants || []).map((x, i) => ({ pos: String(x.position || ''), prod: s.implantesConf?.[i]?.produtos || [] })).filter(x => daArcada(x.pos));
  if (imps.length) c.q.implante = imps.length;
  const custosImp = imps.map(x => orcR2(x.prod.reduce((t, y) => t + custo(y), 0))).filter(Boolean);
  if (custosImp.length && custosImp.length === imps.length) c.v.implante = orcR2(custosImp.reduce((t, x) => t + x, 0) / imps.length);
  const mat = (s.produtosUsados || []).filter(x => x.origem !== 'implante').reduce((t, x) => t + custo(x) * (Number(x.qtd) || 1), 0);
  if (mat) c.estoqueMaterial = orcR2(c.duas ? mat / 2 : mat);
  if (s.duracaoSegundos) c.minCirurgia = Math.round(s.duracaoSegundos / 60 / (c.duas ? 2 : 1));
  cpUltimosPrecos(c);
  for (const o of (p.orcamentos || []).filter(o => o.status === 'aprovado' && o.contratoId)) {
    const mapa = orcMapearProcs(p, o), faixa = o.pagamento?.faixaBase || 'pix';
    const k = mapa.findIndex(i => i >= 0 && p.planejamento.procedimentos[i].tipo.startsWith('protocolo') && (p.planejamento.procedimentos[i].arcada || 'arcada') === c.arcada);
    if (k < 0) continue;
    const it = o.itens[k], partes = o.pagamento?.partes || [], bol = partes.find(x => x.forma === 'boleto'), cred = partes.find(x => x.forma === 'credito');
    c.valor = Number(it.precos?.[faixa] ?? it.valor) || null;
    c.forma = bol ? 'boleto' : cred ? 'cartao' : 'pix';
    c.parcelas = bol?.qtd || cred?.parcelas || null;
    if (bol && partes.length > 1 && (o.itens || []).filter(x => x.incluir !== false).length === 1) c.entrada = Number(partes[0].valor) || null;
    break;
  }
  return c;
}
function cpUltimosPrecos(c) { for (const [k, v] of Object.entries(cp.cfg.precos || {})) if (c.v[k] == null) c.v[k] = v; }

function cpOferecer(novos) {
  if (!novos?.length) return;
  finOverlay('cpOferta', 'Custos do protocolo', `<div class="cp-txt">Esta cirurgia tem protocolo. Já deixei ${novos.length > 1 ? `${novos.length} fichas de custo abertas, uma por arcada` : 'a ficha de custo aberta'}, para você anotar o que gastou. O lembrete fica na tela inicial até você fechar.</div>`,
    odB('Anotar agora', `document.getElementById('cpOferta').remove();cpAbrir('${novos[0].key}')`, true));
  const b = document.querySelector('#cpOferta button[onclick*="remove()"]');
  if (b && b.textContent.trim() === 'Cancelar') b.textContent = 'Depois';
}

/* ---------- Conta ---------- */
function cpConta(c) {
  const g = {}, falta = [];
  const dias = c.q.diaria == null && c.q.turno == null ? null : (c.q.diaria || 0) + (c.q.turno || 0);
  if (!c.tipo) falta.push('Tipo');
  for (const i of cpItens(c.tipo)) {
    const v = c.v[i.k], q = i.q ? (c.q[i.k] ?? (i.dias ? dias : null)) : 1;
    if (q === 0) { g[i.k] = 0; continue; }
    if (v == null || q == null) { if (!i.op) falta.push(i.rot); g[i.k] = null; continue; }
    g[i.k] = orcR2(v * q);
  }
  // Consulta encaixada com outros pacientes: paga só o tempo dela dentro do turno
  let encaixe = 0;
  if (c.encaixadas) {
    if (c.v.turno == null || !c.minConsulta) { encaixe = null; falta.push('Preço do turno e tempo das consultas'); }
    else encaixe = orcR2(c.encaixadas * c.minConsulta / 240 * (c.v.turno + (c.v.gasolina || 0) + (c.v.comida || 0)));
  }
  if (c.tipo) {
    if (c.consultasSo == null && c.encaixadas == null) falta.push('Consultas');
    if (c.valor == null) falta.push('Valor que o paciente paga');
  }
  const outros = (c.outros || []).reduce((t, x) => t + (x.v || 0), 0);
  const total = orcR2(Object.values(g).reduce((t, x) => t + (x || 0), 0) + (encaixe || 0) + outros);
  const recebe = c.liquido ?? c.valor;
  return { g, encaixe, total, falta, dias, sobra: recebe == null ? null : orcR2(recebe - total), pct: recebe ? Math.round((recebe - total) / recebe * 100) : null };
}

/* ---------- Tela ---------- */
async function cpAbrir(key) {
  setView('custos');
  const el = document.getElementById('cpContent');
  el.innerHTML = '<div class="loading">Carregando os custos...</div>';
  try { await cpGuardarJa(); await cpCarregar(); await cpProcurarFaltando(); } catch (e) { el.innerHTML = `<div class="fx-aviso">Erro ao carregar: ${escapeHtml(e.message)}</div>`; return; }
  cp.aberto = cp.casos.some(c => c.key === key && c.st !== 'excluido') ? key : null;
  fluxoGarantirCarregado().then(() => { if (cp.aberto && state.currentView === 'custos') cpPintarAgenda(); }).catch(() => {});
  cpPintar();
}
// Cirurgias de protocolo já feitas que ainda não têm ficha de custo
async function cpProcurarFaltando() {
  for (const p of await DB.getAllPatients())
    for (const s of p.surgeries || [])
      if (s.executada && cpArcadas(p, s).some(a => !cp.casos.some(c => c.key === `${CP_PRE}${s.id}:${a}`))) await cpCriarDaCirurgia(p, s);
}
function cpPintar() {
  const el = document.getElementById('cpContent');
  if (!el) return;
  const c = cp.casos.find(x => x.key === cp.aberto);
  el.innerHTML = c ? cpHtmlCaso(c) : cpHtmlLista();
  if (c) { cpPintarConta(c); cpPintarAgenda(); }
  cpPintarAviso();
}
function cpIr(key) { cpGuardarJa(); cp.aberto = key || null; cpPintar(); window.scrollTo(0, 0); }

function cpHtmlLista() {
  const vivos = cp.casos.filter(c => c.st !== 'excluido').sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  const abertos = vivos.filter(c => c.st === 'aberto'), fechados = vivos.filter(c => c.st === 'fechado');
  const linha = c => {
    const r = cpConta(c), tem2 = cp.casos.some(x => x.key === c.key + ':2' && x.st !== 'excluido');
    return `<div class="cp-linha"><div class="cp-quem" onclick="cpIr('${c.key}')"><b>${escapeHtml(c.nome)}</b><small>${cpNomeArcada(c)} · ${c.tipo ? CP_TIPOS[c.tipo] : 'tipo a escolher'} · ${formatDate(c.data)}</small></div>
      <div class="cp-num"><small>Custo${r.falta.length ? ' até agora' : ''}</small>${orcFmtBRL(r.total)}</div>
      <div class="cp-num"><small>Sobra</small>${r.falta.length || r.sobra == null ? '—' : `<span style="color:var(--${r.sobra < 0 ? 'danger' : 'success'})">${orcFmtBRL(r.sobra)}</span>`}</div>
      <div class="cp-bts">${c.tipo === 'etapa1' && !tem2 ? odB('Abrir a 2ª etapa', `cpSegunda('${c.key}')`) : ''}${odB(c.st === 'aberto' ? 'Anotar' : 'Ver', `cpIr('${c.key}')`, c.st === 'aberto')}</div></div>`;
  };
  const media = Object.entries(CP_TIPOS).map(([t, rot]) => {
    const l = fechados.filter(c => c.tipo === t).map(cpConta);
    if (!l.length) return '';
    const m = f => orcFmtBRL(l.reduce((s, x) => s + (f(x) || 0), 0) / l.length);
    return `<div class="cp-media"><small>${rot}</small><b>${m(x => x.total)}</b> de custo médio<br><b>${m(x => x.sobra)}</b> de sobra média<small>${l.length} ${l.length > 1 ? 'casos fechados' : 'caso fechado'}</small></div>`;
  }).join('');
  const rev = cp.cfg.revisadoEm ? `<span>Planilha atualizada com os custos reais em ${formatDate(cp.cfg.revisadoEm)}.</span>${odB('Lembrar de novo em 30 dias', 'cpRevisar(30)')}`
    : `<span><b>Pendência:</b> conferir os custos reais com a planilha${cpRevisaoVence() ? '. <b>Chegou o dia.</b>' : ` em ${formatDate(cp.cfg.revisaoEm || CP_REVISAO)}.`} ${fechados.length ? `${fechados.length} ${fechados.length > 1 ? 'casos fechados' : 'caso fechado'} até agora.` : 'Nenhum caso fechado ainda.'}</span><div class="cp-bts">${odB('Lembrar em 30 dias', 'cpRevisar(30)')}${odB('Já atualizei', 'cpRevisar(0)', cpRevisaoVence())}</div>`;
  return `<h1 class="page-title">Custos do protocolo</h1><p class="page-sub">O que cada protocolo custou de verdade</p>
    <div class="cp-rev">${rev}</div>${media ? `<div class="cp-medias">${media}</div>` : ''}
    <div class="cp-sec">Esperando os custos</div>${abertos.map(linha).join('') || '<div class="cp-txt">Nada pendente. Quando você salvar uma cirurgia de protocolo, a ficha aparece aqui sozinha.</div>'}
    ${fechados.length ? `<div class="cp-sec">Fechados</div>${fechados.map(linha).join('')}` : ''}
    ${vivos.length ? `<div class="cp-bts" style="margin-top:20px;">${odB('Copiar para a planilha', 'cpCopiar()')}${odB('Baixar CSV', 'cpCsv()')}</div>` : ''}`;
}

const cpCampo = (rot, campo, val, reais, extra = '') => `<label class="cp-campo"><span>${rot}</span><input class="form-input ${reais ? 'campo-reais' : ''}" data-cp="${campo}" inputmode="decimal" autocomplete="off" value="${val == null ? '' : reais ? (val ? orcValorInput(val) : '0,00') : String(val).replace('.', ',')}" placeholder="${reais ? 'R$' : ''}" oninput="cpMudou(this)" ${extra}></label>`;
function cpHtmlCaso(c) {
  const temCir = c.tipo !== 'etapa2';
  const gasto = i => `<div class="cp-gasto"><div class="cp-rot">${i.rot}${i.k === 'material' && c.estoqueMaterial ? `<small>No estoque, o que você usou soma ${orcFmtBRL(c.estoqueMaterial)}. <a onclick="cpUsar('v.material',${c.estoqueMaterial})">Usar</a></small>` : ''}</div>
    ${i.q ? cpCampo(i.q, 'q.' + i.k, c.q[i.k], false) + cpCampo('Preço de cada', 'v.' + i.k, c.v[i.k], true) : '<i></i>' + cpCampo('Valor', 'v.' + i.k, c.v[i.k], true)}<b data-cptot="${i.k}"></b></div>`;
  const opc = (o, v) => Object.entries(o).map(([k, r]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${r}</option>`).join('');
  const tipos = c.key.endsWith(':2') ? { etapa2: CP_TIPOS.etapa2 } : { imediata: CP_TIPOS.imediata, etapa1: CP_TIPOS.etapa1 };
  return `<div class="cp-topo"><div><h1 class="page-title">${escapeHtml(c.nome)}</h1><p class="page-sub">${cpNomeArcada(c)} · ${formatDate(c.data)}${c.st === 'fechado' ? ' · fechado' : ''}</p></div>${odB('Voltar', 'cpIr()')}</div>
    <div class="cp-gr"><label class="cp-campo cp-largo"><span>O que foi feito</span><select class="form-select" onchange="cpTipo(this.value)">${c.tipo ? '' : '<option value="">Escolha</option>'}${opc(tipos, c.tipo)}</select></label></div>
    ${!c.tipo ? '<div class="cp-txt" style="margin-top:14px;">Escolha acima para aparecerem os gastos certos.</div>' : `
    ${c.duas ? '<div class="cp-txt" style="margin-top:12px;">Esta cirurgia teve duas arcadas. O que foi comum às duas (dia, auxiliar, consultas), coloque metade em cada ficha, por exemplo 0,5 dia.</div>' : ''}
    ${CP_GASTOS.map(g => ({ g, l: g.itens.filter(i => g.em.includes(c.tipo) && (!i.em || i.em.includes(c.tipo))) })).filter(x => x.l.length).map(({ g, l }) => `<div class="cp-sec">${g.sec}</div>${g.sec !== 'Clínica' ? '' : `
      <div class="cp-txt" id="cpAgenda"></div>
      <div class="cp-gr">${cpCampo('Consultas em dia só deste paciente', 'consultasSo', c.consultasSo)}${cpCampo('Consultas encaixadas com outros', 'encaixadas', c.encaixadas)}${cpCampo('Minutos de cada consulta', 'minConsulta', c.minConsulta)}${temCir ? cpCampo('Minutos da cirurgia', 'minCirurgia', c.minCirurgia) : ''}</div>`}
      ${l.map(gasto).join('')}${g.sec === 'Clínica' ? '<div class="cp-gasto"><div class="cp-rot">Consultas encaixadas<small>Conta sozinho: o tempo delas dentro do turno, com gasolina e alimentação</small></div><i></i><i></i><b data-cptot="encaixe"></b></div><div class="cp-txt">Gasolina e alimentação sem os dias preenchidos usam a soma dos dias e turnos.</div>' : ''}`).join('')}
    <div class="cp-sec">Outros gastos</div><div id="cpOutros">${cpHtmlOutros(c)}</div>
    <div class="cp-sec">Quanto o paciente paga</div>
    <div class="cp-gr">${cpCampo('Valor total', 'valor', c.valor, true)}
      <label class="cp-campo"><span>Forma</span><select class="form-select" onchange="cpForma(this.value)"><option value="">Escolha</option>${opc(CP_FORMAS, c.forma)}</select></label>
      ${c.forma === 'cartao' || c.forma === 'boleto' ? cpCampo('Quantas parcelas', 'parcelas', c.parcelas) : ''}${c.forma === 'boleto' ? cpCampo('Entrada', 'entrada', c.entrada, true) : ''}
      ${c.forma && c.forma !== 'pix' ? cpCampo('Quanto cai para você, sem as taxas (se souber)', 'liquido', c.liquido, true) : ''}</div>
    <label class="cp-campo" style="margin-top:12px;"><span>Observações</span><textarea class="form-input" rows="2" data-cp="obs" oninput="cpMudou(this)">${escapeHtml(c.obs || '')}</textarea></label>
    <div id="cpResumo" class="cp-resumo"></div>`}
    <div class="cp-bts" style="margin-top:18px;">${odB('Excluir', `cpExcluir('${c.key}')`, false, 'border-color:var(--border);color:var(--text-dim);')}${!c.tipo ? '' : c.st === 'aberto' ? odB('Fechar os custos', `cpFechar('${c.key}')`, true) : odB('Reabrir', `cpReabrir('${c.key}')`)}</div>`;
}
const cpHtmlOutros = c => (c.outros || []).map((x, i) => `<div class="cp-gasto"><label class="cp-campo cp-dois"><span>O que foi</span><input class="form-input" data-cp="outros.${i}.t" value="${escapeHtml(x.t || '')}" oninput="cpMudou(this)"></label>${cpCampo('Valor', `outros.${i}.v`, x.v, true)}<b><a onclick="cpOutro(${i})">Tirar</a></b></div>`).join('') + odB('+ Outro gasto', 'cpOutro()');

const cpAtual = () => cp.casos.find(c => c.key === cp.aberto);
function cpOutro(i) {
  const c = cpAtual(); c.outros = c.outros || [];
  if (i === undefined) c.outros.push({ t: '', v: null }); else c.outros.splice(i, 1);
  document.getElementById('cpOutros').innerHTML = cpHtmlOutros(c);
  cpPintarConta(c); cpGuardar(c);
}
function cpMudou(el) {
  const c = cpAtual(), campo = el.dataset.cp, [a, b, d] = campo.split('.');
  if (!c) return;
  const v = el.classList.contains('campo-reais') ? cpValor(el.value) : cpNum(el.value);
  if (campo === 'obs') c.obs = toUpperNoAccent(el.value);
  else if (a === 'outros') c.outros[b][d] = d === 't' ? toUpperNoAccent(el.value) : v;
  else if (b) c[a][b] = v;
  else c[a] = v;
  cpPintarConta(c); cpGuardar(c);
}
function cpUsar(campo, v) {
  const el = document.querySelector(`[data-cp="${campo}"]`);
  if (el) { el.value = el.classList.contains('campo-reais') ? orcValorInput(v) : String(v); cpMudou(el); }
}
function cpTipo(t) { const c = cpAtual(); c.tipo = t; cpGuardar(c); cpPintar(); }
function cpForma(f) { const c = cpAtual(); c.forma = f; if (f !== 'boleto') c.entrada = null; if (f === 'pix' || !f) c.parcelas = c.liquido = null; cpGuardar(c); cpPintar(); }

function cpPintarConta(c) {
  const el = document.getElementById('cpResumo');
  if (!el) return;
  const r = cpConta(c);
  document.querySelectorAll('[data-cptot]').forEach(x => { const v = x.dataset.cptot === 'encaixe' ? r.encaixe : r.g[x.dataset.cptot]; x.textContent = v == null ? '—' : orcFmtBRL(v); });
  document.querySelectorAll('[data-cp="q.gasolina"],[data-cp="q.comida"]').forEach(x => { x.placeholder = r.dias == null ? '' : String(r.dias).replace('.', ','); });
  el.innerHTML = `<div><small>Custo real${r.falta.length ? ' até agora' : ''}</small><b>${orcFmtBRL(r.total)}</b></div>
    <div><small>Sobra antes do imposto</small><b style="color:var(--${r.sobra == null || r.falta.length ? 'text-dim' : r.sobra < 0 ? 'danger' : 'success'})">${r.sobra == null || r.falta.length ? '—' : `${orcFmtBRL(r.sobra)} (${r.pct}%)`}</b></div>
    ${r.falta.length ? `<p>Falta preencher: ${r.falta.join(', ')}.</p>` : ''}`;
}
// Consultas atendidas na agenda depois da cirurgia. Se outro paciente também foi atendido no dia, ela conta como encaixada.
function cpPintarAgenda() {
  const el = document.getElementById('cpAgenda'), c = cpAtual();
  if (!el || !c || !fluxo.carregado) return;
  const ate = c.key.endsWith(':2') ? '' : cp.casos.find(x => x.key === c.key + ':2' && x.st !== 'excluido')?.data;
  const minhas = fluxo.itens.filter(a => a.pid === c.pid && a.status === 'atendido' && a.data && (c.key.endsWith(':2') ? a.data >= c.data : a.data > c.data) && (!ate || a.data < ate));
  const enc = minhas.filter(a => fluxo.itens.some(b => b.data === a.data && b.status === 'atendido' && b.id !== a.id && b.pid !== c.pid)).length;
  el.innerHTML = minhas.length ? `Na agenda, ${minhas.length} ${minhas.length > 1 ? 'consultas atendidas' : 'consulta atendida'} até hoje: ${minhas.length - enc} em dia só deste paciente e ${enc} no mesmo dia de outros. <a onclick="cpUsar('consultasSo',${minhas.length - enc});cpUsar('encaixadas',${enc})">Usar</a>` : 'Conte só as consultas depois da cirurgia. O dia da cirurgia entra nos dias alugados.';
  if (c.key.endsWith(':2') && !minhas.length) el.innerHTML = 'Conte as consultas de prova e a instalação.';
}

/* ---------- Guardar: sozinho, enquanto digita ---------- */
function cpGuardar(c) { clearTimeout(cpTimer); cp.mexido = c; cpTimer = setTimeout(cpGuardarJa, 700); }
function cpGuardarJa() {
  clearTimeout(cpTimer);
  const c = cp.mexido;
  cp.mexido = null;
  if (!c) return cpFila;
  const precos = { ...(cp.cfg.precos || {}) };
  for (const i of CP_GASTOS.flatMap(g => g.itens)) if (i.q && c.v[i.k]) precos[i.k] = c.v[i.k];
  const mudou = JSON.stringify(precos) !== JSON.stringify(cp.cfg.precos || {});
  cp.cfg.precos = precos;
  return cpFila = cpFila.then(async () => { await cpGravar(c); if (mudou) await cpGravarCfg(); camposMexidos.clear(); return true; }).catch(e => { console.error('custos', e); cp.mexido = cp.mexido || c; toast('Não consegui guardar os custos. Confira a internet.', 'danger'); return false; });
}
window.addEventListener('pagehide', () => { if (cp.mexido) cpGuardarJa(); });

async function cpMarcar(c, st) { c.st = st; c.fechadoEm = st === 'fechado' ? new Date().toISOString() : null; cp.mexido = c; return await cpGuardarJa(); }
async function cpFechar(key) {
  const c = cp.casos.find(x => x.key === key), r = cpConta(c);
  if (r.falta.length && !await ovConfirmar(`Ainda falta preencher: ${r.falta.join(', ')}.\n\nFechar mesmo assim? O custo real vai ficar menor do que foi.`)) return;
  if (!await cpMarcar(c, 'fechado')) { c.st = 'aberto'; return; }
  toast('Custos fechados ✓');
  cpIr();
}
async function cpReabrir(key) { const c = cp.casos.find(x => x.key === key); await cpMarcar(c, 'aberto'); cpPintar(); }
async function cpExcluir(key) {
  const c = cp.casos.find(x => x.key === key);
  if (!await ovConfirmar(`Excluir a ficha de custos de ${c.nome}? Os valores anotados somem.`)) return;
  if (await cpMarcar(c, 'excluido')) cpIr();
}
async function cpSegunda(key) {
  const a = cp.casos.find(x => x.key === key), k2 = key + ':2';
  const c = { key: k2, sid: a.sid, pid: a.pid, nome: a.nome, arcada: a.arcada, tipo: 'etapa2', data: orcHojeISO(), st: 'aberto', criadoEm: new Date().toISOString(), q: { ucla: a.q.implante ?? null }, v: {}, duas: a.duas };
  cpUltimosPrecos(c);
  try { await cpGravar(c); } catch (e) { return toast('Não consegui abrir a 2ª etapa. Confira a internet.', 'danger'); }
  cp.casos = cp.casos.filter(x => x.key !== k2).concat(c);
  cpIr(k2);
}
async function cpRevisar(dias) {
  const antes = { ...cp.cfg };
  if (dias) { cp.cfg.revisaoEm = cpDepoisDe(dias); cp.cfg.revisadoEm = null; } else cp.cfg.revisadoEm = orcHojeISO();
  try { await cpGravarCfg(); toast(dias ? `Lembro em ${formatDate(cp.cfg.revisaoEm)} ✓` : 'Conferência feita ✓'); } catch (e) { cp.cfg = antes; toast('Não consegui guardar. Confira a internet.', 'danger'); }
  cpPintar();
}

/* ---------- Levar para a planilha: só as iniciais do paciente ---------- */
function cpTabela() {
  const itens = CP_GASTOS.flatMap(g => g.itens), num = v => v == null ? '' : String(v).replace('.', ',');
  const cab = ['Paciente', 'Data', 'Arcada', 'Tipo', 'Situação', ...itens.flatMap(i => i.q ? [`${i.rot} (quantidade)`, `${i.rot} (preço de cada)`] : [i.rot]),
    'Consultas só deste paciente', 'Consultas encaixadas', 'Minutos por consulta', 'Minutos da cirurgia', 'Custo das encaixadas', 'Outros gastos', 'Outros gastos (valor)', 'Custo total', 'Valor pago', 'Forma', 'Parcelas', 'Entrada', 'Líquido das taxas', 'Sobra antes do imposto', 'Falta preencher', 'Observações'];
  const linhas = cp.casos.filter(c => c.st !== 'excluido' && c.tipo).sort((a, b) => (a.data || '').localeCompare(b.data || '')).map(c => {
    const r = cpConta(c), tem = cpItens(c.tipo);
    return [String(c.nome).split(/\s+/).filter(Boolean).map(x => x[0]).join('.'), formatDate(c.data), c.arcada, CP_TIPOS[c.tipo], c.st,
      ...itens.flatMap(i => !tem.includes(i) ? (i.q ? ['', ''] : ['']) : i.q ? [num(c.q[i.k] ?? (i.dias ? r.dias : null)), num(c.v[i.k])] : [num(c.v[i.k])]),
      num(c.consultasSo), num(c.encaixadas), num(c.minConsulta), num(c.minCirurgia), num(r.encaixe), (c.outros || []).map(x => x.t).filter(Boolean).join(' + '), num((c.outros || []).reduce((t, x) => t + (x.v || 0), 0)),
      num(r.total), num(c.valor), CP_FORMAS[c.forma] || '', num(c.parcelas), num(c.entrada), num(c.liquido), num(r.sobra), r.falta.join(' + '), c.obs || ''];
  });
  return [cab, ...linhas].map(l => l.map(x => String(x ?? '').replace(/[\t\r\n;"]+/g, ' ').replace(/^[=+@-](?!\d)/, ' ')));
}
async function cpCopiar() {
  try { await navigator.clipboard.writeText(cpTabela().map(l => l.join('\t')).join('\n')); toast('Copiado ✓ Cole na planilha ou na conversa com o Claude'); }
  catch (e) { toast('O navegador não deixou copiar. Use Baixar CSV.', 'warning'); }
}
function cpCsv() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + cpTabela().map(l => l.join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = `custos-protocolo-${orcHojeISO()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
