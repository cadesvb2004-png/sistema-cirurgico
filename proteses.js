// Gestão de próteses (Dr. Cádes, 30/12/2026): cada ida e volta ao laboratório é uma ORDEM DE SERVIÇO com número próprio.
// Tudo fica na tabela images: prot:os:AAAA-NNN, prot:lab:<id> e prot:cfg (equipe). Fotos, links e PDFs ficam fora do prefixo "prot:",
// em chaves próprias, para a lista nunca baixar arquivo: protfoto:<paciente>:<código>:<n>, protlink:<código> e protpdf:<laboratório>:<n>.
// O laboratório vê as fotos pelo link /fotos.html?t=<código> (api/fotos.js), que vence em PR_LINK_DIAS dias.
const PR_LINK_DIAS = 30, PR_MAX_FOTOS = 20;
const PR_TIPOS = ['Plano de cera', 'Montagem dos dentes', 'Barra', 'Acrilização', 'Prótese provisória', 'Prótese definitiva', 'Ajuste', 'Conserto'];
// Cada laboratório dá um nome ao mesmo trabalho ("Montagem protocolo", "Acrilização prótese total"): vale o começo do nome
const PR_COM_DENTES = /^(MONTAGEM|PROTESE (PROVISORIA|DEFINITIVA|TOTAL|OVER ?DENTURE)|PROTOCOLO BRANEMARK)\b/, PR_COM_GENGIVA = /^ACRILIZACAO\b/;
const PR_ITENS = {
  a: ['Análogo', 'Transferente', 'Parafuso de trabalho', 'UCLA calcinável', 'Cilindro', 'Modelo do arco oposto', 'Registro de mordida', 'Prótese ou dentadura do paciente'],
  d: ['Base de titânio', 'Parafuso da base', 'Análogo digital', 'Scan body', 'Arquivo do escaneamento (STL)', 'Modelo impresso', 'Prótese ou dentadura do paciente'] };
const PR_VITA = ['A1', 'A2', 'A3', 'A3,5', 'A4', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4', 'D2', 'D3', 'D4'];
const PR_STG = [['01', 'Rosa normal transparente'], ['02', 'Rosa claro'], ['2A', 'Rosa claro avermelhado'], ['03', 'Rosa claro amarronzado'], ['04', 'Rosa normal'], ['05', 'Rosa avermelhado'], ['06', 'Rosa claro arroxeado'], ['6A', 'Rosa claro arroxeado (atípica)'], ['07', 'Rosa normal, pontos avermelhados'], ['08', 'Rosa vermelho amarronzado'], ['8A', 'Rosa amarronzado'], ['09', 'Rosa roxo avermelhado'], ['10', 'Rosa arroxeado'], ['11', 'Rosa preto avermelhado'], ['12', 'Rosa preto'], ['13', 'Rosa preto, pontos amarronzados'], ['14', 'Rosa normal, nuvens marrom e preto'], ['14A', 'Rosa normal, nuvens discretas'], ['15', 'Rosa chumbo'], ['16', 'Rosa claro arroxeado']];
const PR_PLACAS = ['Anteriores superiores', 'Posteriores superiores', 'Anteriores inferiores', 'Posteriores inferiores'];
const PR_MOLD = ['ORTO', 'INOX', 'ALUMÍNIO'], PR_PER = ['Manhã', 'Tarde'];
const PR_FOTOS_DE = ['da prova', 'do sorriso e do rosto', 'da cor dos dentes', 'da moldagem'];
const PR_ACORDO = { q: 'Por quinzena', m: 'Uma vez por mês', e: 'Na entrega de cada trabalho' };
const PR_ABAS = [['regua', 'Régua do dia'], ['nova', 'Nova ordem'], ['ordens', 'Todas as ordens'], ['labs', 'Laboratórios'], ['equipe', 'Equipe']];
const pr = { os: [], labs: [], cfg: {}, carregado: false, aba: 'regua', f: 'todos', q: '', qo: '', ver: null, lab: null, lf: null, form: null, fotos: [], pacs: null, arq: false, ocupado: false };

/* ---------- Ajudas ---------- */
const prE = s => escapeHtml(String(s ?? ''));
const prNorm = s => toUpperNoAccent(String(s || '')).trim();
const prDia = s => { const [a, b, c] = s.split('-'); return new Date(a, b - 1, c); };
const prDif = (a, b) => Math.round((prDia(b) - prDia(a)) / 864e5);
const prISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const prMais = (s, n) => { const d = prDia(s); d.setDate(d.getDate() + n); return prISO(d); };
const prAgora = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const prF = s => s ? s.split('-').reverse().slice(0, 2).join('/') : '--';
const prDS = s => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][prDia(s).getDay()];
const prPerDe = h => h ? (+h.slice(0, 2) < 12 ? PR_PER[0] : PR_PER[1]) : '';
const prQd = (h, p) => h ? (p ? p.toLowerCase() + ', ' : '') + h : (p || '').toLowerCase();
const prPl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const prNum = w => { const d = digitsOnly(w).replace(/^0+/, ''); return d.length === 10 || d.length === 11 ? '55' + d : d; };
const prFone = w => { const m = /^55(\d\d)(\d{4,5})(\d{4})$/.exec(prNum(w)); return m ? `(${m[1]}) ${m[2]}-${m[3]}` : String(w || '').trim(); };
const prNumOk = w => /^\d{12,13}$/.test(prNum(w));
// WhatsApp Web no computador e o aplicativo no celular. Nunca as Conversas do Marketing
const prWa = (w, texto) => (docNoCelular() ? `https://wa.me/${prNum(w)}${texto ? '?text=' : ''}` : `https://web.whatsapp.com/send?phone=${prNum(w)}${texto ? '&text=' : ''}`) + (texto ? encodeURIComponent(texto) : '');
const prLab = id => pr.labs.find(l => l.id === id);
const prLabNome = o => prLab(o.lab)?.n || o.labN || '--';
// Tabela grande vem separada pelos grupos do próprio laboratório (x.g); quem não tem grupo fica em "Outros" quando há grupos
const prGrupo = (l, x) => x.g || (l.some(y => y.g) ? 'Outros' : '');
const prAcha = n => pr.os.find(o => o.n === n);
const prVivas = () => pr.os.filter(o => !o.canc);
const prLabsAtivos = () => pr.labs.filter(l => !l.arq).sort((a, b) => a.n.localeCompare(b.n));
const prEquipe = () => pr.cfg.equipe || [{ n: 'DR. CADES', f: 'DENTISTA' }];
const prPessoa = x => x.n + (x.f ? ` (${x.f})` : '');
const prOp = (v, t, sel) => `<option value="${prE(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${prE(t)}</option>`;
const prMoldNome = m => `Moldeira ${m.t} ${/^\d+$/.test(m.n) ? 'nº ' : ''}${m.n}, ${m.a.toLowerCase()}`;
const prVai = o => [...(o.mold || []).map(m => [prMoldNome(m), +m.q]), ...(o.i || [])];
const prFaltas = o => (o.r?.falta || []).filter(x => x[1] > 0);

/* ---------- Banco ---------- */
async function prCarregar() {
  const rows = await supaImagens('proteses', 'prot:');
  const os = [], labs = [];
  let cfg = {};
  for (const r of rows) {
    const x = odLinha(r.data);
    if (!x) continue;
    if (r.key.startsWith('prot:os:')) os.push(x); else if (r.key.startsWith('prot:lab:')) labs.push(x); else if (r.key === 'prot:cfg') cfg = x;
  }
  pr.os = os; pr.labs = labs; pr.cfg = cfg; pr.carregado = true;
}
const prPor = (key, data, junta) => { const p = `${junta ? 'resolution=merge-duplicates,' : ''}return=minimal`; return supaFetch('/images', { method: 'POST', body: JSON.stringify({ key, data: typeof data === 'string' ? data : JSON.stringify(data), created_at: Date.now() }), prefer: p }); };
const prTirar = key => supaFetch(`/images?key=eq.${encodeURIComponent(key)}`, { method: 'DELETE', prefer: 'return=minimal' });
// Muda uma linha a partir do que está no banco agora, e só grava se ninguém mexeu nela no meio (xmin): dois aparelhos não apagam o que o outro fez
async function prMudar(key, fn) {
  for (let i = 0; i < 5; i++) {
    const r = (await supaFetch(`/images?select=data,xmin&key=eq.${encodeURIComponent(key)}&limit=1`))?.[0];
    if (!r) throw new Error('não encontrei este registro');
    const x = odLinha(r.data);
    if (fn(x) === false) return null;
    const ok = await supaFetch(`/images?key=eq.${encodeURIComponent(key)}&xmin=eq.${r.xmin}&select=key`, { method: 'PATCH', body: JSON.stringify({ data: JSON.stringify(x) }), prefer: 'return=representation' });
    if (ok?.length) return x;
  }
  throw new Error('outro aparelho está mudando este registro. Tente de novo');
}
// Uma gravação por vez, com o aviso "Salvando..." e a tela atualizada no fim
async function prSalvar(fn, certo) {
  if (pr.ocupado) return false;
  pr.ocupado = true;
  try {
    const r = await SaveOverlay.durante('Salvando...', async () => { const x = await fn(); await prCarregar().catch(e => console.error('proteses', e)); return x; });
    if (r === null) { toast('Isto já tinha sido mudado em outro aparelho', 'warning'); prPintarTudo(); return false; }
    if (certo) toast(certo);
    return r ?? true;
  } catch (e) { console.error('proteses', e); toast('Não consegui salvar: ' + e.message, 'danger'); return false; }
  finally { pr.ocupado = false; }
}
const prMudarOS = (n, fn, certo) => prSalvar(() => prMudar('prot:os:' + n, fn), certo);

/* ---------- Prazo ---------- */
const prEst = o => { if (o.r) return 'ok'; const n = prDif(orcHojeISO(), o.z); return n < 0 ? 'a' : n ? 'n' : 'h'; };
// A consulta segue a agenda: se foi remarcada depois da ordem, vale a nova data. A digitada à mão fica como está
function prProxima(pid) {
  if (!pid || !fluxo.carregado) return null;
  const hoje = orcHojeISO(), fechado = ['remarcado', 'desmarcou', 'faltou', 'atendido'];
  return fluxo.itens.filter(a => a.pid === pid && a.data && a.data >= hoje && !fechado.includes(a.status)).sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || '')))[0] || null;
}
function prConsulta(o) {
  if (o.ag && !o.r && fluxo.carregado) {
    const a = fluxo.itens.find(x => x.id === o.ag);
    if (a && !['remarcado', 'desmarcou', 'faltou'].includes(a.status)) return { c: a.data, ch: a.hora || '' };
    const b = prProxima(o.pid);
    return b ? { c: b.data, ch: b.hora || '' } : { c: '', ch: '' };
  }
  return { c: o.c || '', ch: o.ch || '' };
}
const prFotoTxt = o => { const x = o.fs[o.fs.length - 1], q = o.fs.reduce((t, y) => t + y.q, 0), d = new Date(x.em); return `${prPl(q, 'foto', 'fotos')} para ${prE(x.para)}, ${prF(prISO(d))} às ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function prFrase(o) {
  if (o.canc) return `<span class="pr-mau">Cancelada: ${prE(o.canc.mot)}</span>`;
  const k = prEst(o), n = prDif(orcHojeISO(), o.z);
  return k === 'ok' ? `<span class="pr-bom">Chegou ${prF(o.r.d)} às ${prE(o.r.h)}, recebido por ${prE(o.r.por)}</span>` : k === 'a' ? `<b class="pr-mau">${prPl(-n, 'dia', 'dias')} de atraso</b>` : k === 'h' ? `<b class="pr-lar">Chega hoje${o.zp || o.zh ? ', ' + prE(prQd(o.zh, o.zp)) : ''}</b>` : n === 1 ? 'Falta 1 dia' : `Faltam ${n} dias`;
}
function prLinha(o) {
  const k = prEst(o), hoje = orcHojeISO(), tot = Math.max(1, prDif(o.s, o.z)), pct = k === 'ok' ? 100 : Math.min(100, Math.max(3, prDif(o.s, hoje) / tot * 100)), c = prConsulta(o), falta = prFaltas(o);
  const risco = !o.r && c.c && prDif(o.z, c.c) < 1;
  return `<div class="pr-os"><div class="pr-quem"><b>${prE(o.p)}</b>${prE(o.t)}<small>OS ${o.n} · ${prE(prLabNome(o))}</small></div>
    <div><div class="pr-pts"><span>${prFrase(o)}</span><span>${c.c ? `Consulta ${prDS(c.c)} ${prF(c.c)}${c.ch ? ', ' + prE(c.ch) : ''}` : 'Sem consulta marcada'}</span></div>
      ${o.canc ? '' : `<div class="pr-reg ${k}"><i style="width:${pct}%"></i></div>`}
      <div class="pr-pts"><span>Saiu ${prDS(o.s)} ${prF(o.s)}, ${prE(o.h || prQd('', o.hp))}</span><span>Volta ${prDS(o.z)} ${prF(o.z)}${o.zp || o.zh ? ', ' + prE(prQd(o.zh, o.zp)) : ''}</span></div>
      ${o.canc ? '' : `${o.prazos?.length ? `<small>Primeiro prazo: ${prF(o.prazos[0].z)}</small>` : ''}${risco ? `<small class="pr-mau">${prDif(o.z, c.c) < 0 ? 'Volta depois da consulta' : 'Volta no dia da consulta, sem folga'}</small>` : ''}
      ${o.wf || o.fs?.length ? `<small>${o.fs?.length ? `<span class="pr-bom">${prFotoTxt(o)}</span>` : '<b class="pr-lar">Fotos: falta enviar</b>'}</small>` : ''}${!o.r && o.cob?.length ? `<small>Cobrado em ${prF(prISO(new Date(o.cob[o.cob.length - 1])))}</small>` : ''}
      ${falta.length ? `<small class="pr-mau">Não voltou: ${prE(falta.map(x => `${x[1]} ${x[0]}`).join('; '))}</small>` : ''}`}</div>
    <div class="pr-ac">${o.r || o.canc ? '' : `${odB('Dar baixa', `prBaixa('${o.n}')`, true)}${k === 'a' ? odB('Cobrar', `prCobrar('${o.n}')`) : ''}${o.wf && !o.fs?.length ? odB('Enviar fotos', `prEnviarFotos('${o.n}')`) : ''}`}${falta.length ? odB('As peças voltaram', `prPecas('${o.n}')`, true) : ''}${odB('Ver OS', `prVer('${o.n}')`)}</div></div>`;
}

/* ---------- Tela ---------- */
async function prAoEntrar() {
  try { await prCarregar(); } catch (e) { console.error('proteses', e); }
  prAviso();
}
function prAviso() {
  const el = document.getElementById('prAviso');
  if (!el) return;
  const l = prVivas(), a = l.filter(o => prEst(o) === 'a').length, h = l.filter(o => prEst(o) === 'h').length;
  el.innerHTML = a || h ? `<div><span><b>Próteses:</b> ${[a ? prPl(a, 'trabalho atrasado', 'trabalhos atrasados') : '', h ? prPl(h, 'chega hoje', 'chegam hoje') : ''].filter(Boolean).join(' e ')}.</span>${odB('Ver a régua', "prAbrir('regua')", true)}</div>` : '';
}
async function prAbrir(aba, ver) {
  setView('proteses');
  if (aba && PR_ABAS.some(x => x[0] === aba)) pr.aba = aba;
  pr.ver = pr.aba === 'ordens' ? ver || null : null;
  if (pr.carregado) prPintar(); else document.getElementById('prContent').innerHTML = '<div class="loading">Carregando as próteses...</div>';
  try { await Promise.all([prCarregar(), fluxoGarantirCarregado()]); }
  catch (e) { console.error('proteses', e); if (!pr.carregado) { document.getElementById('prContent').innerHTML = `<div class="fx-aviso">Erro ao carregar: ${prE(e.message)}</div>`; return; } toast('Sem internet: mostrando o que já estava na tela', 'warning'); }
  if (!prDigitando()) prPintar();
}
// Não troca a tela debaixo de quem está digitando
const prDigitando = () => ['nova', 'labs', 'equipe'].includes(pr.aba) && !!document.activeElement?.closest?.('#prContent input, #prContent select, #prContent textarea');
const prNaTela = () => document.getElementById('view-proteses')?.classList.contains('active');
function prIr(aba) { pr.aba = aba; pr.ver = null; prPintar(); window.scrollTo(0, 0); }
function prVer(n) { setView('proteses'); pr.aba = 'ordens'; pr.ver = n; prPintar(); window.scrollTo(0, 0); }
function prPintar() {
  const el = document.getElementById('prContent');
  if (!el || !pr.carregado) return;
  if (pr.aba === 'nova' && !pr.form) pr.form = prFormNovo();
  const tela = { regua: prHtmlRegua, nova: prHtmlNova, ordens: () => pr.ver && prAcha(pr.ver) ? prHtmlOrdem(prAcha(pr.ver)) : prHtmlOrdens(), labs: () => pr.lf ? prHtmlLabForm() : prHtmlLabs(), equipe: prHtmlEquipe }[pr.aba];
  el.innerHTML = `<h1 class="page-title">Gestão de próteses</h1><p class="page-sub">Trabalhos no laboratório</p>
    <div class="pr-abas" role="tablist">${PR_ABAS.map(([k, t]) => `<button role="tab" aria-selected="${pr.aba === k}" onclick="prIr('${k}')">${t}</button>`).join('')}</div><div id="prTela">${tela()}</div>`;
  if (pr.aba === 'nova') { prAvisoPrazo(); prThumbs(); }
  const papel = document.getElementById('prPapel');
  if (papel) { // isolada do estilo das telas, para aparecer igual ao PDF
    papel.innerHTML = '<div></div>';
    papel.firstElementChild.attachShadow({ mode: 'open' }).innerHTML = `<style>*{margin:0;padding:0;box-sizing:border-box}.doc-a4{width:658px}${SOL_CSS}${PR_CSS}</style><div class="doc-a4">${prFolha(prAcha(pr.ver))}</div>`;
    prAjustarFolha();
  }
}
function prPintarTudo() {
  prAviso();
  if (prNaTela()) prPintar();
  const el = document.getElementById('pfContent');
  if (state.fichaAba === 'proteses' && el && document.getElementById('view-patient-ficha')?.style.display === 'block') el.innerHTML = prHtmlPaciente(state.currentPatient);
}
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !authCurrentUser || !prNaTela() || !['regua', 'ordens'].includes(pr.aba)) return;
  try { await prCarregar(); } catch (_) { return; }
  if (prNaTela() && ['regua', 'ordens'].includes(pr.aba) && document.activeElement?.tagName !== 'INPUT') prPintarTudo();
});

const prCasa = (o, q) => prNorm(`${o.p} ${o.t} ${o.n} ${o.k} ${prLabNome(o)}`).includes(prNorm(q));
const prFiltro = () => { const labs = pr.labs.filter(l => !l.arq || prVivas().some(o => o.lab === l.id && !o.r)); if (pr.f !== 'todos' && !labs.some(l => l.id === pr.f)) pr.f = 'todos'; return labs.length > 1 ? `<div class="pr-fil">${[['todos', 'Todos'], ...labs.map(l => [l.id, l.n])].map(([v, t]) => `<button aria-pressed="${pr.f === v}" onclick="pr.f='${v}';prPintar()">${prE(t)}</button>`).join('')}</div>` : ''; };
function prHtmlRegua() {
  return `<div class="pr-topo"><div>${prFiltro()}</div>${odB('+ Nova ordem de serviço', "prIr('nova')", true)}</div>
    <label class="pr-c"><span>Buscar paciente, trabalho ou número</span><input class="form-input" id="prBusca" type="search" autocomplete="off" value="${prE(pr.q)}" oninput="pr.q=this.value;document.getElementById('prLst').innerHTML=prListaRegua()"></label><div id="prLst">${prListaRegua()}</div>`;
}
function prListaRegua() {
  if (!pr.os.length) return `<div class="pr-vazio">Nenhum trabalho no laboratório ainda.${prLabsAtivos().length ? '' : ' Comece cadastrando o primeiro laboratório.'}<br>${prLabsAtivos().length ? '' : odB('Cadastrar laboratório', 'prLabNovo()', true)}</div>`;
  const hoje = orcHojeISO(), l = prVivas().filter(o => (pr.f === 'todos' || pr.f === o.lab) && prCasa(o, pr.q));
  const grupos = [['a', 'Atrasados', l.filter(o => prEst(o) === 'a')], ['h', 'Chegam hoje', l.filter(o => prEst(o) === 'h')], ['n', 'Próximos dias', l.filter(o => prEst(o) === 'n')],
    ['a', 'Chegaram com peça faltando', l.filter(o => o.r && prFaltas(o).length)], ['ok', 'Já chegaram, últimos 7 dias', l.filter(o => o.r && !prFaltas(o).length && prDif(o.r.d, hoje) <= 7)]];
  return grupos.map(([k, t, x]) => x.length ? `<div class="pr-g ${k}"><span>${t}</span><span>${x.length}</span></div>${x.sort((a, b) => k === 'ok' ? (b.r.d + b.r.h).localeCompare(a.r.d + a.r.h) : (a.z + a.n).localeCompare(b.z + b.n)).map(prLinha).join('')}` : '').join('') || '<div class="pr-vazio">Nenhum trabalho encontrado.</div>';
}
function prHtmlOrdens() {
  return `<label class="pr-c"><span>Buscar paciente, trabalho, laboratório ou número</span><input class="form-input" id="prBusca" type="search" autocomplete="off" value="${prE(pr.qo)}" oninput="pr.qo=this.value;pr.mais=0;document.getElementById('prLst').innerHTML=prListaOrdens()"></label><div id="prLst">${prListaOrdens()}</div>`;
}
function prListaOrdens() {
  const l = pr.os.filter(o => prCasa(o, pr.qo)).sort((a, b) => prOrdem(b, a)), ate = 40 + (pr.mais || 0);
  return (l.slice(0, ate).map(prLinha).join('') || '<div class="pr-vazio">Nenhuma ordem encontrada.</div>') + (l.length > ate ? `<div class="pr-vazio">${odB(`Mostrar mais (${l.length - ate})`, "pr.mais=(pr.mais||0)+40;document.getElementById('prLst').innerHTML=prListaOrdens()")}</div>` : '');
}
const prOrdem = (a, b) => a.s.localeCompare(b.s) || a.n.localeCompare(b.n, 'pt-BR', { numeric: true });

/* ---------- Nova ordem ---------- */
function prFormNovo() {
  const labs = prLabsAtivos(), eq = prEquipe(), h = prAgora(), s = orcHojeISO(), d = labs.length === 1 ? +labs[0].d : 0;
  return { id: uid(), pid: '', p: '', k: '', kn: '', l: labs.length === 1 ? labs[0].id : '', t: '', m: '', tp: 'a', por: eq.length === 1 ? prPessoa(eq[0]) : '', s, h, hp: prPerDe(h), z: d ? prMais(s, d) : '', zh: '', zp: '', c: '', ch: '', ag: '', i: {}, te: false, wf: false, wq: 0,
    mold: [], dt: [0, 1].map(i => ({ pos: PR_PLACAS[i], ma: '', mo: '', co: '', q: 1 })), forn: 'c', gen: '', ou: '', o: '', des: false };
}
const prTemDentes = t => PR_COM_DENTES.test(prNorm(t)), prTemGengiva = t => PR_COM_GENGIVA.test(prNorm(t));
const prContatos = l => l ? [...(l.ct || []), ...(l.w && !(l.ct || []).some(c => prNum(c.w) === prNum(l.w)) ? [{ n: 'WHATSAPP DO LABORATORIO', w: l.w }] : [])] : [];
const prCasos = pid => pid ? [...new Set(prVivas().filter(o => o.pid === pid).sort(prOrdem).map(o => o.k))] : [];
const prCampo = (k, rot, v, tipo = 'text', extra = '', cls = '') => `<label class="pr-c ${cls}"><span>${rot}</span><input class="form-input" type="${tipo}" data-pf="${k}" value="${prE(v)}" autocomplete="off" ${extra}></label>`;
const prSel = (k, rot, ops, v, cls = '') => `<label class="pr-c ${cls}"><span>${rot}</span><select class="form-select" data-pf="${k}">${ops.map(([a, b]) => prOp(a, b, v)).join('')}</select></label>`;
// A primeira opção deixa escrever um trabalho que não está na tabela do laboratório (f.te); ele fica sem valor na ordem
function prSelTrabalho(lab, tipos) {
  const f = pr.form, l = lab ? lab.t : tipos.map(n => ({ n })), gs = [...new Set(l.map(x => prGrupo(l, x)))], ops = g => l.filter(x => prGrupo(l, x) === g).map(x => prOp(x.n, x.n, f.te ? '' : f.t)).join('');
  return `<div class="c2 pr-ini"><label class="pr-c"><span>Trabalho solicitado</span><select class="form-select" data-pf="ts">${f.t || f.te ? '' : '<option value="" hidden selected>Escolha</option>'}${prOp('+', 'Escrever o trabalho', f.te ? '+' : '')}${gs.map(g => g ? `<optgroup label="${prE(g)}">${ops(g)}</optgroup>` : ops(g)).join('')}</select></label>${f.te ? prCampo('t', 'Escreva o trabalho', f.t, 'text', 'placeholder="Ex.: plano de cera"') : ''}</div>`;
}
const prSelGente = (k, rot, v, cls) => prSel(k, rot, [['', 'Escolha'], ...prEquipe().map(x => [prPessoa(x), prPessoa(x)]), ['+', '+ Adicionar pessoa']], v, cls);
const prTira = (k, i) => `<button type="button" class="pr-x" aria-label="Tirar esta linha" onclick="pr.form.${k}.splice(${i},1);prPintar()">×</button>`;
function prHtmlCaso() {
  const f = pr.form, c = prCasos(f.pid);
  if (!c.includes(f.k) && f.k !== '+') f.k = c.length ? c[c.length - 1] : '+';
  if (!c.length) f.k = '+';
  return `${c.length ? prSel('k', 'Este trabalho faz parte de', [...c.map(x => [x, x]), ['+', 'Começar um caso novo']], f.k, 'c2') : ''}${f.k === '+' ? prCampo('kn', 'Nome do caso novo', f.kn, 'text', 'placeholder="Ex.: protocolo superior"', 'c2') : ''}`;
}
function prHtmlNova() {
  const f = pr.form, labs = prLabsAtivos(), lab = prLab(f.l);
  if (!labs.length) return `<div class="pr-vazio">Para criar uma ordem, primeiro cadastre um laboratório.<br>${odB('Cadastrar laboratório', 'prLabNovo()', true)}</div>`;
  if (!pr.pacs) DB.getAllPatients().then(l => { pr.pacs = l.map(p => ({ id: p.id, n: p.name || '', x: [p.prontuario ? 'Prontuário ' + p.prontuario : '', p.birthDate ? formatDate(p.birthDate) : ''].filter(Boolean).join(' · ') })); if (document.activeElement?.id === 'prPac') prPacBusca(); });
  const ct = prContatos(lab), tipos = lab ? lab.t.map(x => x.n) : PR_TIPOS;
  if (!f.te && f.t && !tipos.includes(f.t)) f.t = '';
  return `<div class="pr-form">
    <div class="pr-c c2" style="position:relative"><span>Paciente</span><input class="form-input" id="prPac" aria-label="Paciente" placeholder="Busca no cadastro" autocomplete="off" value="${prE(f.p)}" onfocus="prPacBusca()" oninput="pr.form.pid='';pr.form.p=toUpperNoAccent(this.value);prPacBusca()"><div id="prPacSug" class="pr-sug" hidden></div></div>
    ${prSel('l', 'Laboratório', [...(f.l ? [] : [['', 'Escolha']]), ...labs.map(x => [x.id, x.n])], f.l, 'c2')}${lab?.av ? `<p class="pr-peq pr-av c4">${prE(lab.av)}</p>` : ''}${lab?.ob ? `<p class="pr-peq pr-av c4"><b>${prE(lab.ob)}</b></p>` : ''}
    <div class="c4 pr-form" id="prCaso">${prHtmlCaso()}</div>
    ${prCampo('m', 'O que está sendo enviado', f.m, 'text', 'placeholder="Ex.: moldagem superior"', 'c2 pr-ini')}${prSelTrabalho(lab, tipos)}
    ${prSelGente('por', 'Quem está enviando', f.por, 'c2')}${prCampo('c', 'Próxima consulta', f.c, 'date')}${prCampo('ch', 'Hora da consulta', f.ch, 'time')}
    <h3>Saída e volta</h3>
    ${prCampo('s', 'Data de saída', f.s, 'date')}${prSel('hp', 'Período da saída', [['', 'Escolha'], ...PR_PER.map(x => [x, x])], f.hp)}${prCampo('h', 'Hora da saída', f.h, 'time')}<i></i>
    ${prCampo('z', 'Prazo de volta', f.z, 'date')}${prSel('zp', 'Período da volta', [['', 'Escolha'], ...PR_PER.map(x => [x, x])], f.zp)}${prCampo('zh', 'Hora da volta (se combinada)', f.zh, 'time')}<div id="prAvisoPrazo" class="pr-avprazo"></div>
    ${prTemDentes(f.t) ? `<h3>Dentes</h3><div class="c4 pr-fil"><button type="button" aria-pressed="${f.forn === 'c'}" onclick="pr.form.forn='c';prPintar()">Estou enviando as placas</button><button type="button" aria-pressed="${f.forn === 'l'}" onclick="pr.form.forn='l';prPintar()">O laboratório fornece os dentes</button></div>
      <div class="c4">${f.dt.map((d, i) => `<div class="pr-ln dn">${prSel(`dt.${i}.pos`, 'Placa', PR_PLACAS.map(x => [x, x]), d.pos)}${prCampo(`dt.${i}.ma`, 'Marca', d.ma, 'text', 'placeholder="Ex.: TRILUX"')}${prCampo(`dt.${i}.mo`, 'Modelo', d.mo, 'text', 'placeholder="Ex.: T22"')}${prSel(`dt.${i}.co`, 'Cor (escala Vita)', [['', 'Escolha'], ...PR_VITA.map(x => [x, x])], d.co)}${prCampo(`dt.${i}.q`, 'Qtd.', d.q, 'number', 'min="1" inputmode="numeric"')}${prTira('dt', i)}</div>`).join('')}${odB('+ Adicionar placa', "prMaisPlaca()")}</div>` : ''}
    ${prTemGengiva(f.t) ? `<h3>Gengiva</h3>${prSel('gen', 'Cor da gengiva STG (Sistema Tomaz Gomes)', [['', 'Escolha a cor'], ...PR_STG.map(x => [x[0], `${x[0]} · ${x[1]}`]), ['OUTRA', 'Outra, escrever nas observações']], f.gen, 'c2')}` : ''}
    <h3>Indo junto</h3><div class="c4 pr-fil"><button type="button" aria-pressed="${f.tp === 'a'}" onclick="prTipo('a')">Analógica</button><button type="button" aria-pressed="${f.tp === 'd'}" onclick="prTipo('d')">Digital</button></div>
    <div class="c4 pr-its">${PR_ITENS[f.tp].map(n => `<div class="pr-it"><label><input type="checkbox" data-pi="${n}" ${f.i[n] ? 'checked' : ''}>${n}</label><input class="form-input" type="number" min="1" inputmode="numeric" data-pn="${n}" aria-label="Quantidade de ${n}" value="${f.i[n] || ''}" placeholder="Qtd."></div>`).join('')}</div>
    <label class="pr-chk c4"><input type="checkbox" data-pf="wf" ${f.wf ? 'checked' : ''}>Fotos via WhatsApp</label>
    ${f.wf ? `${!lab ? '<div class="c4 pr-mau">Escolha o laboratório para ver quem recebe as fotos.</div>' : ct.length ? prSel('wq', 'Quem recebe as fotos', ct.map((x, i) => [i, `${x.n} · ${x.w}`]), f.wq, 'c2') : '<div class="c4 pr-mau">Este laboratório ainda não tem WhatsApp cadastrado. Cadastre em Laboratórios.</div>'}
      <div class="c4"><label class="pr-arq" style="${PF_BTN_PRI}">Escolher fotos<input type="file" accept="image/*" multiple onchange="prNovaFotos(this)"></label><div class="pr-fts" id="prThumbs"></div><p class="pr-peq" id="prThumbsTxt"></p></div>` : ''}
    ${f.tp === 'a' ? `<h3>Moldeiras</h3><div class="c4">${f.mold.map((m, i) => `<div class="pr-ln mn">${prSel(`mold.${i}.t`, 'Tipo', PR_MOLD.map(x => [x, x]), m.t)}${prCampo(`mold.${i}.n`, 'Número ou modelo', m.n, 'text', 'placeholder="Ex.: 2"')}${prSel(`mold.${i}.a`, 'Arcada', [['Superior', 'Superior'], ['Inferior', 'Inferior']], m.a)}${prCampo(`mold.${i}.q`, 'Qtd.', m.q, 'number', 'min="1" inputmode="numeric"')}${prTira('mold', i)}</div>`).join('') || '<p class="pr-peq">Nenhuma moldeira nesta ordem.</p>'}${odB('+ Adicionar moldeira', "pr.form.mold.push({t:'ORTO',n:'',a:'Superior',q:1});prPintar()")}</div>` : ''}
    ${prCampo('ou', 'Outro item', f.ou, 'text', 'placeholder="Escreva o que mais vai"', 'c4')}
    <label class="pr-c c4"><span>Observações (cor, marca e plataforma do implante, dentes)</span><textarea class="form-textarea" rows="3" data-pf="o">${prE(f.o)}</textarea></label>
    <label class="pr-chk c4"><input type="checkbox" data-pf="des" ${f.des ? 'checked' : ''}>Limpeza e desinfecção feitas antes do envio</label>
    <div class="c4 pr-fim"><span class="pr-mau" id="prErro" role="alert"></span>${odB('Gerar ordem de serviço', 'prGerar()', true)}</div></div>`;
}
function prTipo(tp) { const f = pr.form; if (f.tp === tp) return; f.tp = tp; f.i = {}; prPintar(); }
function prMaisPlaca() { const f = pr.form, a = f.dt[0]; f.dt.push({ pos: PR_PLACAS[Math.min(f.dt.length, 3)], ma: a?.ma || '', mo: '', co: a?.co || '', q: 1 }); prPintar(); }
function prPacBusca() {
  const box = document.getElementById('prPacSug'), f = pr.form;
  if (!box) return;
  const q = prNorm(f.p);
  if (f.pid || !q) { box.hidden = true; return; }
  const l = (pr.pacs || []).filter(p => prNorm(p.n).includes(q)).slice(0, 8);
  box.innerHTML = l.map(p => `<button type="button" onclick="prPacEscolher('${prE(p.id)}')"><b>${prE(p.n)}</b><small>${prE(p.x)}</small></button>`).join('') || `<div>${pr.pacs ? 'Ninguém com esse nome no cadastro. Cadastre o paciente primeiro, em Pacientes.' : 'Buscando...'}</div>`;
  box.hidden = false;
}
document.addEventListener('click', e => { const b = document.getElementById('prPacSug'); if (b && !e.target.closest('#prPacSug, #prPac')) b.hidden = true; });
function prPacEscolher(id, nome) {
  const f = pr.form, p = nome ? { id, n: nome } : pr.pacs.find(x => x.id === id), a = prProxima(id);
  f.pid = id; f.p = p.n; f.k = '';
  f.c = a?.data || ''; f.ch = a?.hora || ''; f.ag = a?.id || '';
  prPintar();
}
// Tudo o que se digita na ordem fica em pr.form, então redesenhar a tela não perde nada
document.addEventListener('input', e => {
  const el = e.target, f = pr.form;
  if (!f || !el.closest?.('#prContent')) return;
  const er = document.getElementById('prErro'); if (er) er.textContent = '';
  const { pf, pi, pn } = el.dataset;
  if (pi) { f.i[pi] = el.checked ? 1 : 0; document.querySelectorAll('#prContent [data-pn]').forEach(x => { if (x.dataset.pn === pi) x.value = el.checked ? 1 : ''; }); return; }
  if (pn) { f.i[pn] = Math.max(0, Math.round(+el.value) || 0); document.querySelectorAll('#prContent [data-pi]').forEach(x => { if (x.dataset.pi === pn) x.checked = f.i[pn] > 0; }); return; }
  if (!pf) return;
  const [k, i, c] = pf.split('.');
  if (c) { f[k][i][c] = el.value; return; }
  const v = el.type === 'checkbox' ? el.checked : el.value, por = (campo, x) => { f[campo] = x; const y = document.querySelector(`#prContent [data-pf="${campo}"]`); if (y) y.value = x; };
  if (k === 'ts') { f.te = v === '+'; f.t = f.te ? '' : v; prPintar(); if (f.te) document.querySelector('#prContent input[data-pf="t"]')?.focus(); return; }
  if (k === 't') { // escrevendo: só redesenha quando o nome passa a pedir (ou deixa de pedir) dentes ou gengiva, e o cursor fica onde estava
    const pede = t => `${prTemDentes(t)}${prTemGengiva(t)}`, antes = pede(f.t), ponto = el.selectionStart;
    f.t = v;
    if (pede(v) !== antes) { prPintar(); const y = document.querySelector('#prContent input[data-pf="t"]'); y?.focus(); y?.setSelectionRange(ponto, ponto); }
    return;
  }
  f[k] = v;
  if (k === 'por' && v === '+') { f.por = ''; prGente(n => { pr.form.por = n; prPintar(); }); el.value = ''; return; }
  if (k === 'h' && v) por('hp', prPerDe(v)); else if (k === 'zh' && v) por('zp', prPerDe(v));
  else if (k === 'hp' && f.h && prPerDe(f.h) !== v) por('h', ''); else if (k === 'zp' && f.zh && prPerDe(f.zh) !== v) por('zh', '');
  else if (k === 'c' || k === 'ch') f.ag = '';
  else if (k === 's' && v && +prLab(f.l)?.d) por('z', prMais(v, +prLab(f.l).d));
  else if (k === 'l') { f.wq = 0; if (f.s && +prLab(v)?.d) f.z = prMais(f.s, +prLab(v).d); prPintar(); }
  else if (['wf', 'k'].includes(k)) { prPintar(); }
  prAvisoPrazo();
});
function prAvisoPrazo() {
  const el = document.getElementById('prAvisoPrazo'), f = pr.form;
  if (!el) return;
  if (!f.z) { el.innerHTML = ''; return; }
  const n = f.c ? prDif(f.z, f.c) : null, fer = fluxoFeriados(f.z)[0], dom = prDia(f.z).getDay() === 0;
  el.innerHTML = (f.s && prDif(f.s, f.z) < 0 ? '<span class="pr-mau">O prazo está antes da saída.</span>' : n === null ? '<span class="pr-peq">Sem consulta marcada para comparar.</span>' : n < 0 ? `<span class="pr-mau">O trabalho volta ${prPl(-n, 'dia', 'dias')} depois da consulta. Mude o prazo ou a consulta.</span>` : n === 0 ? '<span class="pr-mau">Volta no dia da consulta, sem folga.</span>' : `<span class="pr-bom">Volta ${prPl(n, 'dia', 'dias')} antes da consulta.</span>`)
    + (dom || fer ? `<br><span class="pr-lar">O prazo cai em ${fer ? prE(fer.nome) : 'um domingo'}.</span>` : '');
}
function prErroForm(f) {
  if (!f.pid) return f.p.trim() ? 'Escolha o paciente na lista do cadastro.' : 'Falta o paciente.';
  if (!prLab(f.l)) return 'Falta o laboratório.';
  if (f.k === '+' && !f.kn.trim()) return 'Falta o nome do caso.';
  if (!f.m.trim()) return 'Falta o que está sendo enviado.';
  if (!f.t.trim()) return 'Falta o trabalho solicitado.';
  if (!f.por) return 'Falta quem está enviando.';
  if (!f.s || !(f.h || f.hp)) return 'Falta a data e o período ou a hora da saída.';
  if (!f.z) return 'Falta o prazo de volta.';
  if (prDif(f.s, f.z) < 0) return 'O prazo está antes da saída.';
  if (prTemDentes(f.t) && (!f.dt.length || f.dt.some(x => !x.ma.trim() || !x.mo.trim() || !x.co))) return 'Falta marca, modelo ou cor dos dentes.';
  if (prTemGengiva(f.t) && !f.gen) return 'Falta a cor da gengiva.';
  if (prTemGengiva(f.t) && f.gen === 'OUTRA' && !f.o.trim()) return 'Escreva a cor da gengiva nas observações.';
  if (f.tp === 'a' && f.mold.some(x => !x.n.trim())) return 'Falta o número ou modelo da moldeira.';
  if ([...f.mold, ...f.dt].some(x => !(+x.q >= 1))) return 'Confira as quantidades: o mínimo é 1.';
  if (!f.des) return 'Confirme a desinfecção antes do envio.';
  return '';
}
async function prGerar() {
  const f = pr.form, er = prErroForm(f);
  document.getElementById('prErro').textContent = er;
  if (er) return;
  const lab = prLab(f.l), U = toUpperNoAccent, i = Object.entries(f.i).filter(x => x[1]);
  if (f.ou.trim()) i.push([U(f.ou.trim()), 1]);
  const o = { id: f.id, pid: f.pid, p: f.p, k: f.k === '+' ? U(f.kn.trim()) : f.k, lab: lab.id, labN: lab.n, t: f.te ? U(f.t.trim()) : f.t, valor: lab.t.find(x => prNorm(x.n) === prNorm(f.t))?.v ?? null, m: U(f.m.trim()), tp: f.tp, por: f.por, s: f.s, h: f.h, hp: f.hp, z: f.z, zh: f.zh, zp: f.zp, c: f.c, ch: f.ch, ag: f.ag,
    i, mold: f.tp === 'a' ? f.mold.map(x => ({ ...x, n: U(x.n.trim()), q: +x.q })) : [], dt: prTemDentes(f.t) ? f.dt.map(x => ({ ...x, ma: U(x.ma.trim()), mo: U(x.mo.trim()), q: +x.q })) : null, forn: f.forn, gen: prTemGengiva(f.t) ? f.gen : '', o: U(f.o.trim()), des: true, wf: f.wf, wq: f.wf ? prContatos(lab)[f.wq]?.w || '' : '', criadoEm: new Date().toISOString() };
  const n = await prSalvar(() => prNumerar(o));
  if (!n) return;
  const fotos = f.wf ? pr.fotos : [];
  pr.fotos = []; pr.form = null;
  toast(`Ordem ${n} criada ✓`);
  prAviso(); prVer(n);
  if (fotos.length) prEnviarFotos(n, fotos);
}
// O número é a própria chave da linha: se outro aparelho usou o mesmo, o banco recusa (409) e tenta o seguinte
async function prNumerar(o) {
  await prCarregar();
  const ja = pr.os.find(x => x.id === o.id); // a internet caiu depois de gravar e ele tocou de novo
  if (ja) return ja.n;
  const ano = orcHojeISO().slice(0, 4);
  let num = Math.max(0, ...pr.os.filter(x => x.n.startsWith(ano + '-')).map(x => +x.n.slice(5))) + 1;
  for (let t = 0; t < 30; t++, num++) {
    const n = `${ano}-${String(num).padStart(3, '0')}`;
    try { await prPor('prot:os:' + n, { ...o, n }); return n; } catch (e) { if (!/Supabase 409/.test(e.message)) throw e; }
  }
  throw new Error('não consegui um número livre. Tente de novo');
}

/* ---------- Folha ORDEM DE SERVIÇO ---------- */
// O histórico começa na metade da folha A4 (148,5 mm menos a margem de 14 mm = 508 px)
const PR_CSS = `
  .doc-a4 .pr-folha { display:flex; flex-direction:column; min-height:970px; font-size:12px; line-height:1.4; }
  .doc-a4 .pr-cima { min-height:508px; box-sizing:border-box; padding-bottom:10px; }
  .doc-a4 .pr-folha .header { margin-bottom:12px; padding-bottom:10px; }
  .doc-a4 .pr-folha .header-right { line-height:1.55; }
  .doc-a4 .pr-tit { display:flex; justify-content:space-between; align-items:baseline; margin-bottom:8px; }
  .doc-a4 .pr-tit .doc-title { font-size:20px; font-weight:400; margin:0; } .doc-a4 .pr-tit b { font-size:17px; }
  .doc-a4 .pr-folha .info-grid { gap:3px 14px; padding:9px 12px; margin-bottom:8px; line-height:1.45; }
  .doc-a4 .pr-l { padding:4px 0; border-bottom:1px solid #eee; overflow-wrap:anywhere; } .doc-a4 .pr-l > b { color:#555; font-weight:600; }
  .doc-a4 .pr-gv { font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:.1em; color:#94733a; margin-bottom:3px; }
  .doc-a4 table.pr-hi { width:100%; border-collapse:collapse; font-size:12px; }
  .doc-a4 table.pr-hi th { text-align:left; font-size:11px; color:#555; border-bottom:2px solid #111; padding:4px 6px; }
  .doc-a4 table.pr-hi td { height:35px; padding:3px 6px; border-bottom:1px solid #ccc; vertical-align:middle; }
  .doc-a4 table.pr-hi tr.at td { background:#f3ebdb; font-weight:700; }
  .doc-a4 .pr-rc { display:flex; gap:6px; align-items:flex-end; margin-top:auto; padding-top:18px; } .doc-a4 .pr-rc i { flex:1; border-bottom:1px solid #333; height:18px; } .doc-a4 .pr-rc i.c { flex:0 0 96px; }`;
const prCurta = s => s ? s.split('-').reverse().join('/').replace(/20(\d\d)$/, '$1') : '--';
const prHist = o => prVivas().filter(x => x.pid === o.pid && x.k === o.k && prOrdem(x, o) <= 0 || x === o).sort((a, b) => prOrdem(b, a));
function prFolha(o) {
  const c = prConsulta(o), h = prHist(o), junto = [...prVai(o).map(([a, b]) => `${prE(a)} (${b})`), ...(o.wf ? ['Fotos via WhatsApp'] : [])].join('; ');
  const grade = [['Laboratório', prLabNome(o)], ['Paciente', o.p], ['Trabalho solicitado', o.t], ['Caso', o.k], ['Material enviado', o.m], ['Enviado por', o.por], ['Saída', formatDate(o.s) + (o.h || o.hp ? ', ' + prQd(o.h, o.hp) : '')], ['Volta até', formatDate(o.z) + (o.zp || o.zh ? ', ' + prQd(o.zh, o.zp) : '')]];
  return `<div class="pr-folha"><div class="pr-cima">${solCabecalho(formatDate(o.s))}
    <div class="pr-tit"><div class="doc-title">Ordem de serviço${o.canc ? ' (cancelada)' : ''}</div><b>Nº ${o.n}</b></div>
    <div class="info-grid">${grade.map(([a, b]) => `<div><span class="label">${a}:</span> <b>${prE(b)}</b></div>`).join('')}<div style="grid-column:1/-1"><span class="label">Próxima consulta do paciente:</span> <b>${c.c ? `${prDS(c.c)}, ${formatDate(c.c)}${c.ch ? ', às ' + prE(c.ch) : ''}` : 'não marcada'}</b></div></div>
    ${o.dt ? `<div class="pr-l"><b>Dentes${o.forn === 'c' ? ', placas enviadas pela clínica' : ', fornecidos pelo laboratório'}:</b> ${o.dt.map(d => `${d.pos.toLowerCase()} ${prE(d.ma)} ${prE(d.mo)}, cor ${prE(d.co)}, ${prPl(+d.q, 'placa', 'placas')}`).join('; ')}</div>` : ''}
    ${o.gen ? `<div class="pr-l"><b>Cor da gengiva STG:</b> ${prE(o.gen === 'OUTRA' ? 'ver observações' : o.gen)}${PR_STG.find(x => x[0] === o.gen) ? ' · ' + PR_STG.find(x => x[0] === o.gen)[1] : ''}</div>` : ''}
    <div class="pr-l"><b>Indo junto:</b> ${junto || 'nada'}</div>${o.o ? `<div class="pr-l"><b>Observações:</b> ${prE(o.o)}</div>` : ''}</div>
    <div class="pr-gv">Histórico das ordens de serviço</div>
    <table class="pr-hi"><thead><tr><th style="width:13%">OS</th><th>Trabalho</th><th style="width:16%">Saiu da clínica</th><th style="width:16%">Prazo de volta</th><th style="width:15%">Voltou</th></tr></thead><tbody>${h.map(x => `<tr ${x === o ? 'class="at"' : ''}><td>${x.n}</td><td>${prE(x.t)}${x.lab !== o.lab ? ` (${prE(prLabNome(x))})` : ''}</td><td>${prCurta(x.s)}</td><td>${prCurta(x.z)}</td><td>${x.r ? prCurta(x.r.d) : x === o ? 'Esta ordem' : 'Não voltou'}</td></tr>`).join('')}${'<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td></tr>'.repeat(Math.max(0, 10 - h.length))}</tbody></table>
    <div class="pr-rc">Recebido pelo laboratório: <i></i> Data: <i class="c"></i> Hora: <i class="c"></i></div></div>`;
}
const prPdf = n => { const o = prAcha(n); return mostrarPdf(abrirJanelaPdf('Gerando o PDF...'), solDocHtml('Ordem de serviço ' + n, prFolha(o)).replace('</style>', PR_CSS + '</style>'), `Ordem de serviço ${n} - ${o.p}`, { umaFolha: true }); };
function prHtmlOrdem(o) {
  const aberta = !o.r && !o.canc;
  return `<div class="pr-topo"><div class="pr-quem"><b>OS ${o.n} · ${prE(o.p)}</b>${prE(o.t)}<small>${prE(o.k)} · ${prE(prLabNome(o))}</small></div>${odB('Ver todas', "prIr('ordens')")}</div>
    ${prLinha(o).replace('pr-os"', 'pr-os pr-so"')}
    <div class="pr-ac pr-esq">${odB('Imprimir ou baixar PDF', `prPdf('${o.n}')`, true)}${aberta ? odB('Dar baixa', `prBaixa('${o.n}')`, true) + (prEst(o) === 'a' ? odB('Cobrar', `prCobrar('${o.n}')`) : '') : ''}${prFaltas(o).length ? odB('As peças voltaram', `prPecas('${o.n}')`, true) : ''}${o.canc ? '' : odB(o.fs?.length ? 'Enviar mais fotos' : 'Enviar fotos', `prEnviarFotos('${o.n}')`)}${o.fs?.length ? odB('Ver fotos enviadas', `prVerFotos('${o.n}')`) : ''}
      ${aberta ? odB('Mudar prazo', `prPrazo('${o.n}')`) + odB('Cancelar ordem', `prCancelar('${o.n}')`) : ''}${o.r ? odB('Desfazer a baixa', `prDesfazer('${o.n}')`) : ''}</div>
    ${o.prazos?.length ? `<p class="pr-peq">Prazos anteriores: ${o.prazos.map(x => `${formatDate(x.z)}${x.mot ? ` (${prE(x.mot)})` : ''}`).join(', ')}.</p>` : ''}
    <p class="pr-peq">Imprima duas vias: uma vai na caixa, a outra volta para a clínica com o recebido preenchido.</p>
    <div class="pr-papel" id="prPapel"></div>`;
}
// No celular a folha inteira aparece reduzida; para ler de perto, o PDF
function prAjustarFolha() { const p = document.getElementById('prPapel'); if (p) p.firstElementChild.style.zoom = Math.min(1, (p.clientWidth - (p.clientWidth < 600 ? 20 : 80)) / 658); }
addEventListener('resize', prAjustarFolha);

/* ---------- Baixa, prazo, cancelar ---------- */
const prVal = id => document.getElementById(id)?.value ?? '';
const prGenteSel = id => `<select class="form-select" id="${id}" onchange="if(this.value==='+'){this.value='';prGente(n=>{const s=document.getElementById('${id}');if(s){s.insertAdjacentHTML('afterbegin',prOp(n,n,n));s.value=n;}})}">${[['', 'Escolha'], ...prEquipe().map(x => [prPessoa(x), prPessoa(x)]), ['+', '+ Adicionar pessoa']].map(([a, b]) => prOp(a, b, prEquipe().length === 1 ? prPessoa(prEquipe()[0]) : '')).join('')}</select>`;
const prErroJan = t => `<div class="pr-mau" id="prJErro" role="alert">${t || ''}</div>`;
const prJErro = t => { document.getElementById('prJErro').textContent = t; };
function prBaixa(n) {
  const o = prAcha(n), v = prVai(o);
  finOverlay('prBaixaOv', `Dar baixa · ${prE(o.p)}`, `<div class="pr-jan"><div>${prE(o.t)} · ${prE(prLabNome(o))} · OS ${n}</div>
    <div class="pr-2"><label class="pr-c"><span>Data que chegou</span><input class="form-input" type="date" id="prBd" value="${orcHojeISO()}"></label><label class="pr-c"><span>Hora</span><input class="form-input" type="time" id="prBh" value="${prAgora()}"></label></div>
    <label class="pr-c"><span>Quem recebeu</span>${prGenteSel('prBp')}</label>
    ${v.length ? `<div><b>O que voltou junto</b><p class="pr-peq">Confira peça por peça. Se veio menos, corrija o número.</p>${v.map(([a, b], i) => `<div class="pr-it pr-conf"><label for="prV${i}">${prE(a)}</label><input class="form-input" type="number" min="0" max="${b}" inputmode="numeric" id="prV${i}" data-pv="${i}" value="${b}"><span class="pr-peq">de ${b}</span></div>`).join('')}</div>` : ''}${prErroJan()}</div>`, odB('Confirmar chegada', `prBaixaOk('${n}')`, true));
}
async function prBaixaOk(n) {
  const o = prAcha(n), d = prVal('prBd'), h = prVal('prBh'), por = prVal('prBp');
  if (!d || !h) return prJErro('Falta a data ou a hora.');
  if (d < o.s) return prJErro(`A data está antes da saída (${formatDate(o.s)}).`);
  if (d > orcHojeISO()) return prJErro('A data está no futuro.');
  if (!por) return prJErro('Falta quem recebeu.');
  const falta = [], campos = [...document.querySelectorAll('#prBaixaOv [data-pv]')];
  for (const x of campos) { const [nome, q] = prVai(o)[x.dataset.pv], veio = x.value === '' ? NaN : Math.round(+x.value); if (!(veio >= 0 && veio <= q)) return prJErro(`Confira a quantidade de ${nome}: de 0 a ${q}.`); if (veio < q) falta.push([nome, q - veio]); }
  if (!await prMudarOS(n, x => x.r || x.canc ? false : void (x.r = { d, h, por, falta, em: new Date().toISOString() }), 'Chegada registrada ✓')) return;
  document.getElementById('prBaixaOv')?.remove(); prPintarTudo();
}
async function prPecas(n) {
  const o = prAcha(n);
  if (!await ovConfirmar(`Confirmar que voltou o que faltava?\n\n${prFaltas(o).map(x => `${x[1]} ${x[0]}`).join('\n')}`)) return;
  if (await prMudarOS(n, x => { if (!x.r) return false; x.r.faltou = x.r.falta; x.r.falta = []; x.r.pecasEm = new Date().toISOString(); }, 'Peças conferidas ✓')) prPintarTudo();
}
async function prDesfazer(n) {
  if (!await ovConfirmar('Desfazer a baixa? A ordem volta a contar como se ainda estivesse no laboratório.')) return;
  if (await prMudarOS(n, x => { if (!x.r) return false; (x.baixasDesfeitas = x.baixasDesfeitas || []).push({ ...x.r, desfeitaEm: new Date().toISOString() }); delete x.r; }, 'Baixa desfeita ✓')) prPintarTudo();
}
function prPrazo(n) {
  const o = prAcha(n);
  finOverlay('prPrazoOv', 'Mudar o prazo', `<div class="pr-jan"><div>${prE(o.p)} · ${prE(o.t)}<br>Prazo de hoje: <b>${formatDate(o.z)}</b>. Ele continua registrado.</div>
    <div class="pr-2"><label class="pr-c"><span>Novo prazo de volta</span><input class="form-input" type="date" id="prZd" value="${o.z}"></label><label class="pr-c"><span>Período</span><select class="form-select" id="prZp">${prOp('', 'Escolha', o.zp)}${PR_PER.map(x => prOp(x, x, o.zp)).join('')}</select></label></div>
    <label class="pr-c"><span>Motivo (se quiser)</span><input class="form-input" id="prZm" placeholder="Ex.: laboratório pediu mais dias"></label>${prErroJan()}</div>`, odB('Salvar prazo', `prPrazoOk('${n}')`, true));
}
async function prPrazoOk(n) {
  const o = prAcha(n), z = prVal('prZd'), zp = prVal('prZp'), mot = prVal('prZm').trim();
  if (!z) return prJErro('Falta a data.');
  if (z < o.s) return prJErro(`O prazo está antes da saída (${formatDate(o.s)}).`);
  if (z === o.z && zp === (o.zp || '')) return prJErro('É o mesmo prazo de hoje.');
  if (!await prMudarOS(n, x => { if (x.r || x.canc) return false; if (z !== x.z) (x.prazos = x.prazos || []).push({ z: x.z, zp: x.zp, zh: x.zh, mot, em: new Date().toISOString() }); x.z = z; x.zp = zp; x.zh = ''; }, 'Prazo mudado ✓')) return;
  document.getElementById('prPrazoOv')?.remove(); prPintarTudo();
}
function prCancelar(n) {
  const o = prAcha(n);
  finOverlay('prCancOv', 'Cancelar ordem', `<div class="pr-jan"><div>OS ${n} · ${prE(o.p)} · ${prE(o.t)}<br>A ordem sai da régua e continua guardada em Todas as ordens, com o motivo.</div>
    <label class="pr-c"><span>Motivo</span><input class="form-input" id="prCm" placeholder="Ex.: dentes errados na ordem"></label><label class="pr-chk"><input type="checkbox" id="prCr">Abrir uma ordem nova já com estes dados, para corrigir</label>${prErroJan()}</div>`, odB('Cancelar a ordem', `prCancelarOk('${n}')`, true));
  document.querySelectorAll('#prCancOv button').forEach(b => { if (b.textContent.trim() === 'Cancelar') b.textContent = 'Fechar'; });
}
async function prCancelarOk(n) {
  const mot = prVal('prCm').trim(), refazer = document.getElementById('prCr').checked;
  if (!mot) return prJErro('Falta o motivo.');
  if (!await prMudarOS(n, x => x.r || x.canc ? false : void (x.canc = { mot, em: new Date().toISOString() }), 'Ordem cancelada ✓')) return;
  document.getElementById('prCancOv')?.remove();
  prPintarTudo();
  if (!refazer) return;
  const o = prAcha(n), base = prFormNovo(), nomes = PR_ITENS[o.tp], ct = prContatos(prLab(o.lab)), tem = prCasos(o.pid).includes(o.k);
  pr.form = { ...base, pid: o.pid, p: o.p, k: tem ? o.k : '+', kn: tem ? '' : o.k, l: prLab(o.lab)?.arq ? '' : o.lab, t: o.t, te: !prLab(o.lab)?.t.some(x => x.n === o.t), m: o.m, tp: o.tp, por: o.por, s: o.s, h: o.h, hp: o.hp, z: o.z, zh: o.zh, zp: o.zp, c: o.c, ch: o.ch, ag: o.ag, i: Object.fromEntries(o.i.filter(x => nomes.includes(x[0]))), ou: o.i.filter(x => !nomes.includes(x[0])).map(x => x[0]).join(', '),
    mold: structuredClone(o.mold || []), dt: o.dt ? structuredClone(o.dt) : base.dt, forn: o.forn, gen: o.gen, o: o.o, wf: o.wf, wq: Math.max(0, ct.findIndex(c => c.w === o.wq)) };
  setView('proteses'); prIr('nova');
}

/* ---------- WhatsApp do laboratório ---------- */
const prMsgCobrar = o => `Olá! Aqui é do consultório do Dr. Cádes Viana.\n\nA ordem de serviço ${o.n} (${o.t.toLowerCase()}), paciente ${o.p}, foi enviada no dia ${formatDate(o.s)} e tinha volta combinada para o dia ${formatDate(o.z)}, e ainda não chegou.\n\nPode me confirmar a data de entrega?`;
function prCobrar(n) {
  const o = prAcha(n), l = prLab(o.lab), w = prNumOk(l?.w) ? l.w : (l?.ct || []).find(c => prNumOk(c.w))?.w;
  if (!w) { ovAviso(`${prLabNome(o)} ainda não tem WhatsApp cadastrado. Cadastre em Laboratórios.`); return; }
  finOverlay('prCobrarOv', 'Cobrar o laboratório', `<div class="pr-jan" data-keep-case><div>${prE(l.n)} · ${prE(w)}</div><label class="pr-c"><span>Mensagem</span><textarea class="form-textarea" id="prCob" rows="9">${prE(prMsgCobrar(o))}</textarea></label><p class="pr-peq">O WhatsApp abre com o texto pronto. Você confere e envia.</p></div>`, odB('Abrir o WhatsApp', `prCobrarOk('${n}','${prNum(w)}')`, true));
}
function prCobrarOk(n, w) {
  window.open(prWa(w, prVal('prCob')), '_blank');
  document.getElementById('prCobrarOv')?.remove();
  prMudarOS(n, x => { (x.cob = x.cob || []).push(new Date().toISOString()); }).then(ok => ok && prPintarTudo());
}

/* ---------- Fotos ---------- */
// Diminui para 2000 px, sem mexer na cor, e a localização gravada pelo celular não vai junto
async function prFoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    await img.decode();
    const f = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * f); c.height = Math.round(img.naturalHeight * f);
    const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height); cx.drawImage(img, 0, 0, c.width, c.height);
    return { id: uid(), d: c.toDataURL('image/jpeg', 0.9) };
  } catch (_) { throw new Error(`Não consegui abrir "${file.name}". Use uma foto em JPG ou PNG.`); }
  finally { URL.revokeObjectURL(url); }
}
async function prLerFotos(input, lista, pintar) {
  const files = [...input.files]; input.value = '';
  for (const f of files) {
    if (lista.length >= PR_MAX_FOTOS) { toast(`Vão até ${PR_MAX_FOTOS} fotos por vez`, 'warning'); break; }
    try { lista.push(await prFoto(f)); pintar(); } catch (e) { toast(e.message, 'warning'); }
  }
}
const prMini = (l, tirar) => l.map((x, i) => `<div><img src="${x.d}" alt="Foto ${i + 1}"><button type="button" aria-label="Tirar foto ${i + 1}" onclick="${tirar}('${x.id}')">×</button></div>`).join('');
const prNovaFotos = input => prLerFotos(input, pr.fotos, prThumbs);
function prThumbs() {
  const el = document.getElementById('prThumbs'); if (!el) return;
  el.innerHTML = prMini(pr.fotos, 'prTirarNova');
  document.getElementById('prThumbsTxt').textContent = pr.fotos.length ? `${prPl(pr.fotos.length, 'foto', 'fotos')}. Ao gerar a ordem, a janela de envio abre com ${pr.fotos.length > 1 ? 'elas prontas' : 'ela pronta'}.` : 'Se as fotos ainda não estiverem prontas, gere a ordem e envie depois pelo botão Enviar fotos, na régua.';
}
function prTirarNova(id) { pr.fotos = pr.fotos.filter(x => x.id !== id); prThumbs(); }

let prEnv = null; // envio aberto: as fotos sobem assim que são escolhidas, para o toque em Enviar já abrir o WhatsApp com o link valendo
const prMsgFotos = (o, tipo, tk) => `Olá! Aqui é do consultório do Dr. Cádes Viana.\n\nSeguem as fotos ${tipo}.\nPaciente: ${o.p}\nOrdem de serviço: ${o.n} (${o.t.toLowerCase()})\n\nVer as fotos: ${location.origin}/fotos.html?t=${tk}\nO link vale por ${PR_LINK_DIAS} dias.`;
function prEnviarFotos(n, prontas = []) {
  const o = prAcha(n), ct = prContatos(prLab(o.lab)).filter(c => prNumOk(c.w));
  if (!ct.length) { ovAviso(`${prLabNome(o)} ainda não tem WhatsApp cadastrado para receber as fotos. Cadastre em Laboratórios${prontas.length ? ' e depois toque em Enviar fotos na ordem. As fotos escolhidas agora precisam ser escolhidas de novo.' : '.'}`); return; }
  const tk = [...crypto.getRandomValues(new Uint8Array(24))].map(x => x.toString(16).padStart(2, '0')).join('');
  const e = prEnv = { n, pid: o.pid, tk, ct, fotos: prontas, no: new Set(), foi: false, erro: '', rodando: null, expira: Date.now() + PR_LINK_DIAS * 864e5 };
  e.ov = finOverlay('prFotosOv', `Enviar fotos · ${prE(o.p)}`, `<div class="pr-jan" data-keep-case>
    <label class="pr-c"><span>Quem recebe</span><select class="form-select" id="prFq">${ct.map((c, i) => prOp(i, `${c.n} · ${c.w}`, Math.max(0, ct.findIndex(x => x.w === o.wq)))).join('')}</select></label>
    <label class="pr-c"><span>As fotos são</span><select class="form-select" id="prFt" onchange="document.getElementById('prFm').value=prMsgFotos(prAcha('${n}'),this.value,'${tk}')">${PR_FOTOS_DE.map(x => prOp(x, x, '')).join('')}</select></label>
    <div><label class="pr-arq" style="${PF_BTN_SEC}">Escolher fotos<input type="file" accept="image/*" multiple onchange="prLerFotos(this,prEnv.fotos,prEnvPintar)"></label><div class="pr-fts" id="prFv"></div></div>
    <label class="pr-c"><span>Mensagem</span><textarea class="form-textarea" id="prFm" rows="10">${prE(prMsgFotos(o, PR_FOTOS_DE[0], tk))}</textarea></label></div>`, odB('Escolha as fotos primeiro', 'prEnvOk()', true, '', 'prFe'));
  // Fechou sem enviar: apaga o que já tinha subido
  const vigia = setInterval(() => { if (e.ov.isConnected) return; clearInterval(vigia); if (!e.foi) (e.rodando || Promise.resolve()).finally(() => Promise.all([prTirar('protlink:' + tk), ...[...e.no].map(id => prTirar(prChave(e, id)))]).catch(x => console.error('proteses', x))); }, 700);
  prEnvPintar();
}
const prChave = (e, id) => `protfoto:${e.pid}:${e.tk}:${id}`;
const prEnvPronto = e => e.fotos.length > 0 && e.gravado === e.fotos.map(x => x.id).join();
function prEnvPintar() {
  const e = prEnv;
  if (!e?.ov.isConnected || e.foi) return;
  document.getElementById('prFv').innerHTML = prMini(e.fotos, 'prEnvTirar');
  prEnvBotao(e);
  if (!e.rodando && !prEnvPronto(e) && (e.fotos.length || e.no.size)) e.rodando = prEnvSubir(e).finally(() => { e.rodando = null; if (e.ov.isConnected && !e.erro && !prEnvPronto(e) && e.fotos.length) prEnvPintar(); else prEnvBotao(e); });
}
function prEnvBotao(e) {
  const b = document.getElementById('prFe');
  if (!b || e !== prEnv || e.foi) return;
  const q = e.fotos.length, ok = prEnvPronto(e);
  b.disabled = !ok && !(e.erro && q);
  b.style.opacity = b.disabled ? .5 : 1;
  b.textContent = !q ? 'Escolha as fotos primeiro' : ok ? `Enviar ${prPl(q, 'foto', 'fotos')} pelo WhatsApp` : e.erro ? 'Tentar guardar as fotos de novo' : `Guardando ${Math.min(q, e.fotos.filter(x => e.no.has(x.id)).length + 1)} de ${q}...`;
}
async function prEnvSubir(e) {
  e.erro = '';
  try {
    for (let x; e.ov.isConnected && (x = e.fotos.find(y => !e.no.has(y.id)));) { await prPor(prChave(e, x.id), x.d, true); e.no.add(x.id); prEnvBotao(e); }
    if (!e.ov.isConnected) return;
    const ids = e.fotos.map(x => x.id), o = prAcha(e.n);
    await prPor('protlink:' + e.tk, { os: e.n, trabalho: o.t, expira: e.expira, fotos: ids.map(id => prChave(e, id)) }, true);
    e.gravado = ids.join();
    for (const id of [...e.no]) if (!ids.includes(id)) { await prTirar(prChave(e, id)); e.no.delete(id); }
  } catch (x) { console.error('proteses', x); e.erro = x.message; toast('Não consegui guardar as fotos. Confira a internet.', 'danger'); }
}
function prEnvTirar(id) { prEnv.fotos = prEnv.fotos.filter(x => x.id !== id); prEnvPintar(); }
async function prEnvOk() {
  const e = prEnv, c = e.ct[+prVal('prFq')];
  if (!prEnvPronto(e)) { e.erro = ''; return prEnvPintar(); }
  const texto = prVal('prFm'), link = `/fotos.html?t=${e.tk}`;
  if (!texto.includes(link)) return toast('A mensagem está sem o link das fotos. Feche e abra de novo.', 'warning');
  const url = prWa(c.w, texto);
  window.open(url, '_blank');
  e.foi = true;
  e.ov.remove();
  finOverlay('prFotosFim', 'Fotos prontas', `<div class="pr-jan"><div>O WhatsApp abriu na conversa de <b>${prE(c.n)}</b>, ${prE(c.w)}, com a mensagem e o link. Toque em enviar lá.</div><div><a class="pr-link" href="${prE(url)}" target="_blank" rel="noopener">Se não abriu, toque aqui</a></div></div>`, '');
  document.querySelectorAll('#prFotosFim button').forEach(b => { if (b.textContent.trim() === 'Cancelar') b.textContent = 'Fechar'; });
  const reg = { q: e.fotos.length, para: c.n, w: c.w, tk: e.tk, expira: e.expira, chaves: e.fotos.map(x => prChave(e, x.id)), em: new Date().toISOString() };
  if (await prMudarOS(e.n, x => { x.wf = true; (x.fs = x.fs || []).push(reg); })) prPintarTudo();
}
async function prVerFotos(n) {
  const o = prAcha(n), chaves = o.fs.flatMap(x => x.chaves);
  finOverlay('prVerFotosOv', `Fotos enviadas · ${prE(o.p)}`, `<div class="pr-jan">${o.fs.map(x => `<div class="pr-peq">${prPl(x.q, 'foto', 'fotos')} para ${prE(x.para)}, ${formatDate(prISO(new Date(x.em)))}. ${x.expira > Date.now() ? `O link vale até ${formatDate(prISO(new Date(x.expira)))}.` : 'O link já venceu.'}</div>`).join('')}<div id="prVf">Carregando...</div></div>`, '');
  document.querySelectorAll('#prVerFotosOv button').forEach(b => { if (b.textContent.trim() === 'Cancelar') b.textContent = 'Fechar'; });
  for (const k of chaves) {
    const d = await DB.getXray(k).catch(() => null), el = document.getElementById('prVf');
    if (!el) return;
    if (el.textContent === 'Carregando...') el.textContent = '';
    if (d) { const i = new Image(); i.src = d; i.alt = 'Foto enviada'; i.className = 'pr-foto'; el.appendChild(i); }
  }
}

/* ---------- Laboratórios ---------- */
const prAcordo = g => {
  if (!g?.a) return '';
  if (g.a === 'e') return 'O pagamento é feito quando cada trabalho chega.';
  const h = prDia(orcHojeISO()), l = [];
  for (const m of [0, 1]) for (const d of g.a === 'q' ? [g.d1, g.d2] : [g.d1]) { const u = new Date(h.getFullYear(), h.getMonth() + m + 1, 0).getDate(); l.push(new Date(h.getFullYear(), h.getMonth() + m, Math.min(+d, u))); }
  const x = l.filter(x => x >= h).sort((a, b) => a - b)[0];
  return `Próximo pagamento: <b>${x.toLocaleDateString('pt-BR', { weekday: 'long' })}, ${x.toLocaleDateString('pt-BR')}</b>`;
};
function prHtmlLabs() {
  const vistos = pr.labs.filter(l => !!l.arq === pr.arq).sort((a, b) => a.n.localeCompare(b.n)), arq = pr.labs.filter(l => l.arq).length;
  const x = vistos.find(l => l.id === pr.lab) || vistos[0];
  const cab = `<div class="pr-topo"><div class="pr-fil">${vistos.map(l => `<button aria-pressed="${l === x}" onclick="pr.lab='${l.id}';prPintar()">${prE(l.n)}</button>`).join('')}</div><div class="pr-ac">${arq || pr.arq ? odB(pr.arq ? 'Ver os ativos' : `Arquivados (${arq})`, 'pr.arq=!pr.arq;prPintar()') : ''}${odB('+ Novo laboratório', 'prLabNovo()', true)}</div></div>`;
  if (!x) return cab + `<div class="pr-vazio">${pr.arq ? 'Nenhum laboratório arquivado.' : 'Nenhum laboratório cadastrado ainda.'}</div>`;
  const dl = l => `<dl>${l.filter(y => y[1]).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('') || '<dt>Nada preenchido ainda.</dt>'}</dl>`;
  const zap = w => `${prE(w)} ${prNumOk(w) ? `<a class="pr-link" href="${prE(prWa(w))}" target="_blank" rel="noopener">Abrir WhatsApp</a>` : ''}`;
  const site = x.site ? 'https://' + x.site.replace(/^\s*https?:\/\//i, '').trim() : '', ig = normalizeInstagram((x.ig || '').replace(/^.*instagram\.com\//i, '').replace(/[/?].*$/, ''));
  return `${cab}<div class="pr-topo"><h2 class="pr-nome">${prE(x.n)}</h2><div class="pr-ac">${odB('Editar', `prLabEditar('${x.id}')`, true)}${odB(x.arq ? 'Desarquivar' : 'Arquivar', `prLabArquivar('${x.id}')`)}</div></div>
    <div class="pr-duas"><div><h3>Contato</h3>${dl([['WhatsApp', x.w && zap(x.w)], ['Telefone', prE(x.tel)], ['E-mail', x.mail && `<a class="pr-link" href="mailto:${prE(x.mail)}">${prE(x.mail)}</a>`], ['Endereço', prE(x.end)], ['Site', site && `<a class="pr-link" href="${prE(site)}" target="_blank" rel="noopener">${prE(x.site)}</a>`], ['Instagram', ig && `<a class="pr-link" href="https://instagram.com/${prE(encodeURIComponent(ig))}" target="_blank" rel="noopener">@${prE(ig)}</a>`], ['Prazo comum', x.d ? prPl(+x.d, 'dia', 'dias') : '']])}
      <h3>WhatsApp para receber fotos</h3>${(x.ct || []).length ? dl(x.ct.map(c => [prE(c.n), zap(c.w)])) : `<p class="pr-peq">${x.w ? 'Nenhum contato separado. As fotos vão para o WhatsApp do laboratório.' : 'Nenhum contato ainda.'}</p>`}
      ${x.av ? `<h3>Agendamento e coletas</h3><p class="pr-av">${prE(x.av)}</p>` : ''}
      <h3>Pagamento</h3>${dl([['Financeiro', x.fw ? `${x.fn ? prE(x.fn) + '<br>' : ''}${zap(x.fw)}` : prE(x.fn)], ['Razão social', prE(x.rs)], ['CNPJ ou CPF', prE(x.cnpj)], ['Banco', prE(x.banco)], ['Agência', prE(x.ag)], ['Conta corrente', prE(x.cc)], ['Pix', prE(x.pix)]])}
      <h3>Acordo de pagamento</h3>${x.pg?.a ? `${dl([['Combinado', PR_ACORDO[x.pg.a]], ['Data de pagamento', x.pg.a === 'e' ? '' : x.pg.a === 'q' ? `Dia ${x.pg.d1} e dia ${x.pg.d2}` : `Dia ${x.pg.d1}`], ['Observação', prE(x.pg.o)]])}<p class="pr-prox">${prAcordo(x.pg)}</p>` : '<p class="pr-peq">Ainda não preenchido.</p>'}</div>
    <div><h3>Tabela de trabalhos</h3>${x.ob ? `<p class="pr-av"><b>Observação:</b> ${prE(x.ob)}</p>` : ''}<table class="pr-tab"><thead><tr><th>Trabalho</th><th>Valor</th></tr></thead><tbody>${x.t.map((a, i) => `${i && prGrupo(x.t, a) === prGrupo(x.t, x.t[i - 1]) || !prGrupo(x.t, a) ? '' : `<tr><th colspan="2" class="pr-gr">${prE(prGrupo(x.t, a))}</th></tr>`}<tr><td>${prE(a.n)}</td><td>${a.v == null ? '<span class="pr-peq">sem valor</span>' : orcFmtBRL(a.v)}</td></tr>`).join('')}</tbody></table>
      <p class="pr-peq">Se o preço mudar, as ordens antigas mantêm o valor do dia.</p><h3>Tabela em PDF</h3>${x.pdf ? `<p>${prE(x.pdf.nome)} <small class="pr-peq">anexado em ${formatDate(prISO(new Date(x.pdf.em)))}</small></p>${odB('Abrir', `prPdfLab('${x.id}')`)}` : '<p class="pr-peq">Nenhum arquivo. Toque em Editar para anexar.</p>'}</div></div>`;
}
function prLabNovo() { pr.lf = { id: uid(), novo: true, n: '', d: '', t: PR_TIPOS.map(n => ({ n, v: null })), ct: [], pg: { a: '', d1: 5, d2: 20, o: '' } }; setView('proteses'); prIr('labs'); }
function prLabEditar(id) { pr.lf = { ...structuredClone(prLab(id)), novo: false }; pr.lf.pg = pr.lf.pg || { a: '', d1: 5, d2: 20, o: '' }; prPintar(); window.scrollTo(0, 0); }
const prLC = (k, rot, extra = '', cls = '') => { const [a, i, c] = k.split('.'), v = c ? pr.lf[a][i][c] : i ? pr.lf[a][i] : pr.lf[a]; return `<label class="pr-c ${cls}"><span>${rot}</span><input class="form-input" data-pl="${k}" value="${prE(v ?? '')}" autocomplete="off" ${extra}></label>`; };
function prHtmlLabForm() {
  const f = pr.lf, dias = Array.from({ length: 31 }, (_, i) => [i + 1, `Dia ${i + 1}`]), sel = (k, rot, ops, v, cls = '') => `<label class="pr-c ${cls}"><span>${rot}</span><select class="form-select" data-pl="${k}">${ops.map(([a, b]) => prOp(a, b, v)).join('')}</select></label>`;
  return `<div class="pr-topo"><h2 class="pr-nome">${f.novo ? 'Novo laboratório' : 'Editar laboratório'}</h2></div><div class="pr-form">
    ${prLC('n', 'Nome do laboratório', '', 'c2')}${prLC('w', 'WhatsApp', 'type="tel" placeholder="(61) 90000-0000"')}${prLC('tel', 'Telefone', 'type="tel"')}
    ${prLC('end', 'Endereço completo', '', 'c4')}${prLC('site', 'Site', 'data-keep-case autocapitalize="off"', 'c2')}${prLC('ig', 'Instagram', 'data-keep-case autocapitalize="off"')}${prLC('d', 'Prazo comum (dias)', 'type="number" min="1" inputmode="numeric"')}
    ${prLC('mail', 'E-mail', 'type="email" data-keep-case autocapitalize="off"', 'c2')}<label class="pr-c c4"><span>Agendamento e coletas (avisos do laboratório)</span><textarea class="form-textarea" rows="3" data-pl="av">${prE(f.av)}</textarea></label>
    <h3>WhatsApp para receber fotos</h3><div class="c4">${f.ct.map((c, i) => `<div class="pr-ln cn">${prLC(`ct.${i}.n`, 'Nome ou função', 'placeholder="Ex.: técnico"')}${prLC(`ct.${i}.w`, 'WhatsApp', 'type="tel" placeholder="(61) 90000-0000"')}<button type="button" class="pr-x" aria-label="Tirar contato" onclick="pr.lf.ct.splice(${i},1);prPintar()">×</button></div>`).join('')}${odB('+ Adicionar contato', "pr.lf.ct.push({n:'',w:''});prPintar()")}</div>
    <h3>Pagamento</h3>${prLC('fn', 'Contato do financeiro', '', 'c2')}${prLC('fw', 'WhatsApp do financeiro', 'type="tel" placeholder="(61) 90000-0000"', 'c2')}${prLC('rs', 'Razão social', '', 'c2')}${prLC('cnpj', 'CNPJ ou CPF', 'inputmode="numeric"')}${prLC('banco', 'Banco')}${prLC('ag', 'Agência')}${prLC('cc', 'Conta corrente')}${prLC('pix', 'Chave Pix', 'data-keep-case autocapitalize="off"', 'c2')}
    <h3>Acordo de pagamento</h3>${sel('pg.a', 'Como foi combinado', [['', 'Escolha'], ...Object.entries(PR_ACORDO)], f.pg.a, 'c2')}${['q', 'm'].includes(f.pg.a) ? sel('pg.d1', f.pg.a === 'q' ? 'Data de pagamento, 1ª quinzena' : 'Data de pagamento', dias, f.pg.d1) : ''}${f.pg.a === 'q' ? sel('pg.d2', 'Data de pagamento, 2ª quinzena', dias, f.pg.d2) : ''}${prLC('pg.o', 'Observação do acordo', 'placeholder="Ex.: desconto, nota fiscal"', 'c4')}
    <h3>Tabela de trabalhos</h3><label class="pr-c c4"><span>Observação da tabela (ex.: o que este laboratório não faz)</span><textarea class="form-textarea" rows="2" data-pl="ob">${prE(f.ob)}</textarea></label><div class="c4">${f.t.map((x, i) => `${i && prGrupo(f.t, x) === prGrupo(f.t, f.t[i - 1]) || !prGrupo(f.t, x) ? '' : `<div class="pr-gr">${prE(prGrupo(f.t, x))}</div>`}<div class="pr-ln tn">${prLC(`t.${i}.n`, 'Trabalho')}<label class="pr-c"><span>Valor</span><input class="form-input campo-reais" data-pl="t.${i}.v" inputmode="decimal" autocomplete="off" placeholder="R$" value="${x.v == null ? '' : orcValorInput(x.v)}"></label><button type="button" class="pr-x" aria-label="Tirar trabalho" onclick="pr.lf.t.splice(${i},1);prPintar()">×</button></div>`).join('')}${odB('+ Adicionar tipo de trabalho', "pr.lf.t.push({n:'',v:null});prPintar();document.querySelector('#prContent .tn:last-of-type input')?.focus()")}</div>
    <h3>Tabela em PDF</h3><div class="c4"><p class="pr-peq">${f.arquivo ? prE(f.arquivo.name) + ', será guardado ao salvar' : f.pdf ? prE(f.pdf.nome) : 'Nenhum arquivo anexado'}</p><label class="pr-arq" style="${PF_BTN_SEC}">${f.pdf || f.arquivo ? 'Trocar o arquivo' : 'Anexar o PDF'}<input type="file" accept="application/pdf,image/*" onchange="prPdfEscolher(this)"></label></div>
    <div class="c4 pr-fim"><span class="pr-mau" id="prErro" role="alert"></span>${odB('Cancelar', 'prLabSair()')}${odB('Salvar laboratório', 'prLabSalvar()', true)}</div></div>`;
}
document.addEventListener('input', e => {
  const k = e.target.dataset?.pl, f = pr.lf;
  if (!k || !f || !e.target.closest('#prContent')) return;
  const [a, i, c] = k.split('.'), el = e.target, v = el.classList.contains('campo-reais') ? (el.value.trim() === '' ? null : orcParseValor(el.value)) : el.value;
  if (c) f[a][i][c] = v; else if (i) f[a][i] = v; else f[a] = v;
  if (k === 'pg.a') prPintar();
});
async function prLabSair() { if (await ovConfirmar('Sair sem salvar o que foi mudado neste laboratório?')) { pr.lf = null; prPintar(); } }
function prPdfEscolher(input) {
  const f = input.files[0];
  if (!f) return;
  if (f.type !== 'application/pdf' && !f.type.startsWith('image/')) return toast('Anexe um PDF ou uma foto da tabela', 'warning');
  if (f.size > 8 * 1048576) return toast('O arquivo passa de 8 MB. Peça uma versão menor ao laboratório.', 'warning');
  pr.lf.arquivo = f; prPintar();
}
async function prLabSalvar() {
  const f = pr.lf, erro = t => { document.getElementById('prErro').textContent = t; }, s = x => String(x ?? '').trim();
  const t = f.t.map(x => ({ n: s(x.n), v: x.v, ...(x.g ? { g: x.g } : {}) })).filter(x => x.n), ct = f.ct.map(x => ({ n: s(x.n), w: prFone(x.w) })).filter(x => x.n || x.w);
  if (!s(f.n)) return erro('Falta o nome do laboratório.');
  if (pr.labs.some(l => l.id !== f.id && prNorm(l.n) === prNorm(f.n))) return erro('Já existe um laboratório com esse nome.');
  if (s(f.w) && !prNumOk(f.w)) return erro('Confira o WhatsApp do laboratório: precisa do DDD.');
  if (s(f.fw) && !prNumOk(f.fw)) return erro('Confira o WhatsApp do financeiro: precisa do DDD.');
  if (ct.some(x => !x.n || !prNumOk(x.w))) return erro('Confira os contatos das fotos: nome e WhatsApp com DDD.');
  if (s(f.d) && !(+f.d >= 1)) return erro('O prazo comum precisa ser de 1 dia ou mais.');
  if (f.pg.a === 'q' && +f.pg.d1 === +f.pg.d2) return erro('As duas datas da quinzena estão iguais.');
  if (!t.length) return erro('Deixe pelo menos um tipo de trabalho.');
  if (new Set(t.map(x => prNorm(x.n))).size < t.length) return erro('Há um tipo de trabalho repetido.');
  const { arquivo, novo, ...resto } = f, antigo = f.pdf?.ref, x = { ...resto, n: s(f.n), d: Math.round(+f.d) || '', t, ct };
  for (const k of ['w', 'tel', 'fw', 'fn', 'mail', 'av', 'ob', 'end', 'site', 'ig', 'rs', 'cnpj', 'banco', 'ag', 'cc', 'pix']) x[k] = ['w', 'tel', 'fw'].includes(k) ? prFone(f[k]) : s(f[k]);
  const ok = await prSalvar(async () => {
    if (arquivo) {
      const d = await new Promise((r, e) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = () => e(new Error('não consegui ler o arquivo')); fr.readAsDataURL(arquivo); });
      x.pdf = { ref: `protpdf:${f.id}:${uid()}`, nome: arquivo.name, em: new Date().toISOString() };
      await prPor(x.pdf.ref, d);
    }
    await prPor('prot:lab:' + f.id, x, true);
    if (arquivo && antigo) await prTirar(antigo).catch(e => console.error('proteses', e));
  }, 'Laboratório salvo ✓');
  if (!ok) return;
  if (novo && pr.form && !pr.form.l) { pr.form.l = f.id; if (x.d && !pr.form.z) pr.form.z = prMais(pr.form.s, x.d); }
  pr.lf = null; pr.lab = f.id; pr.arq = !!x.arq; prPintar(); window.scrollTo(0, 0);
}
async function prLabArquivar(id) {
  const l = prLab(id), ab = prVivas().filter(o => o.lab === id && !o.r).length;
  if (!l.arq && !await ovConfirmar(`Arquivar ${l.n}? Ele some da lista de novas ordens, e o histórico continua guardado.${ab ? `\n\n${prPl(ab, 'trabalho ainda está', 'trabalhos ainda estão')} com ele e ${ab > 1 ? 'continuam' : 'continua'} na régua.` : ''}`)) return;
  if (await prSalvar(() => prMudar('prot:lab:' + id, x => { x.arq = !l.arq; }), l.arq ? 'Laboratório de volta à lista ✓' : 'Laboratório arquivado ✓')) { pr.arq = false; prPintar(); }
}
async function prPdfLab(id) {
  const x = prLab(id).pdf, j = abrirJanelaPdf('Abrindo...');
  try {
    const d = await DB.getXray(x.ref);
    if (!d) throw new Error('arquivo não encontrado');
    const [cab, b64] = d.split(','), url = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: cab.match(/^data:([^;]+)/)[1] }));
    if (j && !j.closed) { if (typeof j.nome === 'function') j.nome(x.nome); j.location.href = url; } else if (!docNoCelular()) window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  } catch (e) { if (j && !j.closed) j.close(); toast('Não consegui abrir: ' + e.message, 'danger'); }
}

/* ---------- Equipe ---------- */
function prHtmlEquipe() {
  return `<p class="pr-peq">Estes nomes aparecem em "Quem está enviando" e "Quem recebeu".</p>${prEquipe().map((x, i) => `<div class="pr-pes"><div><b>${prE(x.n)}</b><small>${prE(x.f)}</small></div><div class="pr-ac">${odB('Editar', `prGente(null,${i})`)}${odB('Tirar', `prGenteTirar(${i})`)}</div></div>`).join('') || '<div class="pr-vazio">Ninguém na lista.</div>'}<div style="margin-top:16px">${odB('+ Adicionar pessoa', 'prGente()', true)}</div>`;
}
let prGenteCb = null;
function prGente(cb, i) {
  const x = i == null ? { n: '', f: '' } : prEquipe()[i];
  prGenteCb = cb || null;
  finOverlay('prGenteOv', i == null ? 'Adicionar pessoa' : 'Editar pessoa', `<div class="pr-jan"><label class="pr-c"><span>Nome</span><input class="form-input" id="prGn" value="${prE(x.n)}" autocomplete="off"></label>
    <label class="pr-c"><span>Função</span><input class="form-input" id="prGf" value="${prE(x.f)}" list="prFuncoes" autocomplete="off" placeholder="Ex.: auxiliar"><datalist id="prFuncoes"><option value="DENTISTA"><option value="AUXILIAR"><option value="RECEPCIONISTA"></datalist></label>${prErroJan()}</div>`, odB('Salvar', `prGenteOk(${i == null ? '' : `'${prE(prPessoa(x)).replace(/&#39;/g, "\\'")}'`})`, true));
}
// Grava a equipe a partir da lista que está no banco, para dois aparelhos não se atropelarem
async function prGravarEquipe(fn, certo) {
  return prSalvar(async () => {
    await prCarregar();
    const equipe = structuredClone(prEquipe());
    if (fn(equipe) === false) throw new Error('esta pessoa já está na lista');
    if (pr.cfg.equipe) await prMudar('prot:cfg', x => { x.equipe = equipe; }); else await prPor('prot:cfg', { equipe }, true);
  }, certo);
}
async function prGenteOk(antes) {
  const x = { n: prVal('prGn').trim(), f: prVal('prGf').trim() }, nome = prPessoa(x);
  if (!x.n) return prJErro('Falta o nome.');
  if (!await prGravarEquipe(l => { if (nome !== antes && l.some(y => prPessoa(y) === nome)) return false; const i = antes ? l.findIndex(y => prPessoa(y) === antes) : -1; if (i >= 0) l[i] = x; else l.push(x); }, 'Equipe salva ✓')) return;
  document.getElementById('prGenteOv')?.remove();
  if (prGenteCb) prGenteCb(nome); else prPintar();
}
async function prGenteTirar(i) {
  const nome = prPessoa(prEquipe()[i]);
  if (!await ovConfirmar(`Tirar ${nome} da lista? As ordens antigas continuam com o nome.`)) return;
  if (await prGravarEquipe(l => { const k = l.findIndex(y => prPessoa(y) === nome); if (k >= 0) l.splice(k, 1); }, 'Pessoa tirada ✓')) prPintar();
}

/* ---------- Aba Próteses do paciente ---------- */
function prHtmlPaciente(p) {
  const casos = prCasos(p.id).reverse();
  return `<div class="pr-pac"><div class="pr-topo"><p class="pr-peq">As idas e voltas do mesmo caso ficam em uma linha só, da moldagem até a instalação.</p>${odB('+ Nova ordem', 'prNovaDoPaciente()', true)}</div>
    ${casos.map(k => `<h3>${prE(k)}</h3><ul class="pr-lin">${prVivas().filter(o => o.pid === p.id && o.k === k).sort(prOrdem).map(o => { const e = prEst(o), at = o.r ? prDif(o.z, o.r.d) : 0; return `<li class="${o.r ? '' : 'f'}"><b>${prE(o.t)}</b><small>OS ${o.n} · ${prE(prLabNome(o))} · saiu ${prF(o.s)}, ${o.r ? `voltou ${prF(o.r.d)} · ${at > 0 ? `<span class="pr-mau">${prPl(at, 'dia', 'dias')} depois do prazo</span>` : 'no prazo'}` : `prazo ${prF(o.z)} · ${e === 'a' ? '<span class="pr-mau">atrasada</span>' : e === 'h' ? '<span class="pr-lar">chega hoje</span>' : 'no laboratório'}`}</small>${prFaltas(o).length ? `<small class="pr-mau">Não voltou: ${prE(prFaltas(o).map(x => `${x[1]} ${x[0]}`).join('; '))}</small>` : ''}
      <div class="pr-ac pr-esq">${o.r ? '' : odB('Dar baixa', `prBaixa('${o.n}')`, true)}${odB('Ver OS', `prVer('${o.n}')`)}</div></li>`; }).join('')}</ul>`).join('') || '<div class="pr-vazio">Nenhum trabalho de laboratório para este paciente.</div>'}</div>`;
}
function renderAbaProteses(p, el) {
  el.innerHTML = pr.carregado ? prHtmlPaciente(p) : '<div class="loading">Carregando as próteses...</div>';
  prCarregar().then(() => { if (state.fichaAba === 'proteses' && state.currentPatient?.id === p.id) el.innerHTML = prHtmlPaciente(p); })
    .catch(e => { if (!pr.carregado && state.fichaAba === 'proteses') el.innerHTML = `<div class="fx-aviso">Erro ao carregar: ${prE(e.message)}</div>`; });
}
async function prNovaDoPaciente() {
  const p = state.currentPatient;
  pr.form = prFormNovo(); pr.fotos = [];
  await fluxoGarantirCarregado();
  setView('proteses'); pr.aba = 'nova'; pr.ver = null;
  prPacEscolher(p.id, p.name || '');
}
