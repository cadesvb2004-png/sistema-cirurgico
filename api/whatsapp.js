// WhatsApp oficial (Cloud API da Meta) ligado ao sistema. Roda na Vercel.
//
// 1) A Meta chama este endereço a cada mensagem que chega (webhook):
//    - GET  com hub.verify_token = WHATSAPP_VERIFY_TOKEN  -> confirma o webhook
//    - POST assinado com WHATSAPP_APP_SECRET              -> grava a mensagem na conversa e
//      cria/atualiza o lead no funil do Marketing (origem do anúncio quando vier de anúncio)
// 2) O sistema chama este endereço para enviar mensagens e ver fotos/áudios recebidos,
//    sempre com o cabeçalho x-sistema-chave = WHATSAPP_SISTEMA_CHAVE.
//
// Variáveis na Vercel: SUPABASE_URL, SUPABASE_SERVICE_KEY (já existem), WHATSAPP_TOKEN,
// WHATSAPP_PHONE_ID, WHATSAPP_APP_SECRET, WHATSAPP_VERIFY_TOKEN, WHATSAPP_SISTEMA_CHAVE.
// O token da Meta fica só aqui, nunca no navegador.
const crypto = require('crypto');
const { dadosDaConversa, nomeServe } = require('../lib/dados-paciente.js');
const { soCortes, pesquisaDita, encerrouPesquisa, tocouDoutor, doutorDito, planoDepois, noiteQual, encerraCoroa, noiteMaisDeUm, nasPartes, noiteAnuncioProtocolo, noiteDoAnuncio, noiteFalaDemais, noiteCfg, noiteNaHora, noiteAtende, noiteDecidir, noiteMensagem, noiteValorExame, recebeuPedido, precoEstranho, noiteQuantos, noiteQuanto, noiteGuardar, noiteInforma, noiteAssumida, noiteEscreveuAntes, noitePrimeira, emPartes, noiteDados, noiteLembrarDados, noiteEntender, foraDoRoteiro, FALA_DE_PRECO, PLANO } = require('../lib/madrugada.js');
const { aLer, desfechoDe, iaLigada, iaAtende, iaResponder, iaContornar, iaPanoramica, iaImagem, iaRetomar } = require('../lib/ia.js');
const { iaProvarLeitura, LEITURAS, iaProvarProtocolo, iaProvaVersao, iaAquecer, iaProvarRetomar, iaProvar, iaSimular, CONVERSA2, CONVERSA3 } = require('../lib/ia-teste.js');
const { diaDe, retornoDito, retornoEm, retornoComo, doDoutor, recusaDita, pareceRecusa } = require('../lib/retorno.js');
const FILTRO_PADRAO = require('../filtro-leads.json'); // perguntas do filtro; o que for editado na Régua fica em config:marketing.filtro
const { PERIODOS, voltaId, soCortesia, soGentil, voltaEscolha, voltaQuando, voltaDecidir } = require('../lib/volta.js');
const { perfilEscolher, dddFora, perfilJuntar, continuarOrcamento, perfilNovo, perfilReceber, perfilResposta, faltaToque, partesComPreco, perfilCotou, perfilPedirToque, perfilNaFicha, perfilAbrir, perfilFechar, perfilPagamento, perfilTravado, cumprimentou } = require('../lib/perfil.js');
const { roteiroReceber, roteiroComPergunta } = require('../lib/roteiro.js');
const { escreveuSemTocar, vezDoToque, querContinuar, continuarAtendimento } = require('../lib/botoes.js');
const { tratTrocar } = require('../lib/tratamento.js');
const { comecar: novaComecar, pergunta: novaPergunta, aberta: novaAberta, novaReceber, escolherRoteiro, novaResumo } = require('../lib/roteiro-novo.js');
const { pedidoTomo, pedidoTomoNome, pedidoPan, pedidoPanNome } = require('../lib/pedido-pan.js');
const { PAN_DEPOIS, panDepoisEm, panEncerra, PAN_FIM, panFechou, panVagaVale, panDia, panTexto, panPerguntou, panEscolha, panDaIA, panQuandoLembrar, panDecidir, panPedido } = require('../lib/panoramica.js');
const { ligacaoReceber, comAbertura } = require('../lib/ligacao.js');
const { NOSSAS, querSair, despedidaEm, despediu, agradeceu, escolheuPagar, despedidaPartes, despedidaDecidir } = require('../lib/despedida.js');
const { maoDecidir } = require('../lib/mao.js');
const { daMadrugada, sumiuPergunta, sumiuOnde, sumiuDecidir, sumiuAnexo, sumiuNome, sumiuComNome, sumiuReserva, sumiuParaQue, deAjuda, sumiuAjudaResposta } = require('../lib/sumiu.js');
const { conviteBotoes, conviteResposta, conviteSeguir, primeiro } = require('../lib/convite.js');
const { maisVezesAte, caroMaisVezes, abrirMaisVezes, entradaParcelada, caroEntrada, caroAbrirEntrada, caroInicio, caroAchou, caroAbrir, caroEscolha, caroSeguir, caroPedido, caroOpcoes, caroUltimoCaso, caroBotoes } = require('../lib/caro.js');
const { perguntouIdentidade, perguntouSala, jaTemEndereco } = require('../lib/identidade.js');
const { podeContatar, semComoPagar, nomeSujoDe, marcarNomeSujo, semSaidaAgora } = require('../lib/restricao.js');
const { temExameDe, marcarTemExame } = require('../lib/tem-exame.js');
const { marcarSinais } = require('../lib/sinais.js');
const { metaEvento } = require('../lib/meta-evento.js');
const { PONTUAIS } = require('../lib/pontuais.js');
const { trocarTaxas, trocarPreco } = require('../lib/taxas-cartao.js');
const Confirmacao = require('../confirmacao.js');
const { PASSOS: SEGUIR, INI: SEGUIR_INI, FIM: SEGUIR_FIM, reguaDe, seguirDecidir, seguirVia, seguirTexto, seguirAviso } = require('../lib/seguir.js');
const { PARTES: PROPOSTA, impede, disseMil, iniciais, conferir } = require('../lib/proposta-programada.js');
const { ehOrcamento } = require('../orcamento-conta.js');
const Fases = require('../fases.js');
const Follow = require('../follow.js');
const { levantar, depoisDoPreco, ritmo } = require('../lib/levantamento.js');
const { RECADO, iaTarefa, tarefaPartes, tarefaTexto, tarefaVia, tarefaNova, tarefaDecidir, tarefaProvar, tarefaVersao } = require('../lib/tarefa.js');
const { iaRecado, recadoSegue, recadoNome, recadoLimpo, recadoProvar, recadoVersao } = require('../lib/recado.js');
const { cortesia, votosDe, desligar, religar } = require('../lib/cortesia.js');
const BASE_IA = require('../conhecimento-ia.json'), { pessoa: FALA_PESSOA } = BASE_IA;
const CHAMAR = require('../chamar-de-novo.json'); // modelos que a clínica escolhe para reabrir uma conversa depois das 24 h
const AUTO_PADRAO = require('../regua-auto.json'); // textos e tempos padrão; o que for editado na Régua fica em config:marketing.auto

const SUPA_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPA_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const WA_TOKEN = process.env.WHATSAPP_TOKEN || '';
const WA_PHONE_ID = process.env.WHATSAPP_PHONE_ID || '';
const APP_SECRET = process.env.WHATSAPP_APP_SECRET || '';
const VERIFY = process.env.WHATSAPP_VERIFY_TOKEN || '';
const CHAVE = process.env.WHATSAPP_SISTEMA_CHAVE || '';
const GRAPH = `https://graph.facebook.com/${process.env.WHATSAPP_GRAPH_VERSION || 'v24.0'}`;
const APP_ID = process.env.WHATSAPP_APP_ID || '1846199073187799'; // app "WPP" na Meta (não é segredo)
const MAX_MSGS = 400; // mensagens guardadas por conversa

async function supa(path, opts = {}) {
  // Quem confere a gravação só olha quantas linhas voltaram: pede a chave, e não a conversa inteira de volta (o Supabase cobra pelo que sai)
  if (/return=representation/.test(opts.prefer || '') && !path.includes('select=')) path += (path.includes('?') ? '&' : '?') + 'select=key';
  const r = await fetch(`${SUPA_URL}/rest/v1${path}`, {
    method: opts.method || 'GET',
    headers: { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}`, 'Content-Type': 'application/json', Prefer: opts.prefer || 'return=minimal' },
    body: opts.body
  });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${await r.text()}`);
  return (r.headers.get('content-type') || '').includes('json') && r.status !== 204 ? r.json() : null;
}
const parse = d => { try { return typeof d === 'string' ? JSON.parse(d) : d; } catch (_) { return null; } };
async function ler(key) {
  // Conversa que já está na memória: pergunta só a versão e baixa se mudou
  if (key.startsWith('wa:conv:') && vistas.has(key)) return parse((await lerVarias([key])).get(key) ?? null);
  const rows = await supa(`/images?select=data&key=eq.${encodeURIComponent(key)}&limit=1`);
  return rows && rows.length ? parse(rows[0].data) : null;
}
// Configuração do Marketing com as taxas do cartão do botão Taxas (Financeiro), que entram na conta das parcelas. Sem elas, valem as do conhecimento-ia.json
let taxasGuardadas = { em: 0, credito: {}, boleto: undefined };
async function lerCfg() {
  const v = vistas.get('config:marketing'), novo = (await supa(`/images?select=data,xmin&key=eq.config:marketing${v ? `&xmin=neq.${v.v}` : ''}&limit=1`))?.[0]; // só baixa se mudou
  if (novo) vistas.set('config:marketing', { v: novo.xmin, data: novo.data });
  const cfg = parse((novo || v)?.data ?? null);
  if (Date.now() - taxasGuardadas.em > 60000) {
    try {
      const rows = await supa('/counters?select=key,value&key=like.taxa_%25');
      const l = Array.isArray(rows) ? rows : [], b = l.find(r => r.key === 'taxa_boleto');
      taxasGuardadas = { em: Date.now(), boleto: b ? Number(b.value) / 100 : undefined, credito: Object.fromEntries(l.filter(r => /^taxa_outras_\d+$/.test(r.key) && Number(r.value) >= 0).map(r => [r.key.slice(12), Number(r.value) / 100])) };
    } catch (e) { console.error('taxas', e.message); }
  }
  return { ...(cfg || {}), taxasCredito: taxasGuardadas.credito, tarifaBoleto: taxasGuardadas.boleto };
}
// O Supabase cobra pelo que sai do banco. O que já foi lido fica na memória da função (que continua acordada, porque o agendador chama a cada minuto),
// com a versão da linha: xmin, que o Postgres troca a cada gravação. Cada leitura pergunta as versões e baixa só o que mudou
const vistas = new Map(); // chave -> { v, data }
async function porVersao(versoes) {
  const falta = versoes.filter(r => vistas.get(r.key)?.v !== r.xmin).map(r => r.key), veio = new Map();
  for (let i = 0; i < falta.length; i += 60)
    for (const r of await supa(`/images?select=key,data,xmin&key=in.(${falta.slice(i, i + 60).map(k => encodeURIComponent('"' + k + '"')).join(',')})`) || []) { const x = { v: r.xmin, data: r.data }; veio.set(r.key, x); vistas.set(r.key, x); }
  const m = new Map();
  for (const r of versoes) { const x = veio.get(r.key) || (falta.includes(r.key) ? null : vistas.get(r.key)); if (x) m.set(r.key, x.data); }
  return m; // chave -> texto. Quem usa faz o parse, para ninguém mexer na cópia guardada
}
async function lerVarias(chaves) {
  const versoes = [];
  chaves = [...new Set(chaves)];
  for (let i = 0; i < chaves.length; i += 60) versoes.push(...await supa(`/images?select=key,xmin&key=in.(${chaves.slice(i, i + 60).map(k => encodeURIComponent('"' + k + '"')).join(',')})`) || []);
  return porVersao(versoes);
}
async function lerPrefixo(pre) {
  const versoes = [];
  for (let de = 0; ; de += 1000) { // a API entrega no máximo 1000 linhas por vez
    const r = await supa(`/images?select=key,xmin&key=like.${encodeURIComponent(pre)}%25&order=key&limit=1000&offset=${de}`) || [];
    versoes.push(...r);
    if (r.length < 1000) break;
  }
  const tem = new Set(versoes.map(r => r.key));
  for (const k of vistas.keys()) if (k.startsWith(pre) && !tem.has(k)) vistas.delete(k); // apagada
  return [...(await porVersao(versoes)).values()].map(parse).filter(Boolean);
}
// Só os leads com este telefone, escrito de qualquer jeito: "91684191", "9168-4191", "9168 4191"
async function leadsDoFone(wa) {
  const f = digitos(wa).slice(-8);
  if (f.length < 8) return [];
  const rows = await supa(`/images?select=data&key=like.${encodeURIComponent('lead:')}%25&data=match.${encodeURIComponent([...f].join('[^0-9"]*'))}&order=key&limit=1000`);
  return (rows || []).map(r => parse(r.data)).filter(x => x && mesmoFone(x.fone, wa));
}
async function gravar(key, obj, criado) {
  await supa('/images', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: JSON.stringify({ key, data: JSON.stringify(obj), created_at: criado || Date.now() }) });
}

const digitos = f => String(f || '').replace(/\D/g, '');
// Número do WhatsApp vem como 5561991684191 (às vezes sem o 9): compara pelos 8 últimos dígitos
const mesmoFone = (a, b) => { const x = digitos(a), y = digitos(b); return x.length >= 8 && y.length >= 8 && x.slice(-8) === y.slice(-8); };
const foneBonito = wa => { const d = digitos(wa).replace(/^55/, ''); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : wa; };
const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const norm = s => semAcento(s).toLowerCase().replace(/\s+/g, ' ').trim();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function resumoMsg(m) {
  switch (m.type) {
    case 'text': return { texto: m.text?.body || '' };
    case 'image': return { texto: m.image?.caption || '', midia: { tipo: 'image', id: m.image?.id, mime: m.image?.mime_type } };
    case 'video': return { texto: m.video?.caption || '', midia: { tipo: 'video', id: m.video?.id, mime: m.video?.mime_type } };
    case 'audio': return { texto: '', midia: { tipo: 'audio', id: m.audio?.id, mime: m.audio?.mime_type } };
    case 'document': return { texto: m.document?.caption || m.document?.filename || '', midia: { tipo: 'document', id: m.document?.id, mime: m.document?.mime_type, nome: m.document?.filename } };
    case 'sticker': return { texto: '', midia: { tipo: 'sticker', id: m.sticker?.id, mime: m.sticker?.mime_type } };
    case 'location': return { texto: `📍 ${[m.location?.name, m.location?.address].filter(Boolean).join(' · ') || 'Localização'} https://maps.google.com/?q=${m.location?.latitude},${m.location?.longitude}` };
    case 'button': return { texto: m.button?.text || '', botao: m.button?.payload || m.button?.text };
    case 'interactive': {
      const r = m.interactive?.button_reply || m.interactive?.list_reply || {};
      return { texto: r.title || '', botao: r.id || r.title };
    }
    case 'reaction': return { texto: `Reagiu ${m.reaction?.emoji || ''}`.trim() };
    case 'contacts': return { texto: `Contato: ${(m.contacts || []).map(c => c.name?.formatted_name).join(', ')}` };
    default: return { texto: `[${m.type || 'mensagem'}]` };
  }
}

// Origem do lead: anúncio da Meta (referral) > frase pronta dos links do sistema > palavras soltas
function origemDoLead(cfg, msg, texto) {
  if (msg.referral) return 'meta';
  const n = norm(texto);
  const origens = Array.isArray(cfg?.origens) ? cfg.origens : [];
  const exata = origens.find(o => o.frase && n.includes(norm(o.frase).slice(0, 40)));
  if (exata) return exata.id;
  const pal = [['anuncio', 'meta'], ['instagram', 'instagram'], ['insta', 'instagram'], ['facebook', 'facebook'], ['tiktok', 'tiktok'], ['tik tok', 'tiktok'],
    ['google', 'google'], ['indica', 'indicacao'], ['outdoor', 'outdoor'], ['panfleto', 'outdoor'], ['parceria', 'parceria']];
  const p = pal.find(([k]) => n.includes(k));
  return p ? p[1] : 'outros';
}

function hist(l, txt) { (l.hist = l.hist || []).push({ em: new Date().toISOString(), txt }); }
function marcarNegociacao(l) { l.etapasMais = [...new Set([...(l.etapasMais || []), 'negociacao'])]; }
// Pediu para falar com uma pessoa: etapa "Aguardando atendimento" até a clínica escrever. Quem já está em negociação ou mais à frente fica nas duas (Dr. Cádes, 25/12/2026)
function marcarAtendente(l) {
  if (l.pid || l.optout || l.etapa === 'atendente') return;
  if (['novo', 'sem_resposta', 'qualificado', 'conversa', 'manual', 'contatar'].includes(l.etapa)) setEtapa(l, 'atendente', 'Etapa: Aguardando atendimento');
  else if (l.etapa !== 'perdido') l.etapasMais = [...new Set([...(l.etapasMais || []), 'atendente'])];
}
// l.voltou = { em, motivo }: estava em Perdido (arquivado) e escreveu de novo. A conversa volta para a lista, mas o doutor continua vendo Perdido e nenhum lembrete sai (Dr. Cádes, 31/12/2026).
// Por dentro a etapa anda como a de qualquer lead, para o automático responder. A marca sai quando ele encerra de novo, recebe o pedido do exame, agenda, ou o doutor muda a etapa
const TIRA_VOLTOU = ['perdido', 'pan_solicitada', 'agendado', 'confirmado', 'faltou', 'pensando', 'fechou'], VOLTOU_DIAS = 7;
function setEtapa(l, etapa, txt) {
  if (l.etapa === etapa) return;
  if (TIRA_VOLTOU.includes(etapa)) delete l.voltou;
  const negocia = etapa === 'pan_solicitada' && (l.etapa === 'negociacao' || l.orcEnviadoEm && !['novo', 'sem_resposta', 'fora_perfil', 'perdido'].includes(l.etapa));
  l.etapa = etapa; l.etapaEm = Date.now();
  if (l.etapasMais) l.etapasMais = ['novo', 'fechou', 'perdido'].includes(etapa) ? [] : l.etapasMais.filter(x => x !== etapa); // as outras etapas marcadas na tela (mktSetEtapa)
  if (negocia) marcarNegociacao(l); // pediu a PAN e já tinha orçamento: continua também em negociação (Dr. Cádes, 25/12/2026)
  l.regua = { etapa, enviados: {} };
  l.marcos = l.marcos || {};
  if (['conversa', 'manual', 'atendente'].includes(etapa) && !l.marcos.respondeu) l.marcos.respondeu = new Date().toISOString();
  hist(l, txt);
}

// ---------- Filtro de leads: perguntas com botões ----------
// O caminho é sempre refeito a partir das respostas gravadas na conversa (botao "f|pergunta|opção"): se ele tocar
// de novo numa pergunta anterior, vale a última resposta. conv.filtro.st: andamento, duvida, qualificado, separado, manual, erro.
function filtroCfg(cfg) {
  const c = cfg?.filtro || {}, t = c.textos || {};
  const entrada = String(c.entrada ?? FILTRO_PADRAO.entrada).trim();
  const comEntrada = x => String(x).replace(/\{entrada\}/g, entrada);
  return {
    ativo: !!(c.ligado ?? FILTRO_PADRAO.ligado) && !!entrada, noturno: !!(c.noturno ?? FILTRO_PADRAO.noturno),
    perguntas: FILTRO_PADRAO.perguntas.map(q => ({ ...q, texto: comEntrada(t[q.id] || q.texto) })),
    fim: { ok: t.ok || FILTRO_PADRAO.fim.ok, nao: t.nao || FILTRO_PADRAO.fim.nao }
  };
}
function filtroCaminho(conv, f) {
  let ir = f.perguntas[0].id;
  const respostas = [];
  while (ir !== 'ok' && ir !== 'nao') {
    const q = f.perguntas.find(x => x.id === ir);
    const m = [...(conv.msgs || [])].reverse().find(x => x.de === 'paciente' && String(x.botao || '').startsWith(`f|${q.id}|`));
    const op = m && q.opcoes[Number(m.botao.split('|')[2])];
    if (!op) return { pergunta: q, respostas };
    respostas.push({ q: q.id, t: op.t });
    ir = op.ir;
  }
  return { fim: ir, respostas };
}
// Resposta digitada em vez do botão: só vale quando não há dúvida; pergunta ou frase longa vai para uma pessoa
function filtroEntender(q, texto) {
  const n = norm(texto).replace(/[.!,]/g, '').trim();
  if (!n || n.length > 40 || n.includes('?')) return -1;
  const ts = q.opcoes.map(o => norm(o.t));
  const exata = ts.indexOf(n);
  if (exata >= 0) return exata;
  if (/^[1-3]$/.test(n)) return Number(n) <= ts.length ? Number(n) - 1 : -1;
  const pal = n.split(' ');
  if (ts.includes('sim')) return pal[0] === 'sim' ? ts.indexOf('sim') : pal[0] === 'nao' ? ts.indexOf('nao') : -1;
  if (pal.includes('nao')) return -1;
  const bate = ts.map((t, i) => t.split(' ').some(w => w.length > 3 && pal.includes(w)) ? i : -1).filter(i => i >= 0);
  return bate.length === 1 ? bate[0] : -1;
}
const filtroAssumido = conv => (conv.msgs || []).some(m => m.de === 'clinica' && !m.auto && m.status !== 'failed' && m.em > conv.filtro.em);
const FILTRO_ROTULO = { entrada_cartao: 'Entrada: ', entrada_boleto: 'Entrada: ', restricao: 'Restrição: ', avalista: 'Avalista: ' };
const filtroResumo = r => r.map(x => (FILTRO_ROTULO[x.q] || '') + x.t).join(' · ');
// Manda o que o filtro pede agora: a próxima pergunta ou a mensagem final
async function filtroMandar(conv, f, leadId) {
  const c = filtroCaminho(conv, f);
  if (c.fim) return enviar({ para: conv.wa, texto: f.fim[c.fim], leadId, auto: true });
  return enviar({ para: conv.wa, leadId, auto: true, interativo: { texto: c.pergunta.texto, botoes: c.pergunta.opcoes.map((o, i) => ({ id: `f|${c.pergunta.id}|${i}`, t: o.t })) } });
}
// Mensagem do paciente com o filtro em curso: atualiza conversa, lead e aviso. Devolve true se há algo para mandar
function filtroReceber(conv, l, msg, aviso, f) {
  if (['qualificado', 'manual', 'erro'].includes(conv.filtro.st) || l.optout || !['novo', 'sem_resposta', 'conversa', 'manual', 'contatar', 'negociacao', 'fora_perfil'].includes(l.etapa)) return false;
  if (filtroAssumido(conv)) { conv.filtro.st = 'manual'; return false; }
  const perguntou = conv.msgs.some(m => m.de === 'clinica' && m.auto && m.botoes);
  if (!perguntou) { aviso.mudo = true; return false; } // escreveu de novo antes da primeira pergunta sair
  const antes = conv.filtro.st;
  if (!/^f\|/.test(msg.botao || '')) {
    const atual = filtroCaminho(conv, f).pergunta;
    const i = atual ? filtroEntender(atual, msg.texto) : -1;
    if (i < 0) { if (antes === 'separado') aviso.mudo = true; else conv.filtro.st = 'duvida'; return false; }
    msg.botao = `f|${atual.id}|${i}`;
  }
  const c = filtroCaminho(conv, f);
  conv.filtro.st = c.fim === 'ok' ? 'qualificado' : c.fim === 'nao' ? 'separado' : 'andamento';
  l.filtro = { st: conv.filtro.st, r: c.respostas };
  if (c.fim === 'ok') {
    setEtapa(l, 'qualificado', 'Passou no filtro: ' + filtroResumo(c.respostas));
    aviso.titulo = '✅ Lead qualificado: ' + (conv.nome || conv.fone); aviso.texto = filtroResumo(c.respostas);
  } else {
    aviso.mudo = true;
    if (c.fim === 'nao') setEtapa(l, 'fora_perfil', 'Fora do perfil: ' + filtroResumo(c.respostas));
    else setEtapa(l, 'novo', 'Respondendo às perguntas do filtro');
  }
  return !(antes === 'separado' && c.fim === 'nao'); // não repete a despedida
}

const espera = ms => new Promise(ok => setTimeout(ok, ms));
// Toda mudança numa conversa passa por aqui. A Meta chama várias vezes ao mesmo tempo ("entregue", "lida", mensagem nova)
// enquanto o sistema ainda está mandando: quem gravava por último apagava o que o outro tinha acabado de guardar.
// created_at serve de versão: só grava se ninguém mexeu desde a leitura; senão lê de novo e refaz.
// mudar(conv ou null) altera a conversa e pode devolver uma nova; devolver false desiste.
const convsVistas = new Map(); // chave -> { data, created_at, xmin }
async function mudarConv(ck, mudar) {
  for (let i = 0; ; i++) {
    // Se a conversa é a mesma da última vez, não baixa de novo. Se foi apagada nesse meio tempo, a gravação não acha a linha e a volta seguinte lê do zero
    const v = i ? null : convsVistas.get(ck);
    const row = (await supa(`/images?select=data,created_at,xmin&key=eq.${encodeURIComponent(ck)}${v ? `&xmin=neq.${v.xmin}` : ''}&limit=1`))?.[0] || v;
    if (row) { convsVistas.set(ck, row); vistas.set(ck, { v: row.xmin, data: row.data }); } else convsVistas.delete(ck);
    const lida = row ? parse(row.data) : null, r = mudar(lida);
    if (r === false) return lida;
    const conv = r || lida;
    if (!conv) return null;
    if (i >= 12) { await gravar(ck, conv, Number(row?.created_at || conv.criadoEm) + 1); return conv; } // não perde a mensagem por disputa
    if (row) {
      const nova = { data: JSON.stringify(conv), created_at: Number(row.created_at) + 1 };
      const ok = await supa(`/images?select=key,xmin&key=eq.${encodeURIComponent(ck)}&created_at=eq.${row.created_at}`, { method: 'PATCH', prefer: 'return=representation', body: JSON.stringify(nova) });
      if (ok && ok.length) { convsVistas.set(ck, { ...nova, xmin: ok[0].xmin }); vistas.set(ck, { v: ok[0].xmin, data: nova.data }); return conv; }
    } else {
      try { await supa('/images', { method: 'POST', body: JSON.stringify({ key: ck, data: JSON.stringify(conv), created_at: conv.criadoEm || Date.now() }) }); return conv; }
      catch (e) { if (!/Supabase 409/.test(e.message)) throw e; } // outra chamada criou primeiro
    }
    await espera(20 + Math.random() * 80 * (i + 1));
  }
}
const atualizarConv = (ck, aplicar) => mudarConv(ck, conv => conv ? aplicar(conv) : false);
const ORDEM_ST = ['enviada', 'sent', 'delivered', 'read'];
// Paciente respondeu: tudo que a clínica mandou antes dessa mensagem foi lido (é o que o WhatsApp mostra)
function marcarLidasAte(conv, ate) {
  for (const x of conv.msgs || []) if (x.de === 'clinica' && x.em <= ate && x.status !== 'failed' && ORDEM_ST.indexOf(x.status || 'enviada') < 3) x.status = 'read';
}

// Avisa na hora os aparelhos com o sistema aberto (Supabase Realtime "broadcast"; só manda o número, nada do conteúdo)
async function avisarTelas(was) {
  if (!was.length || !SUPA_URL || !SUPA_KEY) return;
  try {
    await fetch(`${SUPA_URL}/realtime/v1/api/broadcast`, { method: 'POST', headers: { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [...new Set(was)].map(wa => ({ topic: 'wa', event: 'mudou', payload: { wa } })) }) });
  } catch (e) { console.error('realtime', e.message); }
}
const previaMsg = x => x.texto ? String(x.texto).slice(0, 140) : ({ audio: '🎤 Áudio', image: '📷 Foto', video: '🎥 Vídeo', document: '📄 Documento', sticker: 'Figurinha', location: '📍 Localização' }[x.tipo] || 'Nova mensagem');

// Imagem do anúncio que o lead clicou: o endereço que a Meta manda pode vencer, então guarda uma cópia (uma por anúncio)
const chaveAnuncio = ref => /^\d{5,30}$/.test(String(ref?.source_id || '')) ? `anuncio:${ref.source_id}` : null;
async function guardarImagemAnuncio(ref) {
  const key = chaveAnuncio(ref);
  const url = ref?.image_url || ref?.thumbnail_url;
  if (!key || !/^https:\/\//.test(url || '')) return;
  const tem = await supa(`/images?select=key&key=eq.${encodeURIComponent(key)}&limit=1`);
  if (tem && tem.length) return;
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  const mime = (r.headers.get('content-type') || '').split(';')[0];
  if (!r.ok || !/^image\/(jpeg|png|webp)$/.test(mime)) throw new Error(`imagem do anúncio ${r.status} ${mime}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 3e6) throw new Error('imagem do anúncio grande demais');
  await gravar(key, { mime, b64: buf.toString('base64') });
}

// Mensagem citada numa resposta: guarda um resumo junto, para mostrar mesmo se a original sair da conversa
function citacao(conv, id) {
  if (!id) return null;
  const q = (conv.msgs || []).find(x => x.id === id);
  return q ? { id, de: q.de, tipo: q.tipo || '', texto: String(q.texto || '').slice(0, 200) } : { id };
}

// ---------- Mensagens automáticas para quem não respondeu ----------
// Cada lead novo ganha uma linha auto:<numero> { passo, desde }. Quem manda é a conversa: o próximo passo conta
// a partir da última mensagem da clínica, e acaba quando o paciente responde. Quem chama tick() é o próprio
// webhook (primeira resposta) e o agendador do Supabase (pg_cron, a cada minuto).
const JANELA_META = 24 * 3600000 - 5 * 60000; // depois de 24 h a Meta só aceita modelo aprovado
function autoCfg(cfg) {
  const a = { ...AUTO_PADRAO, ...(cfg?.auto || {}), modelos: AUTO_PADRAO.modelos, retorno: AUTO_PADRAO.retorno }; // modelos da Meta não são editados na Régua: valem sempre os do arquivo
  // Lembrete que saiu do padrão não volta por uma cópia antiga salva na Régua (o do período, id a2, saiu em 25/12/2026); os textos editados continuam
  const salvos = cfg?.auto?.passos || [], antiga = salvos.length > AUTO_PADRAO.passos.length;
  a.passos = AUTO_PADRAO.passos.map(p => { const s = salvos.find(x => x.id === p.id); return s ? { ...s, ...(antiga ? { min: p.min, titulo: p.titulo } : {}) } : p; });
  if (a.passos[0]) a.passos[0] = { ...a.passos[0], min: AUTO_PADRAO.passos[0].min }; // a primeira resposta sai na hora, mesmo com um tempo antigo salvo na Régua
  a.passos = a.passos.map(p => p.id === 'a1' && p.min === 60 ? { ...p, min: AUTO_PADRAO.passos.find(x => x.id === 'a1').min } : p); // era 1 hora até 25/12/2026: agora até 5 minutos depois da pergunta
  a.sumiu = { ...AUTO_PADRAO.sumiu, ligado: cfg?.auto?.sumiu?.ligado ?? AUTO_PADRAO.sumiu.ligado, min: cfg?.auto?.sumiu?.min?.length === AUTO_PADRAO.sumiu.min.length ? cfg.auto.sumiu.min : AUTO_PADRAO.sumiu.min }; // na Régua só mudam os tempos e o ligar/desligar
  return { ...a, ativo: !!a.ligado && !!String(a.passos?.[0]?.texto || '').trim() };
}
const horaBrasilia = t => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: 'numeric', hourCycle: 'h23' }).format(new Date(t)));
const diaBrasilia = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(t)); // 2026-12-25
const autoNaJanela = (a, t) => { const h = horaBrasilia(t); return h >= a.ini && h < a.fim; };
function autoTexto(txt, nome, cfg) {
  const p = String(nome || '').trim().split(/\s+/)[0].replace(/[^\p{L}'-]/gu, '');
  const n = p.length > 1 ? p[0].toUpperCase() + p.slice(1).toLowerCase() : '';
  return String(txt || '').replace(/(,?\s*)\{nome\}/g, (m, antes) => n ? antes + n : '').replace(/\{doutor\}/g, cfg?.doutor || 'Dr. Cádes Viana').replace(/\{preco\}/g, cfg?.preco || '').trim();
}
// Decide o que fazer com uma linha agora: { fim } acabou, { espera } ainda não, { passo } mandar este passo
// A saudação espera o lead ficar CALMA_MS sem escrever e já sai lendo tudo o que ele mandou: muitos clicam no anúncio e perguntam outra coisa em seguida
// (Dr. Cádes, 28/12/2026). Quem não para de escrever é saudado em CALMA_MAX
const CALMA_MS = 15000, CALMA_MAX = 45000;
const calmaAte = (conv, desde) => Math.min(Math.max(desde, conv?.ultimaRecebidaEm || 0) + CALMA_MS, desde + CALMA_MAX);
function autoDecidir(st, conv, a, agora) {
  if (!conv) return { fim: 'conversa apagada' };
  if (!st.filtro && doDoutor(conv)) return { fim: 'uma pessoa assumiu' };
  const daClinica = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed');
  if (st.filtro) {
    if (!conv.filtro || filtroAssumido(conv) || ['manual', 'duvida', 'erro'].includes(conv.filtro.st)) return { fim: 'uma pessoa assumiu' };
    if (st.pend) { // resposta que chegou fora do horário: continua às 6h
      if (agora - (conv.ultimaRecebidaEm || st.desde) > JANELA_META) return { fim: 'passou das 24 h' };
      return autoNaJanela(a, agora) ? { pend: true } : { espera: true };
    }
    if (conv.filtro.st !== 'andamento') return { fim: conv.filtro.st };
    const ult = daClinica[daClinica.length - 1];
    if (ult && conv.msgs.some(m => m.de === 'paciente' && m.em > ult.em)) return { espera: true }; // o webhook está respondendo
  }
  const passo = daClinica.length ? Math.max(1, st.passo) : st.passo;
  if (!st.filtro && daClinica.length && conv.msgs.some(m => m.de === 'paciente' && m.em > daClinica[0].em)) return { fim: 'respondeu' };
  // As boas-vindas já responderam a pergunta dele: quem chama de novo é a retomada (auto:sumiu), não a régua de quem nunca respondeu.
  // Esta linha só espera marcar "Não respondeu" (autoNaoRespondeu) e acaba
  if (a.sumiu.ligado && !st.filtro && daClinica.some(m => m.noite && !/^pf/.test(m.noite))) return st.nr || !daClinica[daClinica.length - 1].auto ? { fim: 'segue na retomada' } : { espera: true };
  const p = a.passos[passo];
  if (passo > 1 && daClinica.some(m => ['a3', 'a3b'].includes(m.passo))) return { fim: 'terminou' }; // já recebeu a última pela régua antiga, que tinha uma mensagem a menos
  if (!p || !String(p.texto || '').trim()) return { fim: 'terminou' };
  if (agora - (conv.ultimaRecebidaEm || st.desde) > JANELA_META) return { fim: 'passou das 24 h' };
  if (passo > 0 && !daClinica.length) return { espera: true }; // chamou de madrugada: espera a resposta manual
  if (st.noite && passo === 0) return autoNaJanela(a, agora) ? { passo } : { espera: true }; // chamou de madrugada: sai às 6h
  const base = passo === 0 ? st.desde : Math.max(daClinica[daClinica.length - 1].em, st.tentou || 0);
  if (agora < base + p.min * 60000 || passo === 0 && st.madrugada && agora < calmaAte(conv, st.desde)) return { espera: true };
  // A primeira resposta vale o horário em que ele chamou; os lembretes, o horário de agora
  if (passo > 0 && daMadrugada({ ultimaRecebidaEm: conv.ultimaRecebidaEm || st.desde }, agora, horaBrasilia)) return { passo }; // chegou e parou nesta madrugada: tempos normais (Dr. Cádes, 28/12/2026)
  if (passo > 0 && p.min > 30 && !autoNaJanela(a, agora)) return { espera: true };
  if (p.manha && horaBrasilia(agora) < p.manha) return { espera: true }; // passou da meia-noite: sai de manhã, a partir desta hora
  return { passo };
}
const DIA = 24 * 3600000;
// Pediu para deixar para depois e o dia chegou: manda o "oi". Sem mensagem grátis possível (ou se ela falhar), avisa o celular da clínica
async function retornoChamar(id, a, agora) {
  const l = await ler(`lead:${id}`), conv = l && await ler(`wa:conv:${digitos(l.wa)}`), como = l && retornoComo(l, conv, a, agora, horaBrasilia);
  if (!como) return;
  l.retorno.avisado = agora; // marca antes: se falhar, não repete a cada hora
  hist(l, 'Chegou o dia de chamar de novo');
  await gravar(`lead:${l.id}`, l, l.criadoEmMs);
  const base = { para: conv?.wa, leadId: l.id, auto: true, noite: 'retorno', lembrete: 'volta' }, r = a.retorno;
  const reserva = (a.modelos || []).find(m => m.nome === r.reserva);
  const modos = como === 'livre' ? [{ interativo: { texto: r.texto, botoes: r.botoes.map(t => ({ id: /^não/i.test(t) ? 'interesse|nao' : 'modelo|sim', t })) } }]
    : como === 'modelo' ? (await Promise.all([r, reserva].filter(m => m?.nome).map(modeloEmUso))).map(m => ({ template: { nome: m.nome, texto: m.texto, botoes: m.botoes } })) : [];
  let saiu = false;
  for (const m of modos) { // o modelo próprio ainda pode estar em análise na Meta: aí vai o do 3º dia, já aprovado
    try { await enviar({ ...base, ...m }); saiu = true; break; } catch (e) { console.error('retorno', e.message); }
  }
  const atual = await ler(`lead:${id}`);
  if (atual) { hist(atual, saiu ? 'Mensagem do dia combinado enviada pelo sistema' : 'A mensagem do dia combinado precisa ser enviada pela clínica'); await gravar(`lead:${id}`, atual, atual.criadoEmMs); }
  if (!saiu) await avisarAparelhos({ naTela: true, titulo: '📅 Chamar de novo: ' + (l.nome || l.fone), texto: 'Pediu para falar hoje. O sistema não conseguiu mandar sozinho: chame você.', wa: digitos(l.wa), tag: 'wa-' + digitos(l.wa) + '-retorno', grupo: 'wa-' + digitos(l.wa) }).catch(e => console.error('push', e.message));
}
// Datas que leads disseram antes de o sistema ler sozinho (conferidas nas conversas em 24/12/2026). Pode sair depois de 09/01/2027
const RETORNOS_LIDOS = { ld_mxzb7r274x5m3: '2027-01-06', ld_mxyz8d2mic4w0: '2026-12-26', ld_mxz3wpb3howyo: '2026-12-28', ld_my04n65r6nmdn: '2026-12-26', ld_my02phbgag8d7: '2026-12-26', ld_mxzsmmz7knyxk: '2027-01-09', ld_my09nwq5rciil: '2026-12-30', ld_my1t4aan6ghkz: '2026-12-26' };
// ---------- "Chamar de novo" (chamar-de-novo.json): modelos enviados uma vez para a Meta aprovar; quem manda é a clínica, na conversa ----------
const WABA_ID = process.env.WHATSAPP_WABA_ID || '989157504060698'; // conta do WhatsApp na Meta (não é segredo)
// Todos os que precisam existir na Meta: os do botão, os do 3º e 6º dia e o do dia combinado (o mesmo nome aparece uma vez só)
const MODELOS = [...new Map([...SEGUIR, ...AUTO_PADRAO.modelos, AUTO_PADRAO.retorno, RECADO, ...CHAMAR].filter(m => m.nome).map(m => [m.nome, m])).values()];
let modelosVistos = null, modelosCriados = false;
async function modelosStatus() {
  if (modelosVistos && Date.now() - modelosVistos.em < 60000) return modelosVistos.lista;
  const j = await graph(`/${WABA_ID}/message_templates?fields=name,status,category,rejected_reason&limit=200`);
  const lista = Object.fromEntries((j.data || []).filter(t => MODELOS.some(m => m.nome === t.name || m.antes?.nome === t.name || m.antigos?.some(x => x.nome === t.name))).map(t => [t.name, { st: t.status, cat: t.category, ...(t.rejected_reason && t.rejected_reason !== 'NONE' ? { motivo: t.rejected_reason } : {}) }]));
  modelosVistos = { em: Date.now(), lista };
  return lista;
}
// Texto novo em análise na Meta: enquanto não aprova, continua saindo a versão anterior já aprovada (m.antes)
async function modeloEmUso(m) {
  if (!m.antes) return m;
  const st = await modelosStatus().catch(e => { console.error('modelos', e.message); return {}; });
  return st[m.nome]?.st === 'APPROVED' ? m : { ...m, ...m.antes };
}
// O agendador manda para aprovação o que ainda não existe na Meta. Se der erro, tenta de novo 10 minutos depois, até 5 vezes
async function modelosCriar(agora) {
  if (modelosCriados) return;
  const K = 'config:modelos_chamar', feito = await ler(K) || {};
  const faltam = MODELOS.filter(m => !feito[m.nome]?.ok);
  if (!faltam.length) { modelosCriados = true; return; }
  const vez = faltam.filter(m => !feito[m.nome] || feito[m.nome].n < 5 && agora - feito[m.nome].em > 600000);
  if (!vez.length) return;
  for (const m of vez) feito[m.nome] = { em: agora, n: (feito[m.nome]?.n || 0) + 1 };
  await gravar(K, feito); // marca antes: a próxima chamada não repete
  let ha = {}, erro = '';
  try { ha = await modelosStatus(); } catch (e) { erro = e.message; }
  for (const m of vez) {
    try {
      if (erro) throw new Error(erro);
      if (!ha[m.nome]) await graph(`/${WABA_ID}/message_templates`, { name: m.nome, language: 'pt_BR', category: 'MARKETING',
        components: [{ type: 'BODY', text: m.texto, ...(m.exemplo ? { example: { body_text: [m.exemplo] } } : {}) }, ...(m.botoes.length ? [{ type: 'BUTTONS', buttons: m.botoes.map(text => ({ type: 'QUICK_REPLY', text })) }] : [])] });
      feito[m.nome].ok = true;
    } catch (e) { feito[m.nome].erro = e.message; console.error('modelo', m.nome, e.message); }
  }
  modelosVistos = null;
  await gravar(K, feito);
}
// Confere no servidor antes de mandar: modelo aprovado, prazo grátis aberto (conv.gratisAte vem da Meta) e lead que não pediu para parar
async function chamarDeNovo(b) {
  const novo = CHAMAR.find(x => x.id === b.chamar), conv = await ler(`wa:conv:${digitos(b.para)}`);
  if (!novo || !conv) throw new Error('Conversa ou mensagem não encontrada');
  if (!(conv.gratisAte > Date.now() + 5 * 60000)) throw new Error('O prazo grátis desta conversa acabou: a mensagem seria cobrada');
  const l = conv.leadId ? await ler(`lead:${conv.leadId}`) : null;
  if (l?.optout) throw new Error('Este lead pediu para não receber mensagens');
  const m = await modeloEmUso(novo);
  if ((await modelosStatus())[m.nome]?.st !== 'APPROVED') throw new Error('A Meta ainda não aprovou esta mensagem');
  return enviar({ para: conv.wa, leadId: conv.leadId, template: { nome: m.nome, texto: m.texto, botoes: m.botoes, toque: `chamar|${m.id}` } });
}
// Liga o automático, como o botão da conversa, em todos os leads de uma etapa. Não manda nada: devolve só as contagens
async function automaticoEtapa(etapa, leads) {
  const convs = await lerPrefixo('wa:conv:'), geral = noiteCfg(await lerCfg()).agoraEm > 0;
  const n = { total: 0, ligadas: 0, jaLigadas: 0, paciente: 0, pediuParaSair: 0, semConversa: 0, enviariaNaHora: 0, falhou: 0 };
  const fila = leads.filter(l => l.etapa === etapa);
  n.total = fila.length;
  await Promise.all([0, 1, 2, 3, 4].map(async () => {
    for (let l; (l = fila.shift());) {
      const c = convs.find(x => x.leadId === l.id);
      if (l.pid) n.paciente++;
      else if (l.optout) n.pediuParaSair++;
      else if (!c) n.semConversa++;
      else if (!noiteAssumida(c) && (c.noite?.ligado || geral)) n.jaLigadas++;
      // só desligada no botão, com o plano respondido e os dados completos: a releitura de hora em hora mandaria o pedido sem ele escrever
      else if (c.noite?.plano && !l.pan?.enviadoEm && !noiteAssumida({ ...c, noite: { ...c.noite, manual: 0 } }) && noiteDados(c)?.nome) n.enviariaNaHora++;
      else try { const r = await conversaAutomatico(digitos(c.wa), true); n[r.ok ? 'ligadas' : 'falhou']++; } catch (e) { n.falhou++; console.error('automático', e.message); }
    }
  }));
  return n;
}
// Tarefas pontuais (lib/pontuais.js): reserva a linha antes de agir, então nunca roda duas vezes
async function pontuaisRodar(agora) {
  const vale = PONTUAIS.filter(p => agora >= p.desde && agora < p.ate);
  if (!vale.length) return;
  const feitas = (await supa(`/images?select=key&key=like.${encodeURIComponent('pontual:')}%25&limit=100`) || []).map(r => r.key);
  const faltam = vale.filter(p => !feitas.includes('pontual:' + p.id));
  if (!faltam.length) return;
  const leads = await lerPrefixo('lead:');
  for (const p of faltam) {
    const K = 'pontual:' + p.id;
    try { await supa('/images', { method: 'POST', prefer: 'return=minimal', body: JSON.stringify({ key: K, data: JSON.stringify({ st: 'rodando', em: agora }), created_at: agora }) }); }
    catch { continue; } // outra chamada já pegou
    let st, id = '', ck = '', n;
    if (p.precoVer) { // parcelas no cartão que a clínica mandou desde essa hora: só os valores
      const ditas = [];
      for (const c of await lerPrefixo('wa:conv:')) for (const x of c.msgs || []) if (x.de === 'clinica' && x.em >= p.precoVer)
        for (const y of String(x.texto || '').matchAll(/\b\d{1,2}\s*(?:x|vezes) de R\$\s*[\d.,]*\d/g)) ditas.push([new Date(x.em).toISOString().slice(11, 19), y[0]]);
      await gravar(K, { st: 'conferido', em: agora, n: { ditas: ditas.slice(0, 80), total: ditas.length } }, agora);
      continue;
    }
    if (p.preco) { // um preço da Tabela de valores (lib/taxas-cartao.js)
      const n = await trocarPreco(supa, p.preco).catch(e => ({ erro: e.message.slice(0, 120) }));
      await gravar(K, { st: n.trocou === 1 ? 'trocado' : 'falhou', em: agora, n }, agora);
      continue;
    }
    if (p.taxas) { // taxas da maquininha e preços no cartão da Tabela de valores (lib/taxas-cartao.js)
      const n = await trocarTaxas(supa, p.taxas).catch(e => ({ erro: e.message.slice(0, 120) }));
      taxasGuardadas.em = 0;
      await gravar(K, { st: n.erro ? 'falhou' : 'trocadas', em: agora, n }, agora);
      continue;
    }
    if (p.automatico) {
      const n = await automaticoEtapa(p.automatico, leads).catch(e => ({ erro: e.message.slice(0, 80) }));
      await gravar(K, { st: n.erro ? 'falhou' : 'ligado', em: agora, n }, agora);
      continue;
    }
    if (p.reguaVer) { // só leitura: o que a régua fará, hora a hora, com cada lead parado. Sem nome nem telefone
      const n = { total: {}, exame: [] };
      try {
        n.guardadas = await tarefasGuardar(agora);
        const a = autoCfg(await lerCfg()), lista = await seguirLista(), H1 = 3600000, F = require('../fases.js'), { soCoroa: coroa } = require('../lib/madrugada.js');
        const quando = []; // 3 horas por dia bastam, e a conta não prende o servidor
        for (let t = Math.ceil(agora / H1) * H1; t < agora + 9 * DIA; t += H1) { const h = horaBrasilia(t); if ([9, 14, 19].includes(h)) quando.push([t, h, diaBrasilia(t).slice(8)]); }
        const simula = (l0, c0) => {
          const l = JSON.parse(JSON.stringify(l0)), conv = JSON.parse(JSON.stringify(c0)), sai = [];
          for (const [t, h, dia] of quando) {
            const d = h >= SEGUIR_INI && h < SEGUIR_FIM ? seguirDecidir(l, conv, t) : null, id = d?.passo?.id;
            if (d?.perdido) { sai.push(dia + (d.perdido === 'Sem resposta' ? ' perdido' + d.regua : ' perdido outro')); break; }
            if (!id || !seguirVia(conv, t)) continue;
            l.modelos = { ...(l.modelos || {}), [id]: new Date(t).toISOString() }; conv.msgs.push({ de: 'clinica', auto: true, em: t, tipo: 'template', texto: '', passo: id }); sai.push(dia + ' ' + id);
          }
          return sai.join(', ') || 'nada';
        };
        for (const { l, conv } of lista) {
          await new Promise(ok => setImmediate(ok));
          const ms = (conv.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction' && !m.apagada), ult = ms[ms.length - 1], hum = ms.filter(m => m.de === 'clinica' && !m.auto).pop();
          const sims = [simula(l, conv)], dd = t => t ? Number(((agora - t) / DIA).toFixed(1)) : null;
          sims.forEach((s, i) => { for (const x of s.split(', ')) { const k = `${i} ${x}`; n.total[k] = (n.total[k] || 0) + 1; } });
          const R = reguaDe(l, conv, ms).regua, kr = 'regua ' + R; n.total[kr] = (n.total[kr] || 0) + 1;
          const ac = require('../lib/retorno.js').combinado(conv); if (ac) (n.acordo ||= []).push([String(l.id).slice(-5), l.etapa, ac.recusou ? 'recusou' : diaBrasilia(ac.ate).slice(5) + (ac.ate > agora ? '' : ' passou'), l.retorno ? 'ret' : '', sims[0]].join(' '));
          if (sims[0] === 'nada' || p.lista) n.exame.push(['r' + R, String(l.id).slice(-5), l.etapa, F.faseDe(l, conv), F.calorDe(l, conv).cor, noiteAssumida(conv) ? 'mao' : conv.noite?.livre ? 'verde' : 'auto', coroa(conv) ? 'coroa' : '', ult?.de === 'paciente' ? 'dele' : ult?.auto ? 'robo' : 'mao', ult?.status || '', dd(conv.ultimaRecebidaEm), dd(ult?.em), dd(hum?.em), F.vezDe(l, conv, agora)?.motivo || '', ...sims].join('|'));
        }
        n.modelos = Object.fromEntries(Object.entries(await modelosStatus()).map(([k, v]) => [k, v.st + (v.motivo ? ' ' + v.motivo : '')]));
      } catch (e) { n.erro = e.message.slice(0, 200); }
      await gravar(K, { st: n.erro ? 'falhou' : 'conferida', em: agora, n }, agora);
      continue;
    }
    if (p.seguirVer) { // só contagens: quem receberia o quê, sem mandar nada
      const n = { leads: 0, agora: {}, aviso9: '', aviso17: '' };
      try {
        const a = autoCfg(await lerCfg()), lista = await seguirLista(); n.leads = lista.length;
        for (const t of p.seguirVer) for (const { l, conv } of lista) { const d = seguirDecidir(l, conv, t), k = d && (d.perdido ? 'perdido' : `${d.passo.id} ${seguirVia(conv, t) || 'não grátis'}`); if (k) (n.agora[new Date(t).toISOString().slice(5, 13)] ||= {})[k] = (n.agora[new Date(t).toISOString().slice(5, 13)][k] || 0) + 1; }
        n.aviso9 = seguirAviso(lista, 9, agora)?.texto || ''; n.aviso17 = seguirAviso(lista, 17, agora)?.titulo || '';
        n.modelos = Object.fromEntries(Object.entries(await modelosStatus()).filter(([k]) => /^seguir_/.test(k)).map(([k, v]) => [k, v.st]));
      } catch (e) { n.erro = e.message.slice(0, 100); }
      await gravar(K, { st: n.erro ? 'falhou' : 'conferida', em: agora, n }, agora);
      continue;
    }
    if (p.perdidosVer) { // só conta: quantos Perdidos estavam arquivados e quantos não, por qual caminho, e o que o sistema mandou entre o Perdido e a mensagem seguinte da pessoa
      const n = { arquivados: {}, naLista: {}, depois: {}, conferidos: 0 };
      try {
        const convs = new Map((await lerPrefixo('wa:conv:')).map(c => [c.leadId, c])), soma = (o, k) => { o[k] = (o[k] || 0) + 1; };
        for (const x of leads) {
          const c = convs.get(x.id), hs = (x.hist || []).filter(h => /^Perdido: /.test(h.txt)), mao = h => !/Conversa arquivada|\(.+\)$/.test(h?.txt || '');
          if (c && ['perdido', 'fora_perfil'].includes(x.etapa)) soma(x.arquivadoEm >= (x.etapaEm || 0) ? n.arquivados : n.naLista, `${mao(hs[hs.length - 1]) ? 'à mão' : 'sistema'}: ${String(x.motivoPerda || '').split(' · ')[0]}`);
          for (const h of c ? hs : []) {
            const de = Date.parse(h.em), volta = Math.min(...c.msgs.filter(y => y.de === 'paciente' && y.em > de).map(y => y.em), Infinity);
            n.conferidos++;
            for (const y of c.msgs) if (y.de === 'clinica' && y.auto && y.status !== 'failed' && y.em > de + 60000 && y.em < volta) soma(n.depois, `${mao(h) ? 'à mão' : 'sistema'}: ${y.lembrete || y.passo || y.noite || 'outra'}`);
          }
        }
      } catch (e) { n.erro = e.message.slice(0, 100); }
      await gravar(K, { st: n.erro ? 'falhou' : 'conferido', em: agora, n }, agora);
      continue;
    }
    if (p.encerrou) { // confere se a mensagem de 24 horas de quem encerrou está agendada; se não estiver, agenda
      const n = { achou: 0, agendada: 0, criada: 0 };
      try {
        for (const conv of await lerPrefixo('wa:conv:')) {
          const x = conv.msgs?.find(m => m.noite === 'atelogo' && m.em >= p.encerrou[0] && m.em < p.encerrou[1]), l = x && await ler(`lead:${conv.leadId}`);
          if (!l || conv.msgs[conv.msgs.length - 1] !== x) continue;
          n.achou++; n.etapa = l.etapa; n.pagou = escolheuPagar(conv);
          if (await ler(`auto:desp:${digitos(conv.wa)}`)) n.agendada++;
          else if (!l.pid && !l.optout && !conv.noite?.vistos?.includes('analisou')) {
            if (l.etapa === 'perdido') { delete l.desfecho; delete l.arquivadoEm; l.motivoPerda = null; setEtapa(l, 'conversa', 'Encerrou depois do orçamento: aguarda a mensagem de 24 horas'); await gravar(`lead:${l.id}`, l, l.criadoEmMs); }
            await despedidaMarcar(conv, l, conv.ultimaRecebidaEm); n.criada++;
          }
          n.sai = new Date(despedidaEm(conv.ultimaRecebidaEm)).toISOString();
        }
      } catch (e) { n.erro = e.message.slice(0, 80); }
      await gravar(K, { st: n.erro ? 'falhou' : 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.propostaVer) { // só lê: quantas conversas batem e, se for uma só, se a proposta combina com ela (lib/proposta-programada.js)
      const n = { iniciais: 0, mil: 0, ambos: 0 };
      try {
        const convs = await lerPrefixo('wa:conv:'), achados = [];
        for (const x of leads.filter(x => x.wa)) {
          const conv = convs.find(c => c.leadId === x.id || digitos(c.wa) === digitos(x.wa)), i = iniciais(x, conv), mil = !!conv && disseMil(conv);
          if (i) n.iniciais++;
          if (mil) n.mil++;
          if (i && mil) achados.push({ x, conv });
        }
        n.ambos = achados.length;
        if (achados.length === 1) Object.assign(n, conferir(achados[0].conv, achados[0].x, p.propostaVer));
      } catch (e) { n.erro = e.message.slice(0, 80); }
      await gravar(K, { st: n.erro ? 'falhou' : 'conferido', em: agora, n }, agora);
      continue;
    }
    if (p.proposta) { // manda a proposta aprovada para a única conversa que bate; na dúvida, não manda e avisa a clínica
      const n = { achou: 0 };
      let st = 'naoenviou', porque = '', l = null, conv = null, aberta = {};
      try {
        const convs = await lerPrefixo('wa:conv:'), achados = [];
        for (const x of leads.filter(x => x.wa)) {
          const c = convs.find(c => c.leadId === x.id || digitos(c.wa) === digitos(x.wa));
          if (c && iniciais(x, c) && disseMil(c)) achados.push(x);
        }
        n.achou = achados.length;
        if (achados.length === 1) { l = await ler(`lead:${achados[0].id}`); ck = `wa:conv:${digitos(l.wa)}`; conv = await ler(ck); aberta = { wa: conv.wa, grupo: 'wa-' + digitos(conv.wa) }; }
        porque = !l ? 'Não achei uma conversa só' : impede(conv, l, p.proposta, agora, soCortesia);
        if (!porque) {
          st = 'enviando';
          await atualizarConv(ck, c => { c.noite = { vistos: [], ...(c.noite || {}), em: c.noite?.em || agora, manual: agora }; }); // a resposta dela é com o doutor
          await enviarPartes({ para: conv.wa, leadId: l.id, auto: true, passo: 'proposta' }, PROPOSTA.map(texto => ({ texto })));
          st = 'enviada';
          l = await ler(`lead:${l.id}`);
          hist(l, 'Proposta de tratamento programado enviada a pedido do doutor: R$ 1.000,00 + 21 boletos de R$ 499,00');
          await gravar(`lead:${l.id}`, l, l.criadoEmMs);
        }
      } catch (e) { n.erro = e.message.slice(0, 80); porque = 'O envio falhou no meio. Confira a conversa'; }
      n.porque = porque;
      await gravar(K, { st, em: agora, n }, agora);
      await avisarAparelhos({ titulo: (st === 'enviada' ? '✅ Proposta enviada: ' : '⚠ Proposta não enviada: ') + (l?.nome || 'tratamento programado'), texto: st === 'enviada' ? 'Quando ela responder, é com você: o automático está parado nesta conversa.' : porque, ...aberta, tag: 'proposta-' + p.id }).catch(e => console.error('push', e.message));
      continue;
    }
    if (p.naoLidas) { // cria a linha das mensagens que já estavam sem ler, pela mesma conta da tela (mktWaNaoLidas)
      const n = { conversas: 0, mensagens: 0 };
      try {
        const lidas = new Map((await supa(`/images?select=key,data&key=like.${encodeURIComponent('wa:lida:')}%25&limit=1000`) || []).map(r => [r.key.slice(8), Number(r.data) || 0])), linhas = [];
        for (const c of await lerPrefixo('wa:conv:')) {
          const ate = (c.msgs || []).reduce((t, x) => x.de === 'clinica' && !x.auto && x.status !== 'failed' ? Math.max(t, x.em || 0) : t, Math.max(lidas.get(c.wa) || 0, p.naoLidas));
          const novas = (c.msgs || []).filter(x => x.de === 'paciente' && x.em > ate);
          if (novas.length) n.conversas++;
          linhas.push(...novas.map(x => ({ key: naoLidaChave(c.wa, x.em, x.id), data: '1', created_at: x.em })));
        }
        n.mensagens = linhas.length;
        if (linhas.length) await supa('/images', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: JSON.stringify(linhas) });
      } catch (e) { n.erro = e.message.slice(0, 80); }
      await gravar(K, { st: n.erro ? 'falhou' : 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.maoVer) { // só lê: por que o lembrete de quem não respondeu à clínica saiu ou não. Sem nome, telefone nem texto
      const n = { casos: [] };
      try {
        const a = autoCfg(await lerCfg()), F = require('../fases.js'), { maoEspera } = require('../lib/mao.js'), { combinado } = require('../lib/retorno.js');
        const linhas = (await supa(`/images?select=key&key=like.${encodeURIComponent('auto:')}%25&limit=1000`) || []).map(r => r.key), convs = await lerPrefixo('wa:conv:');
        for (const c of convs) {
          const x = leads.find(y => y.id === c.leadId), ms = (c.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction' && !m.apagada), ult = ms[ms.length - 1], minha = ms.filter(m => m.de === 'clinica' && !m.auto).pop();
          if (!x || !minha || minha.em < p.maoVer || p.nome && ![x.nome, c.nome].some(t => p.nome.test(t))) continue;
          const t = String(minha.texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), h = e => e ? new Date(e - 3 * 3600000).toISOString().slice(5, 16) : null, d = maoDecidir(c, x, a, agora, horaBrasilia), s = seguirDecidir(x, c, agora), amanha = [0, 1, 2, 3, 4, 5, 6].map(k => { const t = Math.ceil(agora / DIA) * DIA + 13 * 3600000 + k * DIA, r = seguirDecidir(x, c, t); return (r?.passo?.id || r?.perdido || '-') + ':' + (seguirVia(c, t) || 'sem via'); });
          n.casos.push({ etapa: x.etapa, fase: F.faseDe(x, c), minha: h(minha.em), tipo: minha.tipo, status: minha.status, passo: minha.passo || '', dele: h(c.ultimaRecebidaEm), ultDe: ult.de, ultAuto: !!ult.auto, ultLembrete: ult.lembrete || '', assumida: noiteAssumida(c), pid: !!x.pid, filtro: !!c.filtro, retorno: x.retorno ? (x.retorno.avisado ? 'avisado' : 'marcado') : '', combinado: Object.keys(combinado(c) || {}).join(),
            pergunta: /\?/.test(t), fico: /disposicao|aguard|por nada|de nada|obrigad|qualquer duvida|so chamar|so me chamar/.test(t), tchau: /boas festas|feliz|boa viagem|bom descanso|ate (mais|logo|breve|amanha)|tchau|nos procure|combinado/.test(t), espera: maoEspera(c, x, agora) || 'nada', decide: d.fim ? 'fim' : d.espera ? 'espera' : 'manda', regua: s?.passo?.id || s?.perdido || '', amanha, linhas: linhas.filter(k => k.endsWith(digitos(c.wa))).map(k => k.split(':').slice(0, -1).join(':')) });
        }
      } catch (e) { n.erro = e.message.slice(0, 80); }
      await gravar(K, { st: 'conferido', em: agora, n }, agora);
      continue;
    }
    if (p.seguirHoje) { // só conta: as mensagens das 4 réguas que saíram hoje, por passo e situação, e as que ainda faltam
      const n = { saiu: {}, falta: {}, erros: {} };
      try {
        const ids = SEGUIR.map(x => x.id);
        for (const { l, conv } of await seguirLista()) {
          for (const x of conv.msgs || []) if (x.em >= p.seguirHoje && ids.includes(x.passo)) { const k = x.passo + ' ' + (x.status || 'enviada'); n.saiu[k] = (n.saiu[k] || 0) + 1; if (x.status === 'failed') { const e = String(x.erro?.codigo || x.erro || '').replace(/\d{8,}/g, '#').slice(0, 60); n.erros[e] = (n.erros[e] || 0) + 1; } }
          const d = seguirDecidir(l, conv, agora), k = d?.passo?.id || (d?.perdido && 'perdido');
          if (k) n.falta[k] = (n.falta[k] || 0) + 1;
        }
      } catch (e) { n.erro = e.message.slice(0, 80); }
      await gravar(K, { st: 'conferido', em: agora, n }, agora);
      continue;
    }
    if (p.presosVer) { // só conta: a última mensagem da conversa é um toque nas perguntas, e nada saiu depois
      const n = { conversas: 0, presos: [] };
      try {
        for (const c of await lerPrefixo('wa:conv:')) {
          const x = (c.msgs || []).filter(y => y.status !== 'failed' && y.tipo !== 'reaction').pop();
          if (!x || x.em < p.presosVer) continue;
          n.conversas++;
          if (x.de === 'paciente' && /^p\|/.test(x.botao || '') && agora - x.em > 5 * 60000) n.presos.push([new Date(x.em - 3 * 36e5).toISOString().slice(5, 16), x.botao, c.noite?.perfil?.q || '', c.noite?.manual ? 'manual' : 'auto', leads.find(l => l.id === c.leadId)?.etapa || '']);
        }
      } catch (e) { n.erro = e.message.slice(0, 80); }
      await gravar(K, { st: 'conferido', em: agora, n }, agora);
      continue;
    }
    if (p.escreveVer) { // só conta: quem escreve em vez de tocar, e o que o automático respondeu
      const n = { dias: {}, grupos: {} }, SAIU = { anotar: /^Só para eu anotar certinho/i, orcamento: /^Para eu te passar o orçamento certo/i, antes: /^Vou te ajudar com isso! Antes/i, naoCompreendeu: /^Nós não estamos conseguindo/i, naoEntendi: /^Não (compreendi|entendi)/i, pessoa: /doutor.*responde|vou passar/i };
      try {
        for (const c of await lerPrefixo('wa:conv:')) {
          const ms = (c.msgs || []).filter(x => x.status !== 'failed' && x.tipo !== 'reaction'), novo = ms[0]?.em >= p.escreveVer && ms[0].de === 'paciente';
          let q = '', ant = '';
          const erro = {};
          for (const x of ms) {
            if (x.de === 'clinica') {
              if (!x.auto || x.lembrete) continue;
              for (const k in SAIU) if (SAIU[k].test(x.texto || '')) erro[k] = 1 + (erro[k] || 0);
              if (x.botoes?.length && /^pf/.test(x.noite || '')) { if (x.texto === ant) erro.repetiu = 1 + (erro.repetiu || 0); ant = x.texto; q = x.noite; } else if (x.noite === 'pfsimulacao') q = '';
            } else if (x.em >= p.escreveVer) {
              const d = n.dias[new Date(x.em - 3 * 36e5).toISOString().slice(5, 10)] ||= { tocou: 0, escreveu: 0, noRoteiro: 0 };
              if (x.botao) d.tocou++; else if (x.tipo === 'text') { d.escreveu++; if (q) d.noRoteiro++; }
            }
          }
          if (!novo) continue;
          const dele = ms.filter(x => x.de === 'paciente'), toques = dele.filter(x => x.botao).length, textos = dele.filter(x => x.tipo === 'text' && !x.botao).length - 1; // sem a primeira, que vem do anúncio
          const g = n.grupos[textos >= 3 && textos > toques ? 'escreve' : textos >= 1 ? 'mistura' : toques ? 'toca' : 'calado'] ||= { conversas: 0, orcamento: 0, manual: 0, comErro: 0, erros: {} };
          g.conversas++; if (ms.some(x => x.noite === 'pfsimulacao')) g.orcamento++; if (c.noite?.manual) g.manual++;
          if (Object.keys(erro).length) g.comErro++;
          for (const k in erro) g.erros[k] = (g.erros[k] || 0) + 1;
          const i = ms.findIndex(x => x.botao === 'p|pesquisa'); if (i >= 0) { n.pesquisa = (n.pesquisa || 0) + 1; if (ms.slice(i + 1, i + 4).some(x => x.noite === 'pfsimulacao')) n.pesquisaOrcamento = (n.pesquisaOrcamento || 0) + 1; }
        }
      } catch (e) { n.erro = e.message.slice(0, 80); }
      await gravar(K, { st: 'conferido', em: agora, n }, agora);
      continue;
    }
    if (p.prazoVer) { // só conta: quem recebeu o orçamento desde então sem ter respondido quando pretende fazer
      const n = { orcamentos: 0, semResposta: 0, peloSilencio: 0, outro: 0, depois: { calado: 0, respondeu: 0 } };
      try {
        for (const c of await lerPrefixo('wa:conv:')) {
          const ms = (c.msgs || []).filter(x => x.status !== 'failed'), i = ms.findIndex(x => x.noite === 'pfsimulacao' && x.em >= p.prazoVer);
          if (i < 0 || !c.noite?.perfil) continue;
          n.orcamentos++;
          const q = ms.slice(0, i).map(x => x.noite === 'pfprazo').lastIndexOf(true);
          if (q < 0 || ms.slice(q + 1, i).some(x => x.de === 'paciente')) { if (!c.noite.perfil.prazo) n.outro++; continue; }
          n.semResposta++;
          const l = leads.find(x => x.id === c.leadId);
          if ((l?.hist || []).some(h => /Não respondeu a última pergunta/.test(JSON.stringify(h)))) n.peloSilencio++;
          n.depois[ms.slice(i).some(x => x.de === 'paciente') ? 'respondeu' : 'calado']++;
        }
      } catch (e) { n.erro = e.message.slice(0, 80); }
      await gravar(K, { st: 'conferido', em: agora, n }, agora);
      continue;
    }
    if (p.chaveNova) { // só conta: o que chegou e saiu no WhatsApp desde a troca da chave
      const n = { recebidas: 0, enviadas: {} };
      for (const c of await lerPrefixo('wa:conv:')) for (const x of c.msgs || []) if (x.em >= p.chaveNova) { if (x.de === 'paciente') n.recebidas++; else n.enviadas[x.status || 'enviada'] = (n.enviadas[x.status || 'enviada'] || 0) + 1; }
      await gravar(K, { st: 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.metaEvento) { // só lê: o que a chave do WhatsApp pode fazer, o conjunto de dados ligado à conta e os avisos já enviados
      const n = {};
      try { n.permissoes = ((await graph('/me/permissions')).data || []).filter(x => x.status === 'granted').map(x => x.permission); } catch (e) { n.erroPermissoes = e.message.slice(0, 160); }
      try { const r = await graph(`/${WABA_ID}/dataset`); n.conjunto = r.id || r.dataset_id || r.data?.[0]?.id || 'nenhum'; } catch (e) { n.erroConjunto = e.message.slice(0, 160); }
      // A chave lê o número da clínica e é do aplicativo que recebe as mensagens?
      try { n.numero = !!(await graph(`/${WA_PHONE_ID}?fields=id`)).id; } catch (e) { n.erroNumero = e.message.slice(0, 160); }
      try { const app = (await graph('/app')).id; n.recebe = ((await graph(`/${WABA_ID}/subscribed_apps`)).data || []).some(x => x.whatsapp_business_api_data?.id === app); } catch (e) { n.erroRecebe = e.message.slice(0, 160); }
      if (p.criar && n.conjunto === 'nenhum' && n.permissoes?.includes('whatsapp_business_manage_events')) { // a Meta devolve o que já existe, se houver
        try { const r = await graph(`/${WABA_ID}/dataset`, {}); n.criado = r.id || r.dataset_id || Object.keys(r).join(','); } catch (e) { n.erroCriar = e.message.slice(0, 160); }
      }
      await gravar(K, { st: 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.sinais) { // pente-fino dos sinais de lead quente (lib/sinais.js): só marca as fichas e conta
      const n = { conversas: 0, exame: 0, enviou: 0, pediu: 0, agendou: 0, quis: 0, primeiro: 0, semPagar: 0, tirouPrimeiro: 0, tirouContatar: 0, contatar: 0, contatarMao: 0, algum: 0, doAnuncio: 0, comClique: 0, novosExame: 0 }, convs = new Map((await lerPrefixo('wa:conv:')).map(c => [c.leadId, c]));
      try {
        for (const x of leads) {
          const conv = convs.get(x.id);
          if (!conv) continue;
          n.conversas++;
          const prova = JSON.parse(JSON.stringify(x)), tem = l => l.temExame === undefined || l.temExame === false && !(l.hist || []).some(h => /^Tirou a etiqueta: já tem exame/.test(h.txt || ''));
          // Foi o sistema que pôs em Entrar em contato, e não a clínica
          const auto = l => l.etapa === 'contatar' && !!l.retorno && /^Etapa:/.test((l.hist || []).filter(h => /^(Etapas?:|Movido para) .*Entrar em contato/.test(h.txt || '')).pop()?.txt || '');
          const mudar = l => { const feito = marcarSinais(l, conv); if (tem(l) && !l.temExame && temExameDe(conv, l) === true) { l.temExame = true; feito.push('Etiqueta: já tem exame'); }
            if (!podeContatar(l) && auto(l)) setEtapa(l, noiteAssumida(conv) ? 'manual' : 'conversa', 'Saiu de Entrar em contato: sem exame, sem pressa e sem pedido de raio-X');
            return feito; };
          let l = prova;
          mudar(prova);
          if (JSON.stringify(prova) !== JSON.stringify(x)) {
            l = await ler(`lead:${x.id}`);
            if (!l) continue;
            const antes = !!l.temExame, eraPrimeiro = !!l.primeiro, eraContatar = l.etapa === 'contatar';
            for (const t of mudar(l)) hist(l, t);
            if (l.temExame && !antes) n.novosExame++;
            if (eraPrimeiro && !l.primeiro) n.tirouPrimeiro++;
            if (eraContatar && l.etapa !== 'contatar') n.tirouContatar++;
            await gravar(`lead:${l.id}`, l, l.criadoEmMs);
          }
          if (l.temExame) n.exame++;
          if (l.sinais?.enviou) n.enviou++;
          if (l.pediuExame) n.pediu++;
          if (l.sinais?.quis) n.quis++;
          if (l.agendou) n.agendou++;
          if (l.primeiro) n.primeiro++;
          if (semComoPagar(l)) n.semPagar++;
          if (l.etapa === 'contatar') { n.contatar++; if (!podeContatar(l)) n.contatarMao++; }
          if (l.temExame || l.pediuExame || l.agendou) { n.algum++; if (l.anuncio?.id) n.doAnuncio++; if (l.anuncio?.ctwaClid) n.comClique++; }
        }
      } catch (e) { n.erro = e.message.slice(0, 80); }
      await gravar(K, { st: n.erro ? 'falhou' : 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.temExame) { // pente-fino: põe a etiqueta em quem já disse que tem a panorâmica ou a tomografia
      const n = { conversas: 0, marcados: 0, etapas: {} }, convs = new Map((await lerPrefixo('wa:conv:')).map(c => [c.leadId, c]));
      try {
        for (const x of leads) {
          const conv = convs.get(x.id);
          if (conv) n.conversas++;
          if (x.temExame !== undefined || temExameDe(conv, x) !== true) continue;
          const l = await ler(`lead:${x.id}`);
          if (!l || l.temExame !== undefined) continue;
          l.temExame = true;
          hist(l, 'Etiqueta: já tem exame');
          await gravar(`lead:${l.id}`, l, l.criadoEmMs);
          n.marcados++; n.etapas[l.etapa] = (n.etapas[l.etapa] || 0) + 1;
        }
      } catch (e) { n.erro = e.message.slice(0, 80); }
      await gravar(K, { st: n.erro ? 'falhou' : 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.nomeSujo) { // pente-fino: põe a etiqueta em quem já disse que tem o nome sujo e não tem avalista
      const n = { conversas: 0, marcados: 0, etapas: {}, soNome: 0 }, convs = new Map((await lerPrefixo('wa:conv:')).map(c => [c.leadId, c]));
      try {
        for (const x of leads) {
          const conv = convs.get(x.id);
          if (conv) n.conversas++;
          if (x.nomeSujo !== undefined || x.pid) continue;
          if (nomeSujoDe(conv, x) !== true) { if (x.perfil?.nome === 'restricao') n.soNome++; continue; }
          const l = await ler(`lead:${x.id}`);
          if (!l || l.nomeSujo !== undefined) continue;
          l.nomeSujo = true;
          hist(l, 'Etiqueta: nome sujo, sem avalista');
          await gravar(`lead:${l.id}`, l, l.criadoEmMs);
          n.marcados++; n.etapas[l.etapa] = (n.etapas[l.etapa] || 0) + 1;
        }
      } catch (e) { n.erro = e.message.slice(0, 80); }
      await gravar(K, { st: n.erro ? 'falhou' : 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.seguirTomo) { // recebeu o pedido de tomografia antes de as mensagens seguintes existirem
      const x = await ler('pontual:' + p.seguirTomo), conv = x?.st === 'enviada' && await ler(x.ck), l = conv && await ler(`lead:${conv.leadId}`), ok = l && !l.pid && !l.optout && !l.pan?.enviadoEm;
      if (ok) await tomoSeguir(conv.wa, l);
      await gravar(K, { st: ok ? 'marcado' : 'naoenviou', em: agora, ck: x?.ck }, agora);
      continue;
    }
    if (p.assinarTomo) { // o pedido precisa ir assinado: deixa o botão "Assinar e enviar" na conversa e o celular avisa. Não manda nada ao paciente
      const n = {}, x = await ler('pontual:' + p.assinarTomo), conv = x?.st === 'enviada' && await ler(x.ck), l = conv && await ler(`lead:${conv.leadId}`);
      try {
        if (l && !l.pid) {
          const d = dadosDaConversa(conv.msgs || []) || {};
          l.nome = l.nome || d.nome || ''; l.nascimento = l.nascimento || d.nascimento || l.dadosLidos?.nascimento || '';
          l.panPronta = { em: agora, plano: true, tomo: true };
          hist(l, 'Tem plano: falta o doutor assinar o pedido de tomografia');
          await gravar(`lead:${l.id}`, l, l.criadoEmMs);
          await atualizarConv(x.ck, c => { c.noite = { ...c.noite, plano: 'sim' }; });
          Object.assign(n, { ok: true, nome: !!l.nome, nascimento: !!l.nascimento, etapa: l.etapa, depois: conv.msgs.filter(y => y.em > x.em).map(y => `${y.de[0]}${y.auto ? '*' : ''} ${y.tipo} ${y.noite || y.passo || ''} ${y.status || ''}`) });
          await avisarAparelhos({ titulo: '✍ Assinar tomografia: ' + l.nome, wa: conv.wa, tag: `tomo-${l.id}`, texto: 'Vai fazer pelo plano. Toque para assinar no gov.br e enviar.' }).catch(e => console.error('push', e.message));
        }
      } catch (e) { n.erro = e.message.slice(0, 100); }
      await gravar(K, { st: n.ok ? 'pronto' : 'falhou', em: agora, n }, agora);
      continue;
    }
    if (p.procurar) { // onde aparece um nome: só a etapa, a hora e o que já se sabe, sem dado de ninguém
      const n = { leads: leads.length, achados: [] };
      try {
        const ve = t => p.procurar.test(semAcento(t || ''));
        const porId = new Map(leads.map(x => [x.id, x]));
        for (const conv of await lerPrefixo('wa:conv:')) {
          const x = porId.get(conv.leadId) || {}, onde = [ve(x.nome) && 'lead', ve(x.dadosLidos?.nome) && 'lido', ve(conv.nome) && 'perfil', ...['clinica', 'paciente'].map(de => (conv.msgs || []).some(y => y.de === de && ve(y.texto)) && de)].filter(Boolean);
          if (onde.length) n.achados.push({ onde, etapa: x.etapa || '', ultima: new Date(conv.ultimaRecebidaEm || 0).toISOString().slice(0, 16), paciente: !!x.pid, optout: !!x.optout, nascimento: !!(x.nascimento || x.dadosLidos?.nascimento || dadosDaConversa(conv.msgs || [])?.nascimento), palavras: String(x.nome || '').split(' ').filter(Boolean).length });
        }
        for (const x of leads) if (ve(x.nome) && !x.wa) n.achados.push({ onde: ['semconversa'], etapa: x.etapa });
        n.achados = n.achados.slice(-20);
        n.pacientes = (await supa('/patients?select=name') || []).filter(x => ve(x.name)).length;
      } catch (e) { n.erro = e.message.slice(0, 100); }
      await gravar(K, { st: 'conferida', em: agora, n }, agora);
      continue;
    }
    if (p.pedidoTomo) { // o doutor pediu a tomografia (maxila total ou, com arcadas, maxila e mandíbula) para quem está na conversa agora; só sai se for uma pessoa só, com nome e nascimento
      const n = {}, achados = [];
      let st = 'naoenviou';
      try {
        for (const x of leads.filter(x => x.wa && !x.optout && x.ultimaMsgEm >= p.pedidoTomo.de)) {
          const conv = await ler(`wa:conv:${digitos(x.wa)}`);
          if (conv && [x.nome, x.dadosLidos?.nome, conv.nome].some(t => p.pedidoTomo.nome.test(semAcento(t || '')))) achados.push({ x, conv });
        }
        n.achados = achados.length;
        if (achados.length === 1) {
          const { x, conv } = achados[0], l = await ler(`lead:${x.id}`), lido = dadosDaConversa(conv.msgs || []) || {}, d = noiteDados(conv) || {};
          const nome = lido.nome || d.nome || l.dadosLidos?.nome || '', nascimento = l.nascimento || lido.nascimento || d.nascimento || l.dadosLidos?.nascimento || '';
          Object.assign(n, { nome: nome.split(' ').filter(Boolean).length, perfil: String(l.nome || '').split(' ').filter(Boolean).length, nascimento: !!nascimento, paciente: !!l.pid, etapa: l.etapa, plano: conv.noite?.plano || '', pan: !!l.pan?.enviadoEm, aberta: agora - (conv.ultimaRecebidaEm || 0) < DIA - 60000 });
          if (n.nome > 1 && p.pedidoTomo.nome.test(semAcento(nome)) && nascimento && n.plano !== 'sim' && n.aberta) {
            const primeiro = nome.split(' ')[0], base = { para: conv.wa, leadId: l.id, auto: true, noite: 'tomopedido' };
            ck = `wa:conv:${digitos(conv.wa)}`;
            ({ id } = await enviar({ ...base, texto: p.pedidoTomo.texto.replace('{nome}', primeiro[0].toUpperCase() + primeiro.slice(1).toLowerCase()), documento: { nome: pedidoTomoNome(nome, p.pedidoTomo.arcadas), b64: pedidoTomo({ nome, nascimento, fone: l.fone, arcadas: p.pedidoTomo.arcadas }).toString('base64') } }));
            st = 'enviada';
            hist(l, `Pedido de tomografia da maxila ${p.pedidoTomo.arcadas ? 'e mandíbula ' : ''}total enviado a pedido do doutor`);
            if (['agendado', 'confirmado', 'faltou', 'pensando', 'fechou'].includes(l.etapa)) { l.pan = { enviadoEm: new Date().toISOString(), tomo: true }; await gravar(`lead:${l.id}`, l, l.criadoEmMs); } // já passou dessa etapa: não volta
            else await tomoSeguir(conv.wa, l);
          } else n.falas = (conv.msgs || []).slice(-14).map(y => `${y.de[0]}${y.auto ? '*' : ''} ${y.tipo} ${y.noite || y.passo || ''} ${y.de === 'paciente' ? String(y.texto || '').slice(0, 50).replace(/\p{L}/gu, 'a').replace(/\d/g, '9') : ''}`); // por que não saiu, sem o que foi escrito
        }
      } catch (e) { n.erro = e.message.slice(0, 80); console.error('pedido tomo', e.message); }
      await gravar(K, { st, em: agora, id, ck, n }, agora);
      continue;
    }
    if (p.pedidoPan) { // o doutor pediu para enviar o pedido da panorâmica a quem acabou de mandar os dados; só sai se for uma pessoa só
      const achados = [];
      for (const x of leads.filter(x => x.wa && !x.pid && !x.optout && x.ultimaMsgEm >= p.pedidoPan.de)) {
        const conv = await ler(`wa:conv:${digitos(x.wa)}`), falas = (conv?.msgs || []).filter(y => y.de === 'paciente' && y.em >= p.pedidoPan.de && y.em < p.pedidoPan.ate);
        // A pergunta pode ter sido feita em áudio ou com outras palavras: lê as falas dele como resposta a "nome completo e data de nascimento"
        const pergunta = { de: 'clinica', tipo: 'text', texto: 'Me manda seu nome completo e sua data de nascimento para a panorâmica', em: p.pedidoPan.de }, lido = dadosDaConversa(conv?.msgs || []) || {};
        const d = lido.nome && lido.nascimento ? lido : dadosDaConversa([pergunta, ...falas]) || {}, nome = d.nome || x.dadosLidos?.nome || '', nascimento = d.nascimento || x.dadosLidos?.nascimento || x.nascimento || '';
        if (falas.some(y => /\d/.test(y.texto || '')) && [nome, x.nome, conv.nome].some(t => p.pedidoPan.nome.test(semAcento(t || '')))) achados.push({ x, conv, nome, nascimento, falas });
      }
      const a = achados[0], n = { achados: achados.length };
      if (achados.length === 1) Object.assign(n, { nome: a.nome.split(' ').filter(Boolean).length, nascimento: !!a.nascimento, plano: a.conv.noite?.plano || '', etapa: a.x.etapa, jaEnviado: a.x.pan?.enviadoEm || '', data: a.falas.map(y => /(\d+)(\D+)(\d+)(\D+)(\d{3,4})/.exec(y.texto || '')).filter(Boolean).map(r => [r[2], r[4], +r[1] >= 1 && +r[1] <= 31, +r[3] >= 1 && +r[3] <= 12, r[5].slice(0, 2)]), falas: a.falas.slice(-6).map(y => `${y.tipo} ${String(y.texto || '').slice(0, 60).replace(/\p{L}/gu, 'a').replace(/\d/g, '9')}`) });
      let st = 'naoenviou';
      if (n.nome > 1 && p.pedidoPan.nome.test(semAcento(a.nome)) && n.nascimento && n.plano !== 'sim' && !n.jaEnviado) {
        try {
          const l = await ler(`lead:${a.x.id}`), c = noiteCfg(await lerCfg(), a.conv), primeiro = a.nome.split(' ')[0];
          await enviar({ para: a.conv.wa, leadId: l.id, auto: true, noite: 'panpedido', texto: c.mensagens.find(y => y.id === 'panpedido').texto.replace(/\{nome\}/g, primeiro[0].toUpperCase() + primeiro.slice(1).toLowerCase()),
            documento: { nome: pedidoPanNome(a.nome), b64: pedidoPan({ nome: a.nome, nascimento: a.nascimento, fone: l.fone }).toString('base64') } });
          st = 'enviada';
          await atualizarConv(`wa:conv:${digitos(a.conv.wa)}`, y => { y.noite = { ...(y.noite || {}), em: y.noite?.em || agora, vistos: [...new Set([...(y.noite?.vistos || []), 'dados'])] }; });
          Object.assign(l, { nome: a.nome, nascimento: a.nascimento, pan: { enviadoEm: new Date().toISOString(), auto: true } });
          delete l.panPronta;
          hist(l, 'Pedido de PAN enviado a pedido do doutor');
          setEtapa(l, 'pan_solicitada', 'Pedido de PAN enviado: etapa PAN solicitada');
          await gravar(`lead:${l.id}`, l, l.criadoEmMs);
          await panMarcar(a.conv.wa, l.id, { pan: 'perguntar', em: Date.now() + 60000 });
        } catch (e) { n.erro = e.message.slice(0, 80); console.error('pedido pan', e.message); }
      }
      await gravar(K, { st, em: agora, n }, agora);
      continue;
    }
    if (p.fecharamVer) { // só leitura: como ficou quem tocou em algum botão de encerrar. Sem nome, telefone nem texto
      const n = { total: {}, casos: [] };
      try {
        for (const conv of await lerPrefixo('wa:conv:')) {
          const ms = (conv.msgs || []).filter(y => y.status !== 'failed' && y.tipo !== 'reaction'), i = ms.findLastIndex(y => y.de === 'paciente' && y.em >= p.fecharamVer && (querSair(y) || ['pan|tchau', 'n|pesqfim'].includes(y.botao) || y.botao && /^encerrar/i.test(y.texto || '')));
          const x = i >= 0 && leads.find(y => y.id === conv.leadId);
          if (!x) continue;
          const auto = noiteAssumida(conv) ? 'desligado' : 'ligado', k = `${ms[i].botao || 'escreveu'} ${x.etapa} ${auto}`; n.total[k] = (n.total[k] || 0) + 1;
          const depois = ms.slice(i + 1).map(y => y.de === 'paciente' ? 'ele:' + (y.botao || (/ano novo|feliz|natal|deus|festas/i.test(y.texto || '') ? 'votos' : y.tipo)) : (y.auto ? 'robo:' : 'mao:') + (y.noite || y.passo || y.tipo));
          if (depois.some(y => /^ele/.test(y)) || x.etapa !== 'perdido') n.casos.push([new Date(ms[i].em).toISOString().slice(5, 16), k, x.motivoPerda || '', x.pan?.enviadoEm ? 'pan' : '', ...depois.slice(0, 12)].join(' | '));
        }
      } catch (e) { n.erro = e.message.slice(0, 100); }
      await gravar(K, { st: n.erro ? 'falhou' : 'conferido', em: agora, n }, agora);
      continue;
    }
    if (p.fecharam) { // já tinha encerrado antes da correção de 31/12/2026: o automático desliga, e quem voltou para o funil só por mandar votos volta para Perdido. Não manda nada a ninguém
      const n = { desligados: 0, perdidos: 0 };
      try {
        for (const c0 of await lerPrefixo('wa:conv:')) {
          const ms = (c0.msgs || []).filter(y => y.status !== 'failed' && y.tipo !== 'reaction'), i = ms.findLastIndex(y => querSair(y) && y.em >= p.fecharam), x = i >= 0 && leads.find(y => y.id === c0.leadId);
          if (!x || x.pid || ms.slice(i + 1).some(y => y.de === 'clinica' && !y.auto)) continue;
          const depois = ms.slice(i + 1).filter(y => y.de === 'paciente'), soVotos = depois.length > 0 && depois.every(votosDe) && ['conversa', 'manual', 'atendente'].includes(x.etapa);
          if (x.etapa !== 'perdido' && !soVotos) continue;
          const l = await ler(`lead:${x.id}`);
          if (l.etapa !== x.etapa) continue;
          await atualizarConv(`wa:conv:${digitos(c0.wa)}`, c => { if (soVotos && c.noite) delete c.noite.manual; if (c.noite?.manual) return false; desligar(c, ms[i].em); n.desligados++; });
          if (soVotos) { await sairDeVez({ wa: c0.wa }, l, ms[i]); l.etapasMais = (l.etapasMais || []).filter(y => !['manual', 'atendente'].includes(y)); await gravar(`lead:${l.id}`, l, l.criadoEmMs); n.perdidos++; }
        }
      } catch (e) { n.erro = e.message.slice(0, 100); }
      await gravar(K, { st: n.erro ? 'falhou' : 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.sairam) { // já tinha tocado em Encerrar ou Desistir antes da regra de 30/12/2026: Perdido em silêncio
      const n = [];
      for (const x of leads.filter(x => x.wa && p.sairam.some(f => String(x.id).endsWith(f)))) {
        const l = await ler(`lead:${x.id}`), K2 = `wa:conv:${digitos(x.wa)}`, conv = await ler(K2), toque = (conv?.msgs || []).filter(y => y.botao && querSair(y)).pop();
        if (!toque || l.pid || !AINDA_NO_FUNIL.includes(l.etapa) || conv.msgs.some(y => y.de === 'clinica' && !y.auto && y.em > toque.em)) { n.push('fora'); continue; }
        await sairDeVez(conv, l, toque);
        await gravar(`lead:${l.id}`, l, l.criadoEmMs);
        await atualizarConv(K2, c => { if (!c.noite) return false; delete c.noite.motivo; });
        n.push(l.etapa);
      }
      await gravar(K, { st: 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.despedida) { // encerrou depois de escolher o pagamento, antes de existir a despedida: só agenda a mensagem de 24 horas
      let n = 0;
      for (const x of leads.filter(x => x.wa && x.ultimaMsgEm >= p.despedida)) {
        const wa = digitos(x.wa), conv = await ler(`wa:conv:${wa}`), toque = (conv?.msgs || []).filter(y => y.botao === 'n|fimja' && y.em >= p.despedida).pop();
        if (!toque || conv.noite?.desp || !(conv.noite?.vistos || []).some(v => ['pgpix', 'pgcartao', 'entcartao', 'entboletook', 'pgboletook', 'pgavalista', 'pgposso'].includes(v)) || despedidaDecidir({ pedido: toque.em }, conv, x, agora).fim) continue;
        await gravar(`auto:desp:${wa}`, { desp: true, wa, leadId: x.id, pedido: toque.em });
        await atualizarConv(`wa:conv:${wa}`, c => { if (!c.noite) return false; c.noite.desp = { em: toque.em }; });
        n++;
      }
      await gravar(K, { st: 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.negociacao) { // quem já tinha recebido orçamento da clínica antes de existir a etapa "Em negociação"
      let n = 0;
      for (const conv of await lerPrefixo('wa:conv:')) {
        const em = (conv.msgs || []).filter(y => y.de === 'clinica' && !y.auto && y.status !== 'failed' && ehOrcamento({ texto: y.texto, nome: y.nomeArq || y.midia?.nome })).pop()?.em;
        const x = em && leads.find(i => i.id === conv.leadId || digitos(i.wa) === digitos(conv.wa)), l = x && await ler(`lead:${x.id}`).catch(() => null);
        if (!l || l.pid || l.optout || !['novo', 'sem_resposta', 'conversa', 'manual', 'contatar', 'qualificado'].includes(l.etapa)) continue;
        l.orcEnviadoEm = em;
        if (l.etapa !== 'contatar') { setEtapa(l, 'negociacao', 'Já tinha recebido orçamento: etapa Em negociação'); n++; }
        await gravar(`lead:${l.id}`, l, l.criadoEmMs);
      }
      await gravar(K, { st: 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.negociaPan) { // quem está em PAN solicitada e já recebeu orçamento da clínica aparece também em "Em negociação"
      let n = 0;
      for (const conv of await lerPrefixo('wa:conv:')) {
        const x = leads.find(i => i.etapa === 'pan_solicitada' && (i.id === conv.leadId || digitos(i.wa) === digitos(conv.wa)));
        const em = x && (x.orcEnviadoEm || (conv.msgs || []).filter(y => y.de === 'clinica' && !y.auto && y.status !== 'failed' && ehOrcamento({ texto: y.texto, nome: y.nomeArq || y.midia?.nome })).pop()?.em);
        const l = em && await ler(`lead:${x.id}`).catch(() => null);
        if (!l || l.etapa !== 'pan_solicitada' || (l.etapasMais || []).includes('negociacao')) continue;
        l.orcEnviadoEm = em; marcarNegociacao(l);
        hist(l, 'Já tinha recebido orçamento: também em Em negociação'); n++;
        await gravar(`lead:${l.id}`, l, l.criadoEmMs);
      }
      await gravar(K, { st: 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.manual) { // quem uma pessoa já atendia antes de existir a etapa "Conversa manual"
      let n = 0;
      for (const conv of await lerPrefixo('wa:conv:')) {
        const x = noiteAssumida(conv) && leads.find(i => i.id === conv.leadId), l = x && await ler(`lead:${x.id}`).catch(() => null);
        if (!l || l.pid || l.optout || !['novo', 'conversa'].includes(l.etapa)) continue;
        setEtapa(l, 'manual', 'Você já conversava com ele: etapa Conversa manual'); n++;
        await gravar(`lead:${l.id}`, l, l.criadoEmMs);
      }
      await gravar(K, { st: 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.fora) { // recebeu a despedida de quem tem restrição e não tem avalista, e ficou em outra etapa
      let n = 0;
      for (const conv of await lerPrefixo('wa:conv:')) {
        const x = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop()?.noite === 'encerrar' && leads.find(i => i.id === conv.leadId), l = x && await ler(`lead:${x.id}`).catch(() => null);
        if (!l || l.pid || l.optout || !['novo', 'sem_resposta', 'conversa', 'negociacao'].includes(l.etapa)) continue;
        perderNomeSujo(l, 'não pode pagar no Pix nem no cartão de terceiros'); n++;
        await gravar(`lead:${l.id}`, l, l.criadoEmMs);
      }
      await gravar(K, { st: 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.condicao) { // disse a entrada e a parcela e parou na pergunta "quer que o doutor veja?", que não existe mais
      let n = 0;
      const nCaro = noiteCfg(await lerCfg());
      for (const conv of await lerPrefixo('wa:conv:')) {
        const c = conv.noite?.caro, x = c?.p === 'carofim' && !c.fim && !noiteAssumida(conv) && leads.find(i => i.id === conv.leadId), l = x && await ler(`lead:${x.id}`).catch(() => null);
        if (!l || l.pid || l.optout || !['novo', 'sem_resposta', 'conversa', 'negociacao'].includes(l.etapa)) continue;
        await atualizarConv(`wa:conv:${digitos(conv.wa)}`, y => { if (y.noite?.caro) y.noite.caro.fim = 'veja'; });
        l.contraproposta = { texto: caroPedido(c), forma: !!c.forma, em: agora, ...(l.contraproposta || {}) };
        setEtapa(l, 'proposta', 'Etapa: Proposta'); n++;
        await gravar(`lead:${l.id}`, l, l.criadoEmMs);
        await avisarAparelhos({ ...caroAviso(l, conv, c, nCaro), mudo: false }).catch(e => console.error('push', e.message));
      }
      await gravar(K, { st: 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.panDepois) { // parou no "Agora não" da panorâmica: deixa a mensagem agendada, sem mandar nada agora
      let n = 0;
      for (const conv of await lerPrefixo('wa:conv:')) {
        const y = (conv.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction').pop();
        if (y?.noite !== 'depois' || y.em < p.panDepois || noiteAssumida(conv)) continue;
        await panDepois(`wa:conv:${digitos(conv.wa)}`).then(() => n++, e => console.error('pan depois', e.message));
      }
      await gravar(K, { st: 'feito', em: agora, n }, agora);
      continue;
    }
    if (p.levantar) { // só lê as conversas e guarda contagens
      const n = await (p.levantar === 'textos' ? lerCfg().then(c => ({ mudados: Object.keys(c?.madrugada?.textos || {}) })) : lerPrefixo('wa:conv:').then(c => p.levantar === 'ritmo' ? ritmo(c, p.de) : (p.levantar === 'preco' ? depoisDoPreco : levantar)(c, leads, agora))).catch(e => ({ erro: e.message.slice(0, 80) }));
      await gravar(K, { st: n.erro ? 'falhou' : 'levantado', em: agora, n }, agora);
      continue;
    }
    if (p.imagens) {
      const fotos = (await lerPrefixo('wa:conv:')).flatMap(c => (c.msgs || []).filter(x => x.de === 'paciente' && !x.apagada && IMAGENS.includes(x.midia?.mime) && agora - x.em < 6 * DIA)).sort((a, b) => b.em - a.em).slice(0, p.imagens);
      const vistas = await Promise.all(fotos.map(async x => ({ em: x.em, ...(await verImagem(x.midia).catch(e => ({ tipo: 'erro: ' + e.message.slice(0, 80) })) || { tipo: 'sem resposta' }) })));
      await gravar(K, { st: 'conferida', em: agora, vistas }, agora);
      continue;
    }
    try {
      const achados = [];
      for (const x of leads.filter(x => x.wa && p.lead(x))) {
        const conv = await ler(`wa:conv:${digitos(x.wa)}`), ult = (conv?.msgs || []).filter(y => y.de === 'paciente' && y.tipo !== 'reaction').pop();
        if (ult && (!p.ultima || p.ultima(ult)) && (!p.conversa || p.conversa(conv))) achados.push({ x, conv });
      }
      const { x, conv } = achados[0] || {}, l = x && await ler(`lead:${x.id}`);
      if (achados.length !== 1 || !l) st = `achou ${achados.length}`;
      else if (p.olhar) { st = 'olhado'; n = p.olhar(conv, l); } // só confere, sem mandar nada e sem guardar dado da pessoa
      else if (l.optout || l.pid || !p.etapas.includes(l.etapa)) st = `etapa ${l.etapa}`;
      else if (conv.msgs.some(y => y.de === 'clinica' && !y.auto && y.status !== 'failed' && y.em > p.pessoaAte)) st = 'a clínica já escreveu';
      else {
        ck = `wa:conv:${digitos(l.wa)}`;
        if (p.perder) {
          l.motivoPerda = p.perder; delete l.retorno;
          setEtapa(l, 'perdido', `Perdido: ${p.perder}. Conversa arquivada`);
          l.arquivadoEm = l.etapaEm;
          await gravar(`lead:${l.id}`, l, l.criadoEmMs);
          for (const k of ['', 'sumiu:', 'volta:', 'pan:', 'desp:', 'mao:']) await supa(`/images?key=eq.${encodeURIComponent(`auto:${k}${digitos(l.wa)}`)}`, { method: 'DELETE' });
          st = 'perdido';
        } else if (agora - (conv.ultimaRecebidaEm || 0) > DIA - 60000) st = 'passou das 24 h';
        else {
          const texto = String(p.texto || '').replace('{nome}', primeiro(l.nome || conv.nome));
          if (p.convite) await atualizarConv(ck, c => { c.noite = { vistos: [], ...(c.noite || {}), em: c.noite?.em || agora, livre: agora, convite: { ...p.convite, em: agora } }; });
          if (p.confirmar) { // a confirmação da avaliação que está na agenda, igual à que a tela manda ao marcar
            const a = l.agendaId && await ler(`agenda:${l.agendaId}`);
            if (!Confirmacao.vale(a) || a.msgs?.conf) throw new Error('agenda');
            const [um, dois] = Confirmacao.partes(a), base = { para: conv.wa, leadId: l.id, auto: true, passo: 'agendado' }, quando = new Date().toISOString();
            ({ id } = await enviar({ ...base, texto: um, segue: true }));
            await enviar({ ...base, texto: dois });
            a.msgs = { ...(a.msgs || {}), conf: { enviadaEm: quando } };
            a.hist = [...(a.hist || []), { em: quando, txt: 'Confirmação com o endereço enviada pelo WhatsApp' }];
            a.atualizadoEm = Date.now();
            await gravar(`agenda:${a.id}`, a, a.criadoEmMs);
            l.regua = { etapa: 'agendado', enviados: { a1: quando } };
            hist(l, 'Confirmação do agendamento enviada'); await gravar(`lead:${l.id}`, l, l.criadoEmMs);
          } else if (p.fecho) { const n = noiteCfg(await lerCfg()); await enviarPartes({ para: conv.wa, leadId: l.id, auto: true, passo: 'panquando' }, [{ interativo: { texto: emPartes(n.mensagens.find(m => m.id === 'panquando').texto).pop(), botoes: PAN_FIM } }]); }
          else if (p.partes) { // retoma o atendimento automático num ponto da conversa
            const nome = sumiuNome(l.dadosLidos?.nome || conv.nome);
            await atualizarConv(ck, c => { c.noite = { ...(c.noite || {}), em: c.noite?.em || agora, livre: agora, ...p.noite(c.noite || {}) }; });
            if (p.perfil) { l.perfil = { ...(l.perfil || {}), ...p.perfil }; await gravar(`lead:${l.id}`, l, l.criadoEmMs); }
            await enviarPartes({ para: conv.wa, leadId: l.id, auto: true, noite: p.vez }, (typeof p.partes === 'function' ? p.partes(noiteCfg(await lerCfg(), conv)) : p.partes).map(x => x.botoes ? { interativo: x } : { texto: x.replace(', {nome}', nome ? ', ' + nome : '') }));
          } else if (p.maisVezes) { // pediu o protocolo em mais boletos: pergunta a entrada maior (lib/caro.js)
            const x = (p.agradecer ? maisVezesAte : abrirMaisVezes)(noiteCfg(await lerCfg(), conv), sumiuNome(l.dadosLidos?.nome || conv.nome), agora, p.maisVezes);
            await atualizarConv(ck, c => { const { manual, ...noite } = c.noite || {}; c.noite = { ...noite, vistos: [...new Set([...(noite.vistos || []), x.id])], em: noite.em || agora, livre: agora, c: 't', caro: x.estado }; });
            if (['manual', 'atendente', 'proposta', 'sem_resposta'].includes(l.etapa)) setEtapa(l, l.orcEnviadoEm ? 'negociacao' : 'conversa', p.agradecer ? 'A proposta não vai para o doutor: entrada até o valor do quadro' : 'O doutor pediu para negociar a entrada');
            hist(l, `Quer o protocolo em ${p.maisVezes} vezes: ${p.agradecer ? 'não pode dar uma entrada maior. O sistema agradeceu e ficou à disposição' : 'o sistema pergunta quanto pode dar de entrada'}`); await gravar(`lead:${l.id}`, l, l.criadoEmMs);
            await enviarPartes({ para: conv.wa, leadId: l.id, auto: true, noite: x.id }, x.partes);
          } else if (p.caro) { // começa as perguntas da contraproposta (lib/caro.js)
            const nCaro = noiteCfg(await lerCfg(), conv), x = caroAbrir(nCaro, sumiuNome(l.dadosLidos?.nome || conv.nome), agora, caroInicio(conv, nCaro));
            await atualizarConv(ck, c => { c.noite = { vistos: [], ...(c.noite || {}), em: c.noite?.em || agora, livre: agora, caro: x.estado }; });
            hist(l, 'Achou o orçamento caro: o sistema pergunta que condição ficaria boa'); await gravar(`lead:${l.id}`, l, l.criadoEmMs);
            await enviarPartes({ para: conv.wa, leadId: l.id, auto: true, noite: x.id }, x.partes); // a resposta dela segue sozinha pelas próximas perguntas
          } else ({ id } = await enviar({ para: conv.wa, leadId: l.id, auto: true, passo: p.convite ? 'convite' : 'pontual', ...(p.convite ? { interativo: { texto, botoes: conviteBotoes(p.convite.d) } } : { texto }) }));
          st = 'enviada';
          if (p.tarefa) { // a mensagem de daqui a uns dias, igual à do botão "Gravar tarefa": paga só se o doutor liberar
            const via = tarefaVia(await ler(ck), p.tarefa.em);
            await tarefaPedido({ criar: { tipo: 'mensagem', wa: conv.wa, nome: sumiuNome(l.dadosLidos?.nome || conv.nome), em: p.tarefa.em, texto: p.tarefa.texto, pago: false } })
              .then(() => { n = 'tarefa ' + via; }, e => { n = 'tarefa falhou: ' + e.message; });
          }
        }
      }
    } catch (e) { st = 'falhou: ' + e.message; }
    await gravar(K, { st, em: agora, id, ck, ...(n ? { n } : {}) }, agora);
    if (!['enviada', 'perdido'].includes(st)) console.error('pontual', p.id, st);
  }
}
// Consegue ou não vir no dia do convite: confirma e pergunta o dia da panorâmica, oferece o segundo dia ou passa para o doutor
async function conviteResponder(conv, l, x) {
  const base = { para: conv.wa, leadId: l.id, auto: true, passo: x.reserva ? 'panquando' : x.d ? 'convite' : 'convitefim' }, partes = x.partes.map(texto => ({ texto }));
  if (x.pergunta) partes.push(x.reserva ? { texto: x.pergunta } : { interativo: { texto: x.pergunta, botoes: conviteBotoes(x.d) } }); // o dia do exame ele responde com as próprias palavras
  await enviarPartes(base, partes);
}
// Ouviu a oferta em duas etapas e quer agendar: a ficha mostra o que ele aceitou
function marcarPartes(l, conv, n) {
  const c = conv.noite?.caro;
  const primeira = c?.plano || (c?.p === 'caropartescartao1' ? 'no cartão, em ' + c.cartao1 : '');
  if (nasPartes(conv) && n.valores.protPartes) l.contraproposta = { ...(l.contraproposta || {}), texto: `protocolo em duas etapas: a 1ª ${primeira || 'no Pix, por ' + n.valores.protPartes.parte1}, e a 2ª a partir de 6 meses, ${c.boleto2 ? `no boleto, com entrada de ${n.valores.protPartes.p2entrada}` : c.cartao2 ? 'no cartão, em ' + c.cartao2 : `por ${n.valores.protPartes.parte2} no Pix`}`, em: Date.now() };
}
// O lead quer que o doutor veja as condições que ele disse (lib/caro.js): guarda na ficha e o celular da clínica toca
const caroAviso = (l, conv, c, n) => ({ naTela: true, titulo: '💬 Quer negociar: ' + (l.nome || conv.nome || l.fone), texto: `Pediu ${caroPedido(c)}. ${caroOpcoes(n, noiteQuanto(conv), c)}`, wa: conv.wa, tag: `wa-${digitos(conv.wa)}-caro`, grupo: 'wa-' + digitos(conv.wa) });
const horaFeita = {}; // varreduras de hora em hora: depois de feita, não pergunta ao banco a cada minuto
// Voltou, foi atendido e parou de novo: depois de 7 dias sem conversa a conversa volta para os arquivados, sem mensagem. Quem espera a clínica, ou combinou um dia, continua na lista
async function arquivarDeNovo(id, agora) {
  const l = await ler(`lead:${id}`), conv = l?.voltou && await ler(`wa:conv:${digitos(l.wa)}`);
  if (!conv || l.retorno && !l.retorno.avisado || Fases.vezDe(l, conv, agora) || (conv.msgs || []).some(m => m.de === 'clinica' && !m.auto && agora - m.em < VOLTOU_DIAS * DIA)) return;
  const { motivo } = l.voltou;
  if (l.etapa === 'perdido') { delete l.voltou; hist(l, 'Parou de responder: a conversa voltou para os arquivados'); }
  else { l.motivoPerda = motivo || l.motivoPerda || 'Sem resposta'; setEtapa(l, 'perdido', `Perdido: ${l.motivoPerda} (voltou a escrever e parou de responder). Conversa arquivada`); l.arquivadoEm = l.etapaEm; }
  await gravar(`lead:${l.id}`, l, l.criadoEmMs);
}
async function varrerSilencio(a, agora) {
  const K = 'config:varredura', hora = Math.floor(agora / 3600000);
  if (horaFeita[K] === hora) return;
  const rows = await supa(`/images?select=data,created_at&key=eq.${encodeURIComponent(K)}&limit=1`);
  if (!rows || !rows.length) { await gravar(K, { hora: 0 }); return; }
  if (parse(rows[0].data)?.hora === hora) { horaFeita[K] = hora; return; }
  const reservou = await supa(`/images?key=eq.${encodeURIComponent(K)}&created_at=eq.${rows[0].created_at}`, { method: 'PATCH', prefer: 'return=representation',
    body: JSON.stringify({ data: JSON.stringify({ hora }), created_at: Math.max(agora, Number(rows[0].created_at) + 1) }) });
  if (!reservou || !reservou.length) return;
  const todos = await lerPrefixo('lead:');
  for (const x of todos) {
    if (x.avisarManha) { // perguntou o nome ou o CRO
      const l = await ler(`lead:${x.id}`).catch(() => null), av = l?.avisarManha;
      if (av) { delete l.avisarManha; await gravar(`lead:${l.id}`, l, l.criadoEmMs); await avisarAparelhos(av).catch(e => console.error('push', e.message)); }
    }
    if (x.voltou && agora - Math.max(x.voltou.em || 0, x.ultimaMsgEm || 0) > VOLTOU_DIAS * DIA) await arquivarDeNovo(x.id, agora).catch(e => console.error('arquivar', x.id, e.message));
    if (x.contraproposta?.avisar) {
      const l = await ler(`lead:${x.id}`).catch(() => null), av = l?.contraproposta?.avisar;
      if (av) { delete l.contraproposta.avisar; await gravar(`lead:${l.id}`, l, l.criadoEmMs); await avisarAparelhos(av).catch(e => console.error('push', e.message)); }
    }
    if (x.retorno && !x.retorno.avisado && !x.retorno.tarefa && x.retorno.em <= agora) await retornoChamar(x.id, a, agora).catch(e => console.error('retorno', x.id, e.message));
    // Combinou o dia antes de existir a etapa "Entrar em contato". Uma vez por combinado: quem for movido à mão depois fica onde está
    else if (x.retorno && !x.retorno.avisado && !x.retorno.tarefa && !x.retorno.funil && !x.pid && ['novo', 'sem_resposta', 'conversa', 'manual', 'atendente', 'negociacao'].includes(x.etapa)) {
      const l = await ler(`lead:${x.id}`).catch(() => null);
      if (l?.retorno && !l.retorno.funil) { l.retorno.funil = true; paraContatar(l); await gravar(`lead:${l.id}`, l, l.criadoEmMs).catch(e => console.error('contatar', x.id, e.message)); }
    }
    const lida = RETORNOS_LIDOS[x.id];
    if (lida && !x.retorno && !x.retornoLido && !x.pid && x.etapa !== 'perdido' && retornoEm(lida) > agora - DIA) {
      const l = await ler(`lead:${x.id}`).catch(() => null);
      if (l && !l.retorno) {
        l.retornoLido = true; marcarRetorno(l, lida);
        const dia = String(Number(lida.slice(8)));
        if (String(l.perfil?.quantos) === dia) { // "dia 26 falamos" tinha virado 26 implantes
          delete l.perfil.quantos;
          await atualizarConv(`wa:conv:${digitos(l.wa)}`, c => { if (!c.noite) return false; delete c.noite.q; if (c.noite.perfil) delete c.noite.perfil.quantos; }).catch(() => {});
        }
        await gravar(`lead:${l.id}`, l, l.criadoEmMs).catch(() => {});
      }
    }
  }
  await seguirVarrer(a, agora).catch(e => console.error('seguir', e.message));
}
// ---------- Follow-up por etapa e os avisos das 9h e das 17h (lib/seguir.js) ----------
const SEGUIR_MAX = 40;
async function seguirLista() {
  const leads = (await lerPrefixo('lead:')).filter(l => digitos(l.wa) && !l.optout && !['perdido', 'fora_perfil', 'fechou'].includes(l.etapa));
  const convs = await lerVarias(leads.map(l => `wa:conv:${digitos(l.wa)}`));
  return leads.map(l => ({ l, conv: parse(convs.get(`wa:conv:${digitos(l.wa)}`) ?? null) })).filter(x => x.conv);
}
// Mensagem que o doutor deixou marcada para um dia vale como dia combinado, mesmo que o lead tenha perdido essa marca
async function tarefasGuardar(agora) {
  const rows = await supa(`/images?select=data,created_at&key=like.${encodeURIComponent('tarefa:')}%25&created_at=gt.${agora}&created_at=lt.${agora + 366 * DIA}&limit=200`) || [];
  let n = 0;
  for (const t of rows.map(r => parse(r.data))) {
    if (t?.st !== 'agendada' || t.tipo !== 'mensagem' && !t.acao || t.sistema || !t.leadId) continue;
    const l = await ler(`lead:${t.leadId}`);
    if (!l || l.pid || l.retorno && !l.retorno.avisado) continue;
    l.retorno = { em: t.em, dito: true, tarefa: t.id, ...(t.sempre ? { sempre: true } : {}) };
    await gravar(`lead:${l.id}`, l, l.criadoEmMs); n++;
  }
  return n;
}
async function seguirVarrer(a, agora) {
  const hora = horaBrasilia(agora);
  if (hora < SEGUIR_INI || hora >= SEGUIR_FIM) return;
  await tarefasGuardar(agora);
  const lista = (await seguirLista()).sort((x, y) => (x.conv.gratisAte || Infinity) - (y.conv.gratisAte || Infinity)), envia = !(a.semModelo || []).includes(diaBrasilia(agora));
  const status = await modelosStatus().catch(e => { console.error('modelos', e.message); return null; }); // null: a Meta não respondeu, então os modelos ficam para a próxima hora
  let saiu = 0; // no máximo SEGUIR_MAX mensagens por hora: as respostas não chegam todas juntas, e o agendador não fica preso
  // O que fazer agora: { perdido }, { passo, via, m } ou null
  const decide = (l, conv) => {
    const d = seguirDecidir(l, conv, agora);
    if (!d?.passo) return d;
    const via = seguirVia(conv, agora), m = via && (via === 'livre' || status) && seguirTexto(d.passo, via, l, status);
    if (via === 'modelo' && status && !m && d.tarde) return { perdido: 'Sem resposta', regua: d.regua }; // nenhum texto aprovado e o dia do Perdido já chegou
    return m ? { ...d, via, m } : null;
  };
  for (const x of lista) {
    try {
      const antes = decide(x.l, x.conv);
      if (!antes || antes.passo && !(envia && saiu < SEGUIR_MAX)) continue;
      const conv = await ler(`wa:conv:${digitos(x.l.wa)}`), l = await ler(`lead:${x.l.id}`), d = l && conv && decide(l, conv);
      if (d?.perdido) {
        l.motivoPerda = d.perdido;
        setEtapa(l, 'perdido', `Perdido: ${d.perdido.replace(/^./, c => c.toLowerCase())}${d.porque ? ` (${d.porque})` : d.regua ? `, fim da régua ${d.regua}` : ', 7 dias'}. Conversa arquivada`);
        l.arquivadoEm = l.etapaEm; delete l.perde7;
        await gravar(`lead:${l.id}`, l, l.criadoEmMs);
        continue;
      }
      if (!d) continue;
      const { via, m } = d;
      l.modelos = { ...(l.modelos || {}), [d.passo.id]: new Date(agora).toISOString() }; // marca antes: se falhar, não insiste
      hist(l, `${d.regua ? `Régua ${d.regua}, ${d.passo.titulo}` : 'Mensagem automática'}: "${m.texto.split('\n').pop()}"`);
      await gravar(`lead:${l.id}`, l, l.criadoEmMs);
      saiu++;
      // Conversa em que a clínica escreveu: o automático não responde aos botões, então o toque chama a clínica
      const ids = m.ids.map(x => noiteAssumida(conv) && /^(n|modelo)\|/.test(x) ? 'seguir|sim' : x);
      await enviar({ para: conv.wa, leadId: l.id, auto: true, passo: d.passo.id, ...(via === 'livre' ? { interativo: { texto: m.texto, botoes: m.botoes.map((t, i) => ({ id: ids[i], t })) } } : { template: { nome: m.nome, texto: m.texto, botoes: m.botoes, ids } }) });
    } catch (e) { console.error('seguir', x.l.id, e.message); }
  }
  if (hora !== 9 && hora !== 17) return;
  const av = seguirAviso(await seguirLista(), hora, agora);
  if (av) await avisarAparelhos({ ...av, wa: 'vez', tag: `vez-${diaBrasilia(agora)}-${hora}`, grupo: 'vez' }).catch(e => console.error('push', e.message));
}
// Rede de segurança: lead novo que ficou sem nenhuma mensagem nossa e sem linha no agendador (a linha se perdeu ao gravar).
// Entre 3 minutos e 24 h depois do contato, recria a linha, uma vez só por lead (l.resgate)
async function resgatarNovos(cfg, a, rows, agora) {
  const n = noiteCfg(cfg), naHora = noiteNaHora(n, horaBrasilia(agora)), robo = (n.ligado && naHora) || n.agoraEm > 0, novas = [];
  if (!robo && !autoNaJanela(a, agora)) return novas;
  const leads = (await supa(`/images?select=data&key=like.${encodeURIComponent('lead:')}%25&created_at=gte.${agora - JANELA_META}&created_at=lte.${agora - 3 * 60000}&data=like.${encodeURIComponent('*"etapa":"novo"*')}&limit=1000`) || []).map(r => parse(r.data));
  const novos = leads.filter(x => x?.wa && x.etapa === 'novo' && !x.optout && !x.pid && !x.resgate && !rows.some(r => r.key === `auto:${digitos(x.wa)}`));
  const vistasAgora = novos.length ? await lerVarias(novos.map(x => `wa:conv:${digitos(x.wa)}`)) : new Map();
  for (const x of novos) {
    const wa = digitos(x.wa), key = `auto:${wa}`, ck = `wa:conv:${wa}`;
    const semResposta = c => c?.leadId === x.id && !c.filtro && !(c.msgs || []).some(m => m.de === 'clinica') && agora - (c.ultimaRecebidaEm || 0) < JANELA_META;
    if (!semResposta(parse(vistasAgora.get(ck) ?? null)) || !semResposta(await ler(ck))) continue;
    const l = await ler(`lead:${x.id}`);
    if (!l || l.etapa !== 'novo' || l.resgate) continue;
    l.resgate = agora; // marca antes: se falhar, não insiste a cada minuto
    hist(l, 'Tinha ficado sem a primeira mensagem automática: mandando agora');
    await gravar(`lead:${l.id}`, l, l.criadoEmMs);
    let vale = false;
    await atualizarConv(ck, c => { vale = semResposta(c); if (!vale || !robo) return false; c.noite = { em: agora, vistos: [], espera: true }; });
    if (!vale) continue;
    const st = { wa, leadId: l.id, passo: 0, desde: agora - 3 * 60000, noite: false, ...(robo ? { madrugada: true, dia: !naHora } : {}) };
    // Só cria se ainda não existir: dois agendamentos juntos não mandam duas vezes
    const criou = await supa('/images', { method: 'POST', prefer: 'resolution=ignore-duplicates,return=representation', body: JSON.stringify({ key, data: JSON.stringify(st), created_at: agora }) });
    if (criou?.length) novas.push({ key, data: JSON.stringify(st), created_at: agora });
  }
  return novas;
}
// ---------- Tarefas que o doutor dita na conversa (lib/tarefa.js) ----------
// tarefa:<id>: created_at é a hora de agir. Terminada, vai para TAREFA_FIM e nunca mais é lida pelo agendador. Só fica com quem conseguir mudar o created_at
const TAREFA_FIM = 8640000000000000;
const tarefaMudar = async (id, versao, t, quando) => !!(await supa(`/images?key=eq.${encodeURIComponent('tarefa:' + id)}&created_at=eq.${versao}`, { method: 'PATCH', prefer: 'return=representation',
  body: JSON.stringify({ data: JSON.stringify(t), created_at: quando }) }))?.length;
async function tarefaLer(id) {
  const row = (await supa(`/images?select=data,created_at&key=eq.${encodeURIComponent('tarefa:' + String(id))}&limit=1`))?.[0];
  return row ? { t: parse(row.data), versao: Number(row.created_at) } : null;
}
async function tarefasRodar(agora) {
  const rows = await supa(`/images?select=data,created_at&key=like.${encodeURIComponent('tarefa:')}%25&created_at=lte.${agora}&order=created_at&limit=30`) || [];
  for (const r of rows) {
    const t = parse(r.data);
    try { await tarefaCumprir(t, Number(r.created_at), agora); } catch (e) { console.error('tarefa', t?.id, e.message); }
  }
}
const tarefaDono = t => t.contato ? `contato:${t.contato}` : t.leadId ? `lead:${t.leadId}` : ''; // onde ficam o histórico e a ação
async function tarefaCumprir(t, versao, agora, forcar) {
  const parou = t.st === 'rodando'; // a função caiu no meio: não dá para saber se a mensagem saiu, então não repete
  if (!await tarefaMudar(t.id, versao, { ...t, st: 'rodando' }, agora + 10 * 60000)) return null;
  const conv = await ler(`wa:conv:${t.wa}`) || (t.contato ? { wa: t.wa, msgs: [] } : null), dono = t.contato ? conv.leadId : t.leadId, l = dono ? await ler(`lead:${dono}`) : null;
  const d = parou ? { avisar: 'O envio parou no meio. Confira na conversa se a mensagem saiu.' } : tarefaDecidir(t, conv, l, agora, soGentil, forcar);
  let fim;
  if (d.cancelar) fim = { st: 'cancelada', porque: d.cancelar };
  else if (d.enviar) {
    const m = t.modelo, texto = m ? m.texto : tarefaTexto(t.nome, t.texto), toque = m && CHAMAR.some(x => x.id === m.id) ? `chamar|${m.id}` : 'modelo|sim';
    // Nas 24 h o modelo sai como mensagem comum com os mesmos botões: modelo de marketing a Meta cobra mesmo com a conversa aberta
    const livre = m ? { interativo: { texto, botoes: m.botoes.map(b => ({ id: /^nao\b/.test(norm(b)) ? 'modelo|nao' : toque, t: b })) } } : { texto };
    try {
      if (d.enviar === 'modelo' && (await modelosStatus())[m ? m.nome : RECADO.nome]?.st !== 'APPROVED') throw new Error('A Meta não está com o modelo desta mensagem aprovado');
      const { id } = await enviar({ para: t.wa, leadId: t.leadId || undefined, ...(t.contato ? { nome: t.paciente, semFunil: true } : {}), auto: true, passo: 'tarefa', ...(t.sistema === 'pan' ? { noite: 'depois' } : {}), ...(d.enviar === 'livre' ? livre : { template: m ? { nome: m.nome, texto, botoes: m.botoes, toque } : { nome: RECADO.nome, texto, params: tarefaPartes(t.nome, t.texto) } }) });
      fim = { st: 'enviada', msgId: id };
    } catch (e) { fim = { st: 'falhou', porque: e.message.slice(0, 200) }; }
  } else fim = t.tipo === 'lembrete' && !parou ? { st: 'lembrada' } : { st: 'parada', porque: d.avisar };
  const nova = { ...t, ...fim, fimEm: Date.now() };
  await gravar('tarefa:' + t.id, nova, TAREFA_FIM);
  const chave = tarefaDono(t), atual = chave && await ler(chave);
  if (atual) {
    if (atual.retorno?.tarefa === t.id) atual.retorno.avisado = agora;
    if (atual.acao?.id === t.id) { if (fim.st === 'enviada') { atual.acao.saiu = Date.now(); delete atual.acao.parou; (atual.follow = atual.follow || []).push({ em: Date.now(), f: '', a: `WhatsApp enviado: "${t.texto.slice(0, 200)}"` }); } else if (fim.st === 'cancelada') delete atual.acao; else if (fim.porque) atual.acao.parou = fim.porque; }
    hist(atual, fim.st === 'cancelada' ? `Mensagem agendada não foi necessária: ${fim.porque}` : fim.st === 'enviada' ? 'Tarefa cumprida: mensagem enviada pelo sistema' : fim.st === 'lembrada' ? `Lembrete: ${t.texto}` : `Tarefa não enviada: ${fim.porque}`);
    await gravar(chave, atual, atual.criadoEmMs);
  }
  if (!['enviada', 'cancelada'].includes(fim.st) && !forcar) {
    const nome = t.paciente || l?.nome || conv?.nome || foneBonito(t.wa);
    await avisarAparelhos({ naTela: true, titulo: (t.acao === 'ligar' && fim.st === 'lembrada' ? '📞 Ligar de novo: ' : fim.st === 'lembrada' ? '⏰ Lembrete: ' : '⚠️ Tarefa não enviada: ') + nome, texto: fim.st === 'lembrada' ? t.texto : fim.porque + (t.acao ? ' Abra o Follow-up para decidir.' : ' Abra a conversa para decidir.'), wa: t.acao ? 'vez' : t.wa, tag: `wa-${t.wa}-tarefa-${t.id}`, grupo: 'wa-' + t.wa }).catch(e => console.error('push', e.message));
  }
  await avisarTelas([t.wa]);
  return nova;
}
// Modelos que ele pode escolher no lugar do texto livre, do jeito que estão aprovados agora (a versão nova ou a anterior)
async function tarefaModelos() {
  const st = await modelosStatus(), ok = m => st[m.nome]?.st === 'APPROVED';
  const todos = [...CHAMAR, { ...AUTO_PADRAO.retorno, id: 'retorno', titulo: 'Voltar a falar' }, ...AUTO_PADRAO.modelos.filter(m => m.id === 'm6').map(m => ({ ...m, titulo: 'Encerrar atendimento' }))];
  return { recado: ok(RECADO), modelos: todos.map(m => { const x = ok(m) || !m.antes ? m : { ...m, ...m.antes }; return { id: m.id, titulo: m.titulo, nome: x.nome, texto: x.texto, botoes: m.botoes, ok: ok(x) }; }) };
}
// Depois da ligação (aba Follow-up, sua-vez.js): guarda o que a pessoa falou e a próxima ação, tudo de uma vez.
// b: { leadId, wa, falou, canal: 'lig' | 'zap' (por onde ele falou), acao: 'ligar' | 'zap' | 'fim' | 'nota' (só anota), modelo (mensagem aprovada na Meta, no lugar do texto), em, agora, texto, nome, pago, motivo }. agora: o WhatsApp sai na hora. A ação marcada é uma tarefa como as ditadas, com acao: avisa o celular ou manda o WhatsApp.
// Paciente cadastrado que não é lead (aba Follow-up do cadastro, follow-paciente.js): em vez de leadId vêm contato (id do paciente) e paciente (nome), e o histórico fica em contato:<id>.
// Vale também como dia combinado (l.retorno), então nenhuma mensagem automática sai antes
async function followPedido(b) {
  const agora = Date.now(), leadId = String(b.leadId || ''), contato = leadId ? '' : String(b.contato || '').replace(/[^\w-]/g, ''), chave = contato ? `contato:${contato}` : `lead:${leadId}`, falou = String(b.falou || '').trim().slice(0, 1500), texto = String(b.texto || '').trim();
  const l = (leadId || contato) && await ler(chave) || (contato ? { criadoEmMs: agora } : null);
  if (!l) throw new Error('Lead não encontrado');
  if (contato) Object.assign(l, { pid: contato, nome: String(b.paciente || l.nome || '').slice(0, 120), wa: digitos(b.wa) });
  const canal = falou ? { c: b.canal === 'zap' ? 'zap' : 'lig' } : {}, por = falou ? (canal.c === 'zap' ? 'WhatsApp' : 'Ligação') + `: "${falou.slice(0, 300)}". ` : '';
  if (b.acao === 'nota') {
    if (!falou) throw new Error('Escreva o que ele falou');
    (l.follow = l.follow || []).push({ em: agora, f: falou, ...canal });
    hist(l, `Follow-up: ${por.trim()}`);
    await gravar(chave, l, l.criadoEmMs);
    return { lead: l };
  }
  if (!(contato ? ['ligar', 'zap'] : ['ligar', 'zap', 'fim']).includes(b.acao)) throw new Error('Escolha a próxima ação');
  const motivo = String(b.motivo || '').replace(/\s+/g, ' ').trim().slice(0, 150);
  if (b.acao === 'fim' && !motivo) throw new Error('Escolha o motivo');
  let t = null, saiu = 0;
  const ja = b.acao === 'zap' && b.agora === true;
  if (ja) b.em = agora + 60000; // a tarefa nasce para daqui a 1 minuto e é cumprida já, pelo mesmo caminho das marcadas
  if (b.acao !== 'fim') ({ tarefa: t } = await tarefaPedido({ criar: { leadId, contato, paciente: l.nome, tipo: b.acao === 'zap' ? 'mensagem' : 'lembrete', wa: b.wa, em: b.em, nome: b.nome, pago: b.pago, modelo: b.acao === 'zap' && b.modelo || '', texto: b.acao === 'zap' ? texto : falou ? `Na última ligação: ${falou}` : 'Você marcou para ligar hoje' } }, b.acao));
  if (ja) {
    const f = await tarefaCumprir(t, t.em, agora, true);
    if (f?.st !== 'enviada') { await followFechar(t.id); const y = await ler(chave); if (y?.retorno?.tarefa === t.id) { delete y.retorno; await gravar(chave, y, y.criadoEmMs); } throw new Error(f?.porque || 'A mensagem não saiu'); }
    saiu = f.fimEm;
  }
  if (l.acao?.id) await followFechar(l.acao.id);
  const x = contato ? { ...l, ...await ler(chave) } : await ler(chave), quando = t && new Date(t.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
  const a = ja ? `WhatsApp enviado: "${t.texto.slice(0, 200)}"` : b.acao === 'fim' ? `Encerrado: ${motivo}` : `${b.acao === 'ligar' ? 'Ligar de novo' : 'Mandar WhatsApp'} em ${quando}${b.acao === 'zap' ? `: "${t.texto.slice(0, 200)}"` : ''}`;
  (x.follow = x.follow || []).push({ em: agora, f: falou, ...canal, a });
  hist(x, `Follow-up: ${por}${a}`);
  const nao = ja && Follow.ligarDe(l, await ler(`wa:conv:${t.wa}`))?.quer === 'nao';
  x.vezEm = agora; // já foi atendida: só volta para "Esperando sua resposta" se acontecer algo novo
  if (nao) { x.ligar.leve = saiu; delete x.acao; delete x.retorno; } // continua em "Não querem contato": só sai dali se responder
  else if (t) x.acao = { t: b.acao, em: t.em, id: t.id, desde: agora, ...(saiu ? { saiu } : {}), ...(b.acao === 'zap' ? { texto: t.texto, ...(!saiu && tarefaVia(await ler(`wa:conv:${t.wa}`), t.em) === 'paga' && !t.pago ? { avisa: true } : {}) } : {}) };
  else { delete x.acao; delete x.faseMao; delete x.retorno; x.motivoPerda = motivo; setEtapa(x, 'perdido', `Perdido: ${motivo}. Conversa arquivada`); x.arquivadoEm = x.etapaEm; }
  await gravar(chave, x, x.criadoEmMs);
  return { lead: x };
}
// A ação anterior foi resolvida: se ainda não chegou a hora, é cancelada; se já chegou, sai dos lembretes da conversa
async function followFechar(id) {
  if (await tarefaCancelar(id)) return;
  const x = await tarefaLer(id);
  if (x?.t && !x.t.visto && x.t.st !== 'rodando') await tarefaMudar(x.t.id, x.versao, { ...x.t, visto: Date.now() }, x.versao);
}
async function tarefaPedido(b, acao) {
  const agora = Date.now();
  if (b.modelos) return tarefaModelos();
  if (b.interpretar) {
    const ditado = String(b.interpretar.texto || '').trim().slice(0, 2000), conv = await ler(`wa:conv:${digitos(b.interpretar.wa)}`);
    if (!ditado) throw new Error('Dite ou escreva a tarefa');
    if (!conv) throw new Error('Conversa não encontrada');
    if (!process.env.ANTHROPIC_API_KEY) throw new Error('Falta a chave da IA na Vercel');
    try { return { tarefa: await iaTarefa(conv, ditado, agora) }; }
    catch (e) { console.error('tarefa IA', e.message); throw new Error(/credit balance/i.test(e.message) ? 'Os créditos da IA acabaram. Coloque mais créditos na conta da Anthropic.' : /^A IA/.test(e.message) ? e.message : 'A IA não respondeu agora. Tente de novo.'); }
  }
  if (b.criar) {
    const contato = acao && b.criar.contato || '', conv = await ler(`wa:conv:${digitos(b.criar.wa)}`) || (contato && digitos(b.criar.wa).length >= 12 ? { wa: digitos(b.criar.wa), msgs: [] } : null);
    if (!conv) throw new Error('Conversa não encontrada');
    const escolhido = b.criar.tipo !== 'lembrete' && b.criar.modelo ? (await tarefaModelos()).modelos.find(m => m.id === b.criar.modelo) : null;
    if (b.criar.tipo !== 'lembrete' && b.criar.modelo && !escolhido?.ok) throw new Error('Este modelo não está aprovado na Meta agora. Escolha outro');
    const dono = acao && b.criar.leadId || conv.leadId, l = dono ? await ler(`lead:${dono}`) : null, t = { id: uid(), ...tarefaNova(b.criar, conv, l, agora, escolhido), ...(b.criar.sistema ? { sistema: String(b.criar.sistema).slice(0, 20) } : {}), ...(acao ? { acao } : {}), ...(contato ? { contato, paciente: b.criar.paciente, leadId: '' } : {}) };
    t.wa = digitos(b.criar.wa);
    if (b.criar.trocar && !await tarefaCancelar(b.criar.trocar)) throw new Error('A tarefa antiga já foi cumprida ou cancelada');
    if (t.sistema) t.id = t.sistema + t.wa; // uma por conversa: a nova fica no lugar da anterior
    if (t.sistema) await gravar('tarefa:' + t.id, t, t.em);
    else await supa('/images', { method: 'POST', body: JSON.stringify({ key: 'tarefa:' + t.id, data: JSON.stringify(t), created_at: t.em }) });
    const atual = l && !contato && await ler(`lead:${l.id}`);
    if (atual) {
      // A mensagem do doutor vale no lugar do "oi" automático do dia combinado (lib/retorno.js): a pessoa não recebe as duas
      if ((t.tipo === 'mensagem' || t.acao) && !atual.pid) atual.retorno = { em: t.em, dito: true, tarefa: t.id, ...(t.sempre ? { sempre: true } : {}), ...(atual.retorno && !atual.retorno.avisado && !atual.retorno.tarefa ? { antes: atual.retorno } : {}) };
      if (!t.acao) hist(atual, `Tarefa criada (${t.tipo}) para ${new Date(t.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}`);
      await gravar(`lead:${atual.id}`, atual, atual.criadoEmMs);
    }
    return { tarefa: t };
  }
  if (b.cancelar) { if (!await tarefaCancelar(b.cancelar)) throw new Error('Esta tarefa já foi cumprida ou cancelada'); return {}; }
  const id = b.enviarJa || b.visto, x = id && await tarefaLer(id);
  if (!x?.t) throw new Error('Tarefa não encontrada');
  if (b.visto) { await tarefaMudar(x.t.id, x.versao, { ...x.t, visto: agora }, x.versao); if (x.t.acao) await followLimpar(x.t); return {}; }
  if (!['parada', 'falhou'].includes(x.t.st) || x.t.tipo !== 'mensagem') throw new Error('Esta tarefa já foi resolvida');
  const t = await tarefaCumprir({ ...x.t, porque: undefined, pago: x.t.pago || b.pago === true }, x.versao, agora, true);
  if (t?.st !== 'enviada') throw new Error(t?.porque || 'A tarefa já está sendo enviada');
  return { tarefa: t };
}
// Não quis o pedido da panorâmica agora: deixa agendada a mensagem que pergunta se já pode ser feito. Aparece na conversa como as tarefas do doutor, que pode mudar ou cancelar.
// Se o doutor já deixou uma tarefa, vale a dele; uma nossa anterior é trocada
async function panDepois(ck) {
  const conv = await ler(ck), l = conv?.leadId && await ler(`lead:${conv.leadId}`), antes = l?.retorno?.tarefa && !l.retorno.avisado ? (await tarefaLer(l.retorno.tarefa))?.t : null;
  if (!l || l.pid || l.optout || antes?.st === 'agendada' && !antes.sistema) return;
  await tarefaPedido({ criar: { tipo: 'mensagem', wa: conv.wa, nome: sumiuNome(l.dadosLidos?.nome || conv.nome), em: panDepoisEm(Date.now(), em => tarefaVia(conv, em) !== 'paga'), texto: PAN_DEPOIS, pago: false, sistema: 'pan' } });
  const x = await ler(`lead:${l.id}`);
  if (x) { paraContatar(x); await gravar(`lead:${x.id}`, x, x.criadoEmMs); }
}
// Tocou em "Feito" na conversa: a ação do Follow-up está resolvida
async function followLimpar(t) {
  const chave = tarefaDono(t), l = chave && await ler(chave);
  if (l?.acao?.id !== t.id) return;
  delete l.acao; l.vezEm = Date.now();
  await gravar(chave, l, l.criadoEmMs);
}
async function tarefaCancelar(id) {
  const x = await tarefaLer(id);
  if (x?.t?.st !== 'agendada' || !await tarefaMudar(x.t.id, x.versao, { ...x.t, st: 'cancelada', fimEm: Date.now() }, TAREFA_FIM)) return false;
  const chave = tarefaDono(x.t), l = chave && await ler(chave);
  if (l) {
    if (l.retorno?.tarefa === x.t.id) { if (l.retorno.antes?.em > Date.now()) l.retorno = l.retorno.antes; else delete l.retorno; }
    if (l.acao?.id === x.t.id) delete l.acao;
    hist(l, 'Tarefa cancelada');
    await gravar(chave, l, l.criadoEmMs);
  }
  return true;
}
// Linhas do agendador que neste minuto só esperam a hora. Olha as conversas pela memória da função (lerVarias) e não faz nada além de olhar:
// a linha que tem o que fazer segue o caminho de sempre, que lê tudo de novo do banco antes de mandar
async function soEsperando(rows, a, agora) {
  const sts = rows.map(r => ({ key: r.key, st: parse(r.data) })).filter(x => x.st?.wa), paradas = new Set();
  const m = await lerVarias(sts.flatMap(({ st }) => [`wa:conv:${st.wa}`, ...(st.leadId ? [`lead:${st.leadId}`] : [])]));
  for (const { key, st } of sts) try {
    const conv = parse(m.get(`wa:conv:${st.wa}`) ?? null), l = parse(m.get(`lead:${st.leadId}`) ?? null);
    if (!conv) continue;
    let espera;
    if (key.startsWith('auto:sumiu:')) espera = sumiuDecidir(st, conv, a, agora, t => autoNaJanela(a, t), horaBrasilia).espera;
    else if (st.mao) espera = maoDecidir(conv, l, a, agora, horaBrasilia).espera;
    else if (st.volta) espera = voltaDecidir(st, conv, agora).espera;
    else if (st.pan === 'falta') espera = agora < st.em;
    else if (st.pan) { const d = panDecidir(st, conv, l, agora, a); espera = d.espera || !d.fim && !panNaJanela(st, a, agora); }
    else if (st.desp) espera = despedidaDecidir(st, conv, l, agora).espera;
    else espera = st.nr && autoDecidir(st, soRecomeco(conv), a, agora).espera; // sem o nr, ainda falta marcar "Não respondeu"
    if (espera) paradas.add(key);
  } catch (_) { /* na dúvida, segue o caminho de sempre */ }
  return paradas;
}
async function tick() {
  await tarefasRodar(Date.now()).catch(e => console.error('tarefas', e.message)); // valem mesmo com as mensagens automáticas desligadas
  const cfg = await lerCfg();
  const a = autoCfg(cfg);
  if (!a.ativo) return { ativo: false };
  const rows = await supa(`/images?select=key,data,created_at&key=like.${encodeURIComponent('auto:')}%25&limit=1000`) || [];
  await resgatarNovos(cfg, a, rows, Date.now()).then(x => rows.push(...x)).catch(e => console.error('resgate', e.message));
  let enviadas = 0;
  await sumiuVarrer(rows, a, Date.now()).then(x => rows.push(...x)).catch(e => console.error('sumiu', e.message));
  const paradas = await soEsperando(rows, a, Date.now()).catch(e => { console.error('esperando', e.message); return new Set(); }), agir = rows.filter(r => !paradas.has(r.key));
  // A retomada chama a IA, que leva alguns segundos: corre ao lado das outras, 5 conversas por vez
  const retomar = agir.filter(r => r.key.startsWith('auto:sumiu:'));
  const lado = Promise.all([0, 1, 2, 3, 4].map(async () => { for (let r; (r = retomar.shift());) try { if (await sumiuLinha(r, parse(r.data), cfg, a, Date.now())) enviadas++; } catch (e) { console.error('sumiu', r.key, e.message); } }));
  // As outras também vão 5 números por vez, para um lead não esperar as mensagens do outro; as linhas do mesmo número seguem em ordem
  const porNumero = {};
  for (const row of agir.filter(r => !r.key.startsWith('auto:sumiu:'))) (porNumero[row.key.split(':').pop()] ||= []).push(row);
  const numeros = Object.values(porNumero);
  await Promise.all([0, 1, 2, 3, 4].map(async () => {
    for (let linhas; (linhas = numeros.shift());) for (const row of linhas) try { if (await autoLinha(row, cfg, a)) enviadas++; } catch (e) { console.error('auto', row.key, e.message); }
  }));
  await lado;
  await varrerSilencio(a, Date.now()).catch(e => console.error('silencio', e.message));
  await pontuaisRodar(Date.now()).catch(e => console.error('pontuais', e.message));
  await modelosCriar(Date.now()).catch(e => console.error('modelos', e.message));
  await relerDados(Date.now()).catch(e => console.error('reler', e.message));
  return { ativo: true, enviadas };
}
const autoPartes = (txt, nome, cfg, a) => { const texto = autoTexto(txt, nome, cfg); return a.partes ? emPartes(texto).map(x => ({ texto: x })) : [{ texto }]; };
// Ele escolheu manhã, tarde ou noite: a linha auto:volta:<numero> { em } espera a hora e o sistema volta a chamar uma vez
async function voltaMarcar(wa, leadId, p, conv, cfg, a) {
  const agora = Date.now(), v = voltaQuando(p, agora);
  await gravar(`auto:volta:${digitos(wa)}`, { volta: p, wa: digitos(wa), leadId, pedido: agora, em: v.em });
  await enviarPartes({ para: conv.wa, leadId, auto: true, passo: 'volta0' }, autoPartes(a.volta.confirma.replace(/\{quando\}/g, v.quando), conv.nome, cfg, a));
}
// 24 horas depois da despedida (lib/despedida.js): uma mensagem só, perguntando se analisou o orçamento
const despedidaMarcar = (conv, l, pedido) => gravar(`auto:desp:${digitos(conv.wa)}`, { desp: true, wa: digitos(conv.wa), leadId: l.id, pedido }).catch(e => console.error('despedida', e.message));
async function despedidaLinha(row, st, cfg, agora) {
  const ck = `wa:conv:${st.wa}`, conv = await ler(ck);
  let l = await ler(`lead:${st.leadId}`);
  const d = despedidaDecidir(st, conv, l, agora);
  if (d.espera) return false;
  // Apaga antes de mandar, conferindo a versão: duas chamadas juntas não mandam duas vezes
  const reservou = await supa(`/images?key=eq.${encodeURIComponent(row.key)}&created_at=eq.${row.created_at}`, { method: 'DELETE', prefer: 'return=representation' });
  if (d.fim || !reservou?.length) return false;
  // Já tinha tocado em Encerrar antes da regra de 30/12/2026: em vez da mensagem, vai para Perdido em silêncio
  if (conv.msgs.some(x => x.em >= st.pedido - 1000 && querSair(x))) {
    await sairDeVez(conv, l, conv.msgs.filter(querSair).pop());
    await gravar(`lead:${l.id}`, l, l.criadoEmMs);
    return true;
  }
  await atualizarConv(ck, c => { c.noite.vistos = [...new Set([...(c.noite.vistos || []), 'analisou'])]; }); // uma vez só
  let falha = d.tarde ? 'passou das 24 horas do WhatsApp' : '';
  if (!falha) try {
    const nome = sumiuNome(l.dadosLidos?.nome || conv.nome), partes = noiteMensagem(noiteCfg(cfg, conv), 'analisou', [], true);
    for (const p of partes) if (p.interativo) p.interativo.texto = sumiuComNome(p.interativo.texto, nome); else p.texto = sumiuComNome(p.texto, nome);
    await enviarPartes({ para: conv.wa, leadId: l.id, auto: true, noite: 'analisou' }, partes);
  } catch (e) { falha = e.message; }
  l = await ler(`lead:${st.leadId}`);
  if (l) { hist(l, falha ? `Mensagem de 24 horas não saiu: ${falha}` : 'Mensagem de 24 horas: perguntamos se analisou o orçamento'); await gravar(`lead:${l.id}`, l, l.criadoEmMs); }
  if (falha) await avisarAparelhos({ titulo: conv.nome || conv.fone, texto: 'A mensagem de 24 horas, perguntando se analisou o orçamento, não saiu. Chame pelo sistema.', wa: conv.wa, tag: `wa-${st.wa}-desp`, grupo: 'wa-' + st.wa }).catch(() => {});
  return !falha;
}
async function voltaLinha(row, st, cfg, a, agora) {
  const conv = await ler(`wa:conv:${st.wa}`), d = voltaDecidir(st, conv, agora);
  if (d.espera) return false;
  // Apaga antes de mandar, conferindo a versão: duas chamadas juntas não mandam duas vezes
  const reservou = await supa(`/images?key=eq.${encodeURIComponent(row.key)}&created_at=eq.${row.created_at}`, { method: 'DELETE', prefer: 'return=representation' });
  if (d.fim || !reservou || !reservou.length) return false;
  let l = await ler(`lead:${st.leadId}`);
  if (!l || l.optout || !['novo', 'sem_resposta', 'conversa', 'manual', 'contatar', 'negociacao'].includes(l.etapa)) return false;
  let falha = '';
  try { await enviarPartes({ para: st.wa, leadId: st.leadId, passo: 'volta', auto: true }, autoPartes(a.volta.texto.replace(/\{periodo\}/g, PERIODOS[st.volta].nome), conv.nome, cfg, a)); }
  catch (e) { falha = e.message; }
  l = await ler(`lead:${st.leadId}`);
  if (l) { hist(l, falha ? `Retorno no período escolhido não saiu: ${falha}` : `Retorno no período que ele escolheu (${PERIODOS[st.volta].nome})`); await gravar(`lead:${l.id}`, l, l.criadoEmMs); }
  if (falha) await avisarAparelhos({ titulo: conv.nome || conv.fone, texto: `Pediu para ser chamado ${PERIODOS[st.volta].nome} e a mensagem não saiu. Chame pelo sistema.`, wa: conv.wa, tag: 'wa-' + st.wa + '-volta', grupo: 'wa-' + st.wa }).catch(() => {});
  return !falha;
}
// ---------- Estava interessado e parou de responder (lib/sumiu.js): cada resposta automática recomeça a linha auto:sumiu:<numero> ----------
// Motivo escrito do jeito que o Dr. Cádes já anota
const NOME_SUJO = 'Outro · NOME SUJO E NAO TEM AVALISTA';
// Restrição, sem avalista e disse que não pode no Pix nem no cartão de terceiros: já recebeu a despedida e está fora do perfil. O que ele
// escrever depois não é respondido e ele continua em Perdido, até a clínica escrever (Dr. Cádes, 25/12/2026). O celular só avisa se a condição dele mudou
const semPerfil = (conv, l) => l.etapa === 'perdido' && l.motivoPerda === NOME_SUJO && conv.msgs.filter(m => m.de === 'clinica' && m.status !== 'failed').pop()?.noite === 'encerrar';
const MUDOU_CONDICAO = /\b(avalista|fiador|pix|cart(ao|oes)|a vista|dinheiro|consegui|nome limpo|limpei|quitei|posso)\b/;
function perderNomeSujo(l, porque) {
  l.motivoPerda = NOME_SUJO; l.nomeSujo = true;
  setEtapa(l, 'perdido', `Perdido: ${NOME_SUJO} (${porque})`);
}
const sumiuEtapa = l => l && !l.optout && !l.pid && !l.voltou && ['novo', 'sem_resposta', 'conversa', 'contatar', 'negociacao'].includes(l.etapa);
function marcarRetorno(l, dia) {
  if (l.retorno?.sempre && !l.retorno.avisado) return; // o doutor já deixou uma tarefa que sai de qualquer jeito
  const x = dia || diaDe(Date.now() + RETORNO_DIAS * DIA);
  l.retorno = { em: retornoEm(x), dito: !!dia, funil: true };
  hist(l, `Prefere deixar para depois: chamar de novo em ${x.split('-').reverse().join('/')}`);
  paraContatar(l);
}
// Combinou um dia: fica na etapa "Entrar em contato" até voltar a falar (Dr. Cádes, 25/12/2026). Sem sinal de interesse, só entra nela à mão (lib/restricao.js, 28/12/2026)
function paraContatar(l) { if (podeContatar(l) && ['novo', 'sem_resposta', 'conversa', 'manual', 'atendente', 'negociacao'].includes(l.etapa)) setEtapa(l, 'contatar', 'Etapa: Entrar em contato'); }
// Disse que não vai continuar (Perdido, com o motivo) ou que prefere depois (continua no funil, com o dia de chamar de novo)
const RETORNO_DIAS = 5; // quando ele não diz quando volta
// Tocou em Desistir, Encerrar ou "Não tenho interesse" (querSair, em lib/despedida.js): vai para Perdido na hora, sem pergunta nem lembrete (Dr. Cádes, 30/12/2026). Recebe só um agradecimento curto (tchau, em receber; texto encerrou, na regua-auto.json; Dr. Cádes, 31/12/2026)
const AINDA_NO_FUNIL = ['novo', 'sem_resposta', 'conversa', 'manual', 'atendente', 'contatar', 'negociacao', 'proposta', 'qualificado', 'pan_solicitada'];
async function sairDeVez(conv, l, msg) {
  conv.saiuEm = msg.em;
  if (conv.noite) { const { motivo, plano, convite, ...noite } = conv.noite; conv.noite = noite; }
  if (AINDA_NO_FUNIL.includes(l.etapa) || l.etapa === 'perdido') desligar(conv, msg.em); // o automático desliga nesta conversa (Dr. Cádes, 31/12/2026)
  if (!AINDA_NO_FUNIL.includes(l.etapa)) return;
  if (msg.botao === 'n|encerrar') perderNomeSujo(l, `tocou em "${msg.texto}"`);
  else aplicarDesfecho(l, { motivo: 'Não tem interesse', porque: `${msg.botao ? 'tocou em' : 'escreveu'} "${String(msg.texto || '').slice(0, 60)}"` });
  await semLembretes(digitos(conv.wa));
  for (const k of [panChave(conv.wa), `auto:mao:${digitos(conv.wa)}`]) await supa(`/images?key=eq.${encodeURIComponent(k)}`, { method: 'DELETE' }).catch(e => console.error('automático', e.message));
}
// O motivo que ele escreveu vale mais que o "Não tem interesse" do botão
const comMotivo = (conv, d) => d?.motivo === 'Não tem interesse' && conv.noite?.motivo?.m ? { ...d, motivo: conv.noite.motivo.m } : d;
function aplicarDesfecho(l, d) {
  if (d.motivo) {
    l.motivoPerda = d.motivo; l.desfecho = true; delete l.retorno;
    setEtapa(l, 'perdido', `Perdido: ${d.motivo} (${d.porque || 'disse na conversa'}). Conversa arquivada`);
    l.arquivadoEm = l.etapaEm;
  } else {
    marcarRetorno(l, d.dia);
  }
}
async function sumiuMarcar(conv, leadId) {
  if (leadId && sumiuOnde(conv)) await gravar(`auto:sumiu:${digitos(conv.wa)}`, { sumiu: true, wa: digitos(conv.wa), leadId });
}
// ---------- A clínica escreveu à mão e ele não respondeu (lib/mao.js): 30 minutos e mais 30, só se o automático for ligado de novo. Linha auto:mao:<numero>, criada ao ligar ----------
const maoMarcar = conv => gravar(`auto:mao:${digitos(conv.wa)}`, { mao: true, wa: digitos(conv.wa), leadId: conv.leadId });
async function maoLinha(row, st, a, agora) {
  const versao = `/images?key=eq.${encodeURIComponent(row.key)}&created_at=eq.${row.created_at}`, ck = `wa:conv:${st.wa}`, conv = await ler(ck), l = await ler(`lead:${st.leadId}`);
  const d = maoDecidir(conv, l, a, agora, horaBrasilia);
  if (d.espera) return false;
  if (d.fim) { await supa(versao, { method: 'DELETE' }); return false; }
  // Reserva antes de mandar: created_at serve de versão, então duas chamadas juntas não mandam duas vezes
  const reservou = await supa(versao, { method: 'PATCH', prefer: 'return=representation', body: JSON.stringify({ data: JSON.stringify(st), created_at: Math.max(agora, Number(row.created_at) + 1) }) });
  if (!reservou?.length) return false;
  let falha = '';
  try { await enviar({ para: st.wa, leadId: st.leadId, auto: true, lembrete: 'h' + (d.vez + 1), texto: d.texto }); }
  catch (e) { falha = e.message; await supa(`/images?key=eq.${encodeURIComponent(row.key)}`, { method: 'DELETE' }).catch(() => {}); } // não fica tentando de novo
  const x = await ler(`lead:${st.leadId}`);
  if (x) { hist(x, falha ? `O lembrete da sua mensagem não saiu: ${falha}` : `Não respondeu a sua mensagem: ${d.vez + 1}º lembrete`); await gravar(`lead:${x.id}`, x, x.criadoEmMs); }
  return !falha;
}
// Uma vez por hora: quem parou nas últimas 3 horas e ficou sem a linha (a gravação falhou, ou parou antes de isto existir)
async function sumiuVarrer(rows, a, agora) {
  const K = 'config:varredura-sumiu', hora = Math.floor(agora / 3600000), novas = [];
  if (!a.sumiu.ligado || horaFeita[K] === hora) return novas;
  const row = (await supa(`/images?select=data,created_at&key=eq.${encodeURIComponent(K)}&limit=1`))?.[0];
  const v = 4; // mudou quem entra na varredura: passa uma vez a mais na hora em que publica
  if (row && parse(row.data)?.hora === hora && parse(row.data).v === v) { horaFeita[K] = hora; return novas; }
  const reservou = row ? await supa(`/images?key=eq.${encodeURIComponent(K)}&created_at=eq.${row.created_at}`, { method: 'PATCH', prefer: 'return=representation', body: JSON.stringify({ data: JSON.stringify({ hora, v }), created_at: Math.max(agora, Number(row.created_at) + 1) }) })
    : await supa('/images', { method: 'POST', prefer: 'resolution=ignore-duplicates,return=representation', body: JSON.stringify({ key: K, data: JSON.stringify({ hora, v }), created_at: agora }) });
  if (!reservou?.length) return novas;
  const doDia = (await lerPrefixo('lead:')).filter(x => digitos(x.wa) && agora - (x.ultimaMsgEm || 0) <= DIA), recentes = doDia.filter(x => agora - x.ultimaMsgEm <= 3 * 3600000), olhar = recentes.filter(x => sumiuEtapa(x) && !rows.some(r => r.key === `auto:sumiu:${digitos(x.wa)}`));
  const aMao = doDia.filter(x => !rows.some(r => r.key === `auto:mao:${digitos(x.wa)}`)), convsMao = await lerVarias(aMao.map(x => `wa:conv:${digitos(x.wa)}`));
  for (const x of aMao) {
    const conv = parse(convsMao.get(`wa:conv:${digitos(x.wa)}`) ?? null);
    if (!conv?.msgs?.some(m => m.de === 'clinica' && !m.auto && agora - m.em <= 3 * 3600000)) continue; // a mensagem à mão é de agora há pouco, mesmo que ele tenha escrito horas antes
    if (conv.leadId === x.id && maoDecidir(conv, x, a, agora, horaBrasilia).fim !== true) await maoMarcar(conv).catch(e => console.error('mao', e.message)); // entra no próximo minuto
  }
  const vistasAgora = await lerVarias(olhar.map(x => `wa:conv:${digitos(x.wa)}`));
  for (const x of olhar) {
    const wa = digitos(x.wa), key = `auto:sumiu:${wa}`, conv = parse(vistasAgora.get(`wa:conv:${wa}`) ?? null);
    if (conv?.leadId !== x.id || !sumiuOnde(conv)) continue;
    if (conv.noite?.ligado > Math.max(...conv.msgs.map(m => m.em || 0))) continue; // acabaram de ligar o automático: ele vale da próxima mensagem dele em diante
    const nova = { key, data: JSON.stringify({ sumiu: true, wa, leadId: x.id }), created_at: agora };
    const criou = await supa('/images', { method: 'POST', prefer: 'resolution=ignore-duplicates,return=representation', body: JSON.stringify(nova) });
    if (criou?.length) novas.push(nova);
  }
  return novas;
}
async function sumiuLinha(row, st, cfg, a, agora) {
  if (!st) return false;
  const versao = `/images?key=eq.${encodeURIComponent(row.key)}&created_at=eq.${row.created_at}`, ck = `wa:conv:${st.wa}`;
  let conv = await ler(ck);
  let d = sumiuDecidir(st, conv, a, agora, t => autoNaJanela(a, t), horaBrasilia);
  // Antes de perder quem parou na negociação do protocolo, sai a oferta em duas etapas, no horário de envio
  if (d.negocia && !d.cheio && caroUltimoCaso(conv, noiteCfg(cfg, conv), d.onde.id)) {
    if (!daMadrugada(conv, agora, horaBrasilia) && (!autoNaJanela(a, agora) || horaBrasilia(agora) < (a.sumiu.manha || 0))) return false;
    d = { vez: 1, onde: d.onde, ultima: true };
  }
  // Parou na negociação e já teve o "Continuar | Encerrar": antes de seguir a régua, pergunta se ficou com dúvida ou dificuldade
  else if (d.negocia && !d.cheio && d.ja === 1) {
    if (!daMadrugada(conv, agora, horaBrasilia) && (!autoNaJanela(a, agora) || horaBrasilia(agora) < (a.sumiu.manha || 0))) return false;
    d = { vez: 1, onde: d.onde, ultima: true };
  }
  if (d.espera) return false;
  if (!d.fim) await guardarDadosPaciente(ck, st.leadId, []).catch(() => {}); // corrige antes um nome lido errado
  let l = d.fim ? null : await ler(`lead:${st.leadId}`);
  if (!sumiuEtapa(l)) { await supa(versao, { method: 'DELETE' }); return false; }
  // Reserva antes de escrever: created_at serve de versão, então duas chamadas juntas não mandam duas vezes
  const reservou = await supa(versao, { method: 'PATCH', prefer: 'return=representation', body: JSON.stringify({ data: JSON.stringify({ ...st, tentou: agora }), created_at: Math.max(agora, Number(row.created_at) + 1) }) });
  if (!reservou?.length) return false;
  if (d.calar) { // já fez a última pergunta: nenhuma mensagem a mais, só muda a etapa
    if (['novo', 'conversa'].includes(l.etapa)) { setEtapa(l, 'sem_resposta', 'Etapa: Não respondeu'); await gravar(`lead:${l.id}`, l, l.criadoEmMs); }
    await supa(`/images?key=eq.${encodeURIComponent(row.key)}`, { method: 'DELETE' });
    return false;
  }
  if (d.perder) {
    if ((d.orc || d.negocia) && l.etapa !== 'negociacao') { // viu o valor e parou, em qualquer botão: segue a régua 2, do 2º ao 7º dia (lib/seguir.js; Dr. Cádes, 29/12/2026)
      const ja = l.perde7 > (conv.ultimaRecebidaEm || 0); // a linha pode ser recriada pela varredura: anota uma vez só
      l.perde7 = agora;
      if (['novo', 'conversa'].includes(l.etapa)) setEtapa(l, 'sem_resposta', 'Etapa: Não respondeu');
      if (!ja) hist(l, 'Viu o valor e não respondeu aos lembretes de hoje. Segue a régua dos próximos dias');
    } else if (d.orc || d.negocia) ; // quem recebeu um orçamento feito pela clínica continua em negociação
    else if (d.onde.id === 'semavalista') perderNomeSujo(l, 'não respondeu se pode pagar no Pix ou no cartão de terceiros');
    else aplicarDesfecho(l, comMotivo(conv, { motivo: 'Não tem interesse', porque: d.onde.id === 'motivo' ? `tocou em "${conv.noite?.motivo?.agendar ? 'Encerrar atendimento' : conv.noite?.motivo?.desistir ? 'Quero desistir' : 'Não tenho interesse'}" e não disse o motivo` : 'não respondeu depois que tentamos contornar' }));
    await gravar(`lead:${l.id}`, l, l.criadoEmMs);
    await supa(`/images?key=eq.${encodeURIComponent(row.key)}`, { method: 'DELETE' });
    return false;
  }
  const n = noiteCfg(cfg, conv), dia = !noiteNaHora(n, horaBrasilia(agora)), porPartes = d.ultima && caroUltimoCaso(conv, n, d.onde.id);
  const { pergunta, opcoes } = porPartes ? { pergunta: '', opcoes: { botoes: caroBotoes('caropartes') } } : sumiuAnexo(conv, n, d.onde, d.ultima, dia, d.vez);
  const titulos = [...(opcoes.botoes || []), ...(opcoes.lista?.itens || [])].map(b => b.t);
  const continuar = d.onde.id === 'continuar' && !d.vez, ajuda = !porPartes && deAjuda(conv, d.onde, d.vez);
  // Recebeu os R$ 700 do anúncio depois da simulação completa (botão antigo): esclarece, para não ficar com dois preços
  const vistos = conv.noite?.vistos || [], doisPrecos = d.vez === 1 && !a.sumiu.orcamento && noiteQuanto(conv).c !== 't' && d.onde.id === 'valor' && vistos.includes('pfsimulacao') && vistos.indexOf('pfsimulacao') < vistos.indexOf('valor');
  const paraQue = porPartes ? [a.sumiu.textos.caropartes] : d.onde.ja ? null : ['local', 'pflocal', 'regiao'].includes(d.onde.id) || deAjuda(conv, d.onde, d.vez) ? sumiuParaQue(a, d.onde, d.vez, pergunta, conv) || sumiuPergunta(a, d.onde, d.vez, pergunta) : sumiuPergunta(a, d.onde, d.vez, pergunta) || sumiuParaQue(a, d.onde, d.vez, pergunta, conv);
  let textos = doisPrecos ? ['{nome}, só para esclarecer: aquele valor do anúncio é só do pino', `O implante completo, com a coroa e, se for necessário, o provisório, é o valor da simulação: ${n.valores.avistaDe[noiteQuanto(conv).q || 1]?.pix || n.valores.total} no Pix, ou parcelado`, 'O que você achou?'] : paraQue ? paraQue : continuar ? [d.onde.obrigado ? 'Por nada, {nome}!' : 'Certo, {nome}!', d.onde.curta ? 'Se tiver alguma dúvida, é só escrever aqui' : pergunta] : d.onde.ja ? ['{nome}, desculpe, não respondi a sua pergunta', pergunta] : iaLigada(cfg) ? await iaRetomar(conv, n, { vez: d.vez, ...d.onde, pergunta, botoes: titulos }).then(x => x && faltaToque(conv) && partesComPreco(x.map(texto => ({ texto }))) ? null : x).catch(e => { console.error('retomar', e.message); return null; }) : null;
  const daIA = !!textos && !doisPrecos && !paraQue && !d.onde.ja && !continuar;
  textos = (textos || sumiuReserva(a, d.onde, d.vez, pergunta, conv)).map(t => sumiuComNome(t, sumiuNome(l.dadosLidos?.nome || conv.nome))).filter(Boolean);
  if (pergunta && (opcoes.botoes || []).some(b => b.id === 'n|ligsim') && !textos.join('\n\n').includes(pergunta)) textos.push(pergunta); // os botões são os do convite para a ligação
  // Enquanto a IA escrevia, ele pode ter respondido, ou alguém da clínica ter entrado na conversa
  const era = conv.msgs[conv.msgs.length - 1].id;
  conv = await ler(ck);
  if (!conv || conv.msgs[conv.msgs.length - 1].id !== era) return false;
  const partes = [{ texto: textos.join('\n\n') }]; // o lembrete é sempre uma mensagem só (Dr. Cádes, 26/12/2026)
  if (d.ultima && opcoes.lista) partes[partes.length - 1].texto += '\n\nSe não quiser continuar, é só me avisar aqui'; // na lista não cabe o botão "Não tenho interesse"
  if (titulos.length) partes.push({ interativo: { texto: partes.pop().texto, ...opcoes } });
  if (porPartes) { d.onde.id = 'caropartes'; await atualizarConv(ck, c => { c.noite = { ...(c.noite || {}), caro: { ...(c.noite?.caro || {}), p: 'caropartes', partes: true } }; }); }
  const perguntou = !continuar && !!paraQue && !!pergunta && paraQue.join('\n\n') === pergunta && (opcoes.botoes || []).some(b => b.id === 'n|sopesquisa'); // ficou mudo depois do orçamento e recebeu a pergunta de 'continuar'
  let falha = '';
  // A pergunta com botões continua valendo para quem responde escrevendo "sim" ou "não"
  try { await enviarPartes({ para: st.wa, leadId: st.leadId, auto: true, ...(d.onde.ja ? {} : { lembrete: 's' + (d.vez + 1), alvo: d.onde.id }), ...(ajuda ? { ajuda: true } : d.onde.ponto === 'pergunta' && !/^pf/.test(d.onde.id) ? { noite: d.onde.id } : perguntou ? { noite: 'continuar' } : {}) }, partes); }
  catch (e) { falha = e.message; await supa(`/images?key=eq.${encodeURIComponent(row.key)}`, { method: 'DELETE' }).catch(() => {}); } // não fica tentando de novo
  l = await ler(`lead:${st.leadId}`);
  if (l) { hist(l, falha ? `Parou de responder: a mensagem para retomar não saiu: ${falha}` : continuar ? 'Agradeceu e parou: perguntamos se quer continuar' : `Parou de responder: ${d.vez + 1}ª mensagem para retomar${daIA ? ', escrita pela IA' : ''}`); await gravar(`lead:${l.id}`, l, l.criadoEmMs); }
  return !falha;
}
// ---------- Panorâmica: vaga provisória e lembretes (lib/panoramica.js) ----------
// O texto "Quero agendar" anotou o nome para o próximo dia: fica na ficha, com o prazo do exame
function anotarVaga(l, n, id) {
  if (id !== 'comecar' || !n.anotaNome || panVagaVale(l.reserva) && l.reserva.d === n.vaga.d) return false;
  l.reserva = { ...n.vaga, em: Date.now() };
  hist(l, `Nome anotado para ${panDia(n.vaga.d)}. Confirma com a panorâmica até ${panDia(n.vaga.prazo)}`);
  return true;
}
async function anotarVagaNoLead(leadId, n, id) {
  if (id !== 'comecar' || !n.anotaNome) return;
  const l = await ler(`lead:${leadId}`);
  if (l && anotarVaga(l, n, id)) await gravar(`lead:${l.id}`, l, l.criadoEmMs);
}
// Só há vaga e prazo se o texto "Quero agendar" informar o dia ({diavaga}); sem isso, o processo segue sem data
const panVagaDe = (l, n) => !n.anotaNome ? null : panVagaVale(l.reserva) ? l.reserva : n.vaga;
const panChave = wa => `auto:pan:${digitos(wa)}`;
const panMarcar = (wa, leadId, x) => gravar(panChave(wa), { ...x, wa: digitos(wa), leadId, pedido: x.pedido || Date.now() });
// l.pan.tomo: o pedido foi de tomografia (com ambos, de panorâmica e tomografia). Seguem as mesmas mensagens e lembretes, com o nome do exame certo (Dr. Cádes, 27/12/2026)
const comExame = (l, texto) => l?.pan?.tomo ? texto.replace(/panorâmica/g, l.pan.ambos ? 'panorâmica e tomografia' : 'tomografia') : texto;
async function panEnviar(wa, leadId, n, id, vaga, dia, botoes) {
  const l = await ler(`lead:${leadId}`), partes = emPartes(comExame(l, panTexto(n.mensagens.find(m => m.id === id).texto, vaga, dia))).map(texto => ({ texto }));
  if (botoes && partes.length) partes.push({ interativo: { texto: partes.pop().texto, botoes } });
  return enviarPartes({ para: wa, leadId, auto: true, passo: id }, partes);
}
// O pedido de tomografia saiu: mesma etapa e mesmas mensagens de depois do pedido da panorâmica
async function tomoSeguir(wa, l) {
  l.pan = { enviadoEm: new Date().toISOString(), auto: true, tomo: true };
  delete l.panPronta;
  setEtapa(l, 'pan_solicitada', 'Pedido de tomografia enviado: etapa PAN solicitada');
  await gravar(`lead:${l.id}`, l, l.criadoEmMs);
  await panMarcar(wa, l.id, { pan: 'perguntar', em: Date.now() + 60000 });
}
// Resposta dele a uma das perguntas: manda a mensagem e marca o próximo lembrete
async function panResponder(conv, l, x, n) {
  if (x.pergunta || x.tchau) return panEnviar(conv.wa, l.id, n, x.pergunta ? 'panduvida' : 'pantchau', null); // o lembrete de saber do exame continua valendo
  const agora = Date.now(), vaga = panVagaDe(l, n), wa = conv.wa;
  // Marca antes de mandar: se a mensagem falhar, o lembrete continua valendo
  // No dia combinado, o lembrete das 9h. Quem pergunta se conseguiu fazer é a régua 4 (lib/seguir.js), no dia seguinte
  if (x.dia && x.dia !== diaBrasilia(agora)) await panMarcar(wa, l.id, { ...panQuandoLembrar(x.dia, agora), dia: x.dia });
  else await supa(`/images?key=eq.${encodeURIComponent(panChave(wa))}`, { method: 'DELETE' });
  if (x.dia) await panEnviar(wa, l.id, n, 'pandia', vaga, x.dia === diaBrasilia(agora) ? 'hoje' : panDia(x.dia));
  else if (x.volta) await panEnviar(wa, l.id, n, 'pandia', vaga, x.quando);
  else if (x.depois) await panEnviar(wa, l.id, n, 'pandepois', vaga);
  else if (x.feriado) await panEnviar(wa, l.id, n, 'panferiado', vaga, panDia(x.feriado).replace(/^./, c => c.toUpperCase()));
  else if (x.outro) await panEnviar(wa, l.id, n, 'panoutro', vaga);
  else if (x.feito) await panEnviar(wa, l.id, n, 'panfiz', vaga);
  else await panEnviar(wa, l.id, n, 'pannaofiz', vaga);
}
// Guarda na ficha o que ele respondeu sobre o dia do exame; devolve a frase do histórico e do aviso
function panAnotar(l, x) {
  if (x.pergunta || x.tchau) { const t = x.tchau ? 'Encerrou o atendimento depois de receber o pedido da panorâmica' : 'Tem uma dúvida depois de receber o pedido da panorâmica'; hist(l, t); return t; }
  if (x.dia) l.panDia = x.dia; else if (!x.feito) delete l.panDia;
  if (x.volta) l.panVolta = x.volta; else delete l.panVolta; // "semana que vem": a régua 4 volta a perguntar nesse dia
  if (x.feito) l.pan = { ...(l.pan || {}), feito: Date.now() }; // a régua 4 para
  const txt = x.dia ? `Vai fazer a panorâmica: ${panDia(x.dia)}` : x.feito ? 'Disse que já fez a panorâmica' : x.outro ? 'Vai escolher outro dia para a panorâmica' : x.feriado ? `Quis fazer a panorâmica num feriado (${panDia(x.feriado)}): o sistema pediu outro dia`
    : x.volta || x.depois ? `${x.volta ? `Vai fazer a panorâmica ${x.quando}` : 'Não disse o dia da panorâmica'}: o sistema volta a perguntar` : 'Ainda não fez a panorâmica';
  hist(l, txt);
  return txt;
}
// A regra não entendeu a resposta sobre o dia do exame: a IA lê. Se for pergunta ou outro assunto, o celular da clínica toca
async function panLerComIA(ck, leadId, n, aviso) {
  const conv = await ler(ck);
  let x = null;
  try { x = panDaIA(await iaPanoramica(conv, Date.now()), Date.now()); } catch (e) { console.error('ia pan', e.message); }
  const l = x && await ler(`lead:${leadId}`);
  if (!l || l.etapa !== 'pan_solicitada') { await avisarAparelhos({ ...aviso, mudo: false }).catch(e => console.error('push', e.message)); return; }
  const txt = panAnotar(l, x);
  await gravar(`lead:${l.id}`, l, l.criadoEmMs);
  await esperarVez(ck);
  await panResponder(conv, l, x, n);
  if (x.feito) await avisarAparelhos({ ...aviso, mudo: false, texto: txt }).catch(e => console.error('push', e.message));
}
// Nome e nascimento completos: pergunta se é particular ou pelo plano, se ainda não sabemos. Particular: gera o pedido, manda na hora e conta os próximos passos. Pelo plano: avisa o doutor, que
// assina no gov.br. Lê tudo de novo do banco e anota "dados" na conversa antes de mandar: duas mensagens juntas não mandam duas vezes
async function panAutomatico(ck, leadId, n, dia) {
  let l = await ler(`lead:${leadId}`), d = null, vez = false, passo = 'dados';
  const antes = await ler(ck);
  if (!antes?.noite?.plano || !l || l.pan?.enviadoEm || !noiteAtende(antes, l)) return;
  const conv = await atualizarConv(ck, c => {
    d = noiteDados(c);
    const v = c.noite?.vistos || []; // quem tocou em Quero o pedido antes de 28/12 não ouviu a pergunta do plano
    passo = c.noite?.plano === '?' || c.noite?.plano === 'nao' && v.includes('agendarpedido') && !v.includes('pandados') && !v.includes('pedir') ? 'pedir' : 'dados';
    vez = !!(d?.nome && d.nascimento) && !noiteAssumida(c) && !v.includes('dados') && !v.includes(passo);
    if (!vez) return false;
    c.noite = { ...c.noite, ...(passo === 'pedir' ? { plano: '?' } : {}), vistos: [...v, passo] };
  });
  if (!vez) { // só um dos dois: espera um pouco pelo outro e depois pede
    if (d && !(d.nome && d.nascimento) && !(conv.noite.vistos || []).some(x => ['dados', 'falta'].includes(x))) await panMarcar(conv.wa, leadId, { pan: 'falta', em: Date.now() + 60000 });
    return;
  }
  const plano = conv.noite.plano === 'sim', base = { para: conv.wa, leadId, auto: true }, grupo = 'wa-' + digitos(conv.wa);
  const falar = id => enviarPartes({ ...base, noite: id }, noiteMensagem(n, id, [], dia));
  if (passo === 'pedir') { await esperarVez(ck); await falar('pedir'); return; }
  let falha = '';
  try {
    await esperarVez(ck);
    if (plano) await falar('dadosplano');
    else {
      const primeiro = d.nome.split(' ')[0], texto = n.mensagens.find(m => m.id === 'panpedido').texto.replace(/\{nome\}/g, primeiro[0] + primeiro.slice(1).toLowerCase());
      await enviar({ ...base, noite: 'panpedido', texto, documento: { nome: pedidoPanNome(d.nome), b64: pedidoPan({ nome: d.nome, nascimento: d.nascimento, fone: l.fone }).toString('base64') } });
    }
  } catch (e) { falha = e.message; console.error('pedido pan', falha); }
  if (falha && !plano) await falar('dados').catch(() => {});
  l = await ler(`lead:${leadId}`);
  Object.assign(l, { nome: l.nome || d.nome, nascimento: l.nascimento || d.nascimento });
  if (plano || falha) {
    l.panPronta = { em: Date.now(), ...(plano ? { plano: true } : {}) };
    hist(l, plano ? 'Vai fazer a panorâmica pelo plano: falta o doutor assinar o pedido' : `O pedido de PAN não saiu sozinho: ${falha}`);
  } else {
    delete l.panPronta;
    l.pan = { enviadoEm: new Date().toISOString(), auto: true };
    hist(l, 'Pedido de PAN enviado pelo atendimento automático, sem plano');
    setEtapa(l, 'pan_solicitada', 'Pedido de PAN enviado: etapa PAN solicitada');
  }
  await gravar(`lead:${l.id}`, l, l.criadoEmMs);
  await panMarcar(conv.wa, leadId, plano || falha ? { pan: 'assinar', em: Date.now() + 3600000 } : { pan: 'perguntar', em: Date.now() + 60000 });
  await avisarAparelhos({ titulo: (plano ? '✍ Assinar panorâmica: ' : falha ? '🦷 Panorâmica pronta: ' : '🦷 Panorâmica pedida: ') + l.nome, wa: conv.wa, tag: grupo + '-pan', grupo,
    texto: plano ? 'Vai fazer pelo plano. Toque para assinar no gov.br e enviar.' : falha ? 'O pedido não saiu sozinho. Toque para enviar.' : 'O sistema já enviou o pedido na conversa.' }).catch(e => console.error('push', e.message));
  if (!plano && !falha) await panProximos(conv.wa).catch(e => console.error('pan passos', e.message)); // se não der, o agendador manda no minuto seguinte
}
// Os próximos passos (o resultado chega para nós, o doutor analisa e entramos em contato) saem logo depois do pedido, pela mesma linha do agendador: só um dos dois manda
async function panProximos(wa) {
  await espera(3000);
  const [row] = await supa(`/images?select=key,data,created_at&key=eq.${encodeURIComponent(panChave(wa))}&limit=1`) || [], st = parse(row?.data);
  if (st?.pan !== 'perguntar') return;
  const cfg = (await lerCfg()) || {};
  await panLinha(row, { ...st, em: Date.now() - 1 }, cfg, autoCfg(cfg), Date.now());
}
// Mandou só o nome ou só o nascimento e parou: pede o que falta, uma vez. Vale também de madrugada
async function panFalta(row, st, cfg, agora) {
  if (agora < st.em) return false;
  const reservou = await supa(`/images?key=eq.${encodeURIComponent(row.key)}&created_at=eq.${row.created_at}`, { method: 'DELETE', prefer: 'return=representation' });
  const ck = `wa:conv:${st.wa}`, l = await ler(`lead:${st.leadId}`), n = noiteCfg(cfg), dia = !noiteNaHora(n, horaBrasilia(agora));
  if (!reservou || !reservou.length || !l) return false;
  let id = '';
  const conv = await atualizarConv(ck, c => {
    const d = noiteDados(c), vistos = c.noite?.vistos || [];
    id = !d || d.nome && d.nascimento || vistos.includes('falta') || vistos.includes('dados') || !noiteAtende(c, l) || !d.nascimento && c.msgs.filter(m => m.de === 'clinica').pop()?.noite === 'nascerrado' ? '' : d.nome ? 'faltanasc' : 'faltanome';
    if (!id) return false;
    c.noite = { ...c.noite, vistos: [...vistos, 'falta'] };
  });
  if (!id) return false;
  await enviarPartes({ para: conv.wa, leadId: l.id, auto: true, noite: id }, noiteMensagem(n, id, [], dia));
  return true;
}
// Os próximos passos, logo depois do pedido, saem a qualquer hora: ele acabou de falar conosco. Os lembretes esperam as 6h (Dr. Cádes, 28/12/2026)
const panNaJanela = (st, a, agora) => st.pan === 'perguntar' || autoNaJanela(a, agora);
async function panLinha(row, st, cfg, a, agora) {
  if (st.pan === 'falta') return panFalta(row, st, cfg, agora);
  const conv = await ler(`wa:conv:${st.wa}`);
  let l = await ler(`lead:${st.leadId}`);
  const d = panDecidir(st, conv, l, agora, a);
  if (d.espera || !d.fim && !panNaJanela(st, a, agora)) return false;
  // Apaga antes de mandar, conferindo a versão: duas chamadas juntas não mandam duas vezes
  const reservou = await supa(`/images?key=eq.${encodeURIComponent(row.key)}&created_at=eq.${row.created_at}`, { method: 'DELETE', prefer: 'return=representation' });
  if (d.fim || !reservou || !reservou.length) return false;
  const n = noiteCfg(cfg), vaga = panVagaDe(l, n);
  if (d.pula || d.adia) return false;
  let falha = '';
  if (d.manda || d.modelo) {
    try {
      if (st.pan === 'perguntar') await panEnviar(st.wa, l.id, n, 'panquando', vaga, '', PAN_FIM);
      else await panEnviar(st.wa, l.id, n, 'panhoje', vaga);
    } catch (e) { falha = e.message; }
  }
  l = await ler(`lead:${st.leadId}`);
  if (l) {
    if (st.pan === 'perguntar' && !falha && vaga && !panVagaVale(l.reserva)) l.reserva = { ...vaga, em: agora };
    const nome = { perguntar: 'o resultado sai no mesmo dia', dia: 'dia combinado', assinar: 'falta enviar o pedido' }[st.pan];
    hist(l, falha ? `Lembrete da panorâmica não saiu (${nome}): ${falha}` : d.manda || d.modelo ? `Lembrete da panorâmica enviado: ${nome}` : `Lembrete da panorâmica para a clínica: ${nome}`);
    await gravar(`lead:${l.id}`, l, l.criadoEmMs);
  }
  if (d.avisa || falha) {
    const oque = st.pan === 'dia' ? 'Ficou de fazer a panorâmica hoje.'
      : st.pan === 'assinar' ? 'O pedido da panorâmica ainda não foi enviado. Abra a conversa para assinar ou enviar.'
      : 'As mensagens depois do pedido da panorâmica não saíram. Chame pelo sistema.';
    await avisarAparelhos({ titulo: '🦷 ' + (l?.nome || conv.nome || conv.fone), texto: comExame(l, oque), wa: conv.wa, tag: `wa-${st.wa}-pan-${st.pan}`, grupo: 'wa-' + st.wa }).catch(() => {});
  }
  return (d.manda || d.modelo) && !falha;
}
// Boas-vindas com botões. Quem já chegou perguntando recebe a resposta no lugar da pergunta dos botões
const livreDe = c => c.noite?.livre ? { livre: c.noite.livre, ...(c.noite.ligado ? { ligado: c.noite.ligado } : {}) } : {};
// As boas-vindas saem uma vez só: saudou marca, na própria conversa, que elas já estão saindo (duas mensagens dele quase juntas pediam duas)
const SAUDOU_MS = 120000;
async function boasVindas(st, conv, cfg, passo) {
  const lidas = new Set((conv.msgs || []).map(m => m.id));
  await boasVindasMandar(st, conv, cfg, passo);
  // Escreveu enquanto a saudação saía: ela não leu, e o webhook não respondeu porque a saudação já estava a caminho (noMeio)
  if (iaLigada(cfg)) await depoisOuAgora(async () => {
    await espera(3000); // o webhook dele pode ainda estar gravando
    const ck = `wa:conv:${st.wa}`, c = await ler(ck), m = (c?.msgs || []).filter(x => x.de === 'paciente' && x.tipo !== 'reaction').pop(), l = m?.noMeio && !lidas.has(m.id) && await ler(`lead:${st.leadId}`);
    if (!l || c.noite?.nova || !noiteAtende(c, l) || c.msgs.some(x => x.de === 'clinica' && x.resp?.id === m.id)) return; // na régua nova, ele só recebe a abertura
    const grupo = 'wa-' + st.wa, aviso = { titulo: l.nome || c.nome || c.fone, texto: previaMsg(m), wa: c.wa, tag: grupo + '-meio', grupo };
    await aResponder.run({ id: m.id }, () => iaAtender(ck, l.id, m.id, { regra: noiteDecidir(c, m), aviso, em: m.em }, noiteCfg(cfg, c), st.dia));
  });
}
async function boasVindasMandar(st, conv, cfg, passo) {
  let vez = false;
  const agora = Date.now();
  await atualizarConv(`wa:conv:${st.wa}`, c => { vez = st.depois ? !c.noite?.perfil?.dddOk : !(agora - (c.noite?.saudou || 0) < SAUDOU_MS); if (!vez) return false; c.noite = { vistos: [], ...(c.noite || {}), em: c.noite?.em || agora, saudou: agora }; c.vez = agora; if (st.depois) c.noite.perfil = { ...(c.noite.perfil || perfilNovo(st.wa)), dddOk: true }; });
  if (!vez) return;
  const n = noiteCfg(cfg, conv), base = { para: st.wa, leadId: st.leadId, passo, auto: true, ...(st.depois ? {} : { responder: '' }) }, inicio = noiteMensagem(n, 'inicio', [], st.dia);
  const perfil = !n.perfil ? null : st.depois ? { ...perfilNovo(st.wa), ...(conv.noite?.perfil || {}), q: 'pfimplante', dddOk: true } : perfilNovo(st.wa);
  // DDD de fora: antes de tudo, pergunta se consegue fazer em Brasília (Dr. Cádes, 27/12/2026). Quem responde que sim volta para cá (st.depois), sem a saudação
  if (perfil && !st.depois && dddFora(st.wa)) {
    const l = await ler(`lead:${st.leadId}`);
    if (l?.perfil?.ddd !== 'dfsim') {
      if (noiteAnuncioProtocolo(conv).length) perfil.implante = 'boca';
      perfil.q = 'pfddd';
      if (l) { l.perfil = { v: perfil.v, em: perfil.em }; hist(l, 'DDD de fora de Brasília e Goiânia: perguntou se consegue fazer aqui'); await gravar(`lead:${l.id}`, l, l.criadoEmMs); }
      const partes = perfilAbrir(n, perfil).partes;
      if (!/^55/.test(st.wa) && partes[0].texto) partes[0].texto = partes[0].texto.replace('DDD', 'número');
      await atualizarConv(`wa:conv:${st.wa}`, c => { c.noite = { ...livreDe(c), saudou: agora, em: c.noite?.em || agora, vistos: [...new Set([...(c.noite?.vistos || []), 'pfddd'])], perfil }; });
      return enviarPartes({ ...base, noite: 'pfddd' }, [...inicio.slice(0, -1), ...partes], 3);
    }
  }
  if (st.depois) { // o que ele perguntou antes da saudação ainda está sem resposta; o "sim" e o que já respondemos no meio não contam
    const nossas = conv.msgs.filter(m => m.de === 'clinica' && m.status !== 'failed'), de = nossas[0]?.em || 0, ate = nossas[nossas.length - 1]?.em || 0;
    conv = { ...conv, msgs: conv.msgs.filter(m => m.de !== 'paciente' || m.em <= de || m.em > ate && /\?|\b(quanto|valor|pre[cç]o)\b/i.test(m.texto || '')) };
  }
  // Mandou áudio antes da saudação: pede para escrever junto com ela
  const doLead = perfil && await ler(`lead:${st.leadId}`);
  if (doLead?.roteiro === 'nova') { // a régua nova (lib/roteiro-novo.js): a abertura com o botão Simular
    const novo = novaComecar(st.wa), q = novo.nova.q;
    doLead.perfil = { v: novo.perfil.v, em: novo.perfil.em, ...(doLead.perfil?.ddd ? { ddd: doLead.perfil.ddd } : {}) };
    await gravar(`lead:${doLead.id}`, doLead, doLead.criadoEmMs);
    await atualizarConv(`wa:conv:${st.wa}`, c => { c.noite = { ...livreDe(c), saudou: agora, em: c.noite?.em || agora, vistos: [...new Set([...(c.noite?.vistos || []), 'pfabre'])], ...novo }; });
    return enviarPartes({ ...base, noite: 'pfabre', vale: async () => (await ler(`wa:conv:${st.wa}`))?.noite?.nova?.q === q }, [...(st.depois ? [{ texto: n.mensagens.find(m => m.id === 'pfdddsim').texto }] : []), novaPergunta(n, novo.nova)], 2);
  }
  const ouviu = !st.depois && conv.msgs.some(m => m.de === 'paciente' && m.tipo === 'audio') ? [{ texto: 'Olá! ' + emPartes(n.mensagens.find(m => m.id === 'audio').texto)[0] }] : null;
  if (ouviu) await atualizarConv(`wa:conv:${st.wa}`, c => { c.noite.vistos = [...new Set([...(c.noite.vistos || []), 'audio'])]; });
  if (perfil && !perfil.implante && noiteAnuncioProtocolo(conv).length) perfil.implante = 'boca'; // veio do anúncio do protocolo: a pergunta sai do mesmo jeito, mas o preço que ele pedir antes é o do protocolo
  // Saudação e "o que você precisa?" primeiro, sempre: preço, entrada, boleto e o resto só depois. No meio delas só cabem o endereço e o dia de atendimento, se foi o que ele perguntou (Dr. Cádes, 29/12/2026)
  let id = noitePrimeira(conv);
  if (perfil && !['local', 'regiao', ...(n.proximoDia ? ['agenda', 'agendaoutro'] : [])].includes(id)) id = null;
  let resposta = id ? noiteMensagem(n, id, [], st.dia, { q: noiteQuantos(conv), c: noiteQuanto(conv).c }) : null, quanto = null;
  if (!id && !perfil && iaLigada(cfg) && noiteEscreveuAntes(conv).length) {
    const r = await iaResponder(conv, n, st.dia).catch(e => { console.error('ia', e.message); return null; });
    if (r?.partes && !r.pessoa) { id = r.id; resposta = r.partes; quanto = r; }
  }
  if (perfil) {
    const l = await ler(`lead:${st.leadId}`);
    if (l) { l.perfil = { v: perfil.v, em: perfil.em, ...(l.perfil?.ddd ? { ddd: l.perfil.ddd } : {}) }; await gravar(`lead:${l.id}`, l, l.criadoEmMs); }
    const x = { ...conv, noite: { ...(conv.noite || {}), perfil } }, r = resposta ? perfilResposta(n, x, id, resposta, st.dia) : perfilAbrir(n, perfil);
    let vistos = [];
    if (r) { resposta = r.partes; id = r.id; vistos = r.vistos || []; }
    await atualizarConv(`wa:conv:${st.wa}`, c => { c.noite = noiteGuardar({ ...livreDe(c), saudou: agora, em: c.noite?.em || Date.now(), vistos: [...new Set([...(c.noite?.vistos || []), ...vistos, id])], perfil }, id, quanto); });
    const q = perfil.q, vale = async () => (await ler(`wa:conv:${st.wa}`))?.noite?.perfil?.q === q; // já respondeu no meio: não pergunta de novo
    const abre = !st.depois && id === 'pfimplante' && resposta.length === 1 && resposta[0].interativo; // só a pergunta: vai junto com o cumprimento, em uma mensagem
    if (abre && !ouviu) abre.texto = 'Olá, tudo bem?\n\n' + abre.texto; // o cumprimento que ele pediu (Dr. Cádes, 29/12/2026)
    await enviarPartes({ ...base, noite: id, vale }, abre ? [...(ouviu || []), ...resposta] : [...(st.depois ? [{ texto: n.mensagens.find(m => m.id === 'pfdddsim').texto }] : ouviu || inicio.slice(0, -1)), ...resposta], st.depois ? 2 : 3);
    return anotarVagaNoLead(st.leadId, n, id);
  }
  if (!resposta) return enviarPartes(base, inicio);
  await atualizarConv(`wa:conv:${st.wa}`, c => { c.noite = noiteGuardar({ ...livreDe(c), saudou: agora, em: c.noite?.em || Date.now(), vistos: [...new Set([...(c.noite?.vistos || []), id])] }, id, quanto); });
  await enviarPartes({ ...base, noite: id }, [...inicio.slice(0, -1), ...resposta], 3);
  await anotarVagaNoLead(st.leadId, n, id);
}
// Recomeçou como lead novo depois de muito tempo: a régua do começo só olha o que veio desde então
const soRecomeco = conv => conv?.recomeco ? { ...conv, msgs: conv.msgs.filter(x => x.em >= conv.recomeco) } : conv;
async function autoLinha(row, cfg, a) {
  const st = parse(row.data), agora = Date.now();
  if (!st) return false;
  if (st.mao) return maoLinha(row, st, a, agora);
  if (st.volta) return voltaLinha(row, st, cfg, a, agora);
  if (st.pan) return panLinha(row, st, cfg, a, agora);
  if (st.desp) return despedidaLinha(row, st, cfg, agora);
  const apagar = () => supa(`/images?key=eq.${encodeURIComponent(row.key)}`, { method: 'DELETE' });
  const conv = soRecomeco(await ler(`wa:conv:${st.wa}`)), novinha = agora - (st.desde || 0) < 2 * 60000;
  if (!conv && novinha) return false; // o webhook grava esta linha antes da conversa e do lead: o agendador pode passar bem no meio
  const d = autoDecidir(st, conv, a, agora);
  if (d.fim) { await apagar(); return false; }
  if (d.espera) { await autoNaoRespondeu(row, st, conv, agora); return false; }
  const l = await ler(`lead:${st.leadId}`);
  if (!l && novinha) return false;
  if (!l || l.optout || l.voltou && d.passo > 0 || !['novo', 'sem_resposta', 'conversa', 'manual', 'contatar', 'negociacao', ...(d.pend ? ['qualificado', 'fora_perfil'] : [])].includes(l.etapa)) { await apagar(); return false; }
  // Reserva o passo antes de mandar: created_at serve de versão, então duas chamadas juntas não mandam duas vezes
  const reservou = await supa(`/images?key=eq.${encodeURIComponent(row.key)}&created_at=eq.${row.created_at}`, { method: 'PATCH', prefer: 'return=representation',
    body: JSON.stringify({ data: JSON.stringify({ ...st, passo: d.pend ? 1 : d.passo + 1, pend: false, tentou: agora }), created_at: Math.max(agora, Number(row.created_at) + 1) }) });
  if (!reservou || !reservou.length) return false;
  const f = filtroCfg(cfg), pergunta = st.filtro && (d.pend || d.passo === 0), noite = st.madrugada && d.passo === 0;
  if (d.pend) { await filtroMandar(conv, f, st.leadId); return true; }
  const p = pergunta ? { ...a.passos[0], titulo: 'Primeira pergunta do filtro' } : noite ? { ...a.passos[0], titulo: 'Boas-vindas com botões' } : a.passos[d.passo];
  let falha = '';
  try {
    if (pergunta) await filtroMandar(conv, f, st.leadId);
    else if (noite) await boasVindas(st, conv, cfg, p.id);
    else {
      const partes = autoPartes(conv.noite?.nova ? p.texto.replace('São só 2 perguntas rápidas', 'É rapidinho, só tocando nos botões') : p.texto, conv.nome, cfg, a);
      const comBotoes = (texto, botoes) => ({ interativo: { texto, botoes: botoes.map(t => ({ id: voltaId(t) || t, t })) } });
      if (p.botoes?.length) partes.push(comBotoes(partes.pop().texto, p.botoes));
      if (p.depois?.texto) partes.push(comBotoes(p.depois.texto, p.depois.botoes)); // o WhatsApp só aceita 3 botões por mensagem
      await enviarPartes({ para: st.wa, leadId: st.leadId, passo: p.id, auto: true }, partes);
    }
  } catch (e) { falha = e.message; }
  if (falha && pergunta) { // o filtro não começou: volta a ser um lead comum, com aviso
    await atualizarConv(`wa:conv:${st.wa}`, c => { if (c.filtro) c.filtro.st = 'erro'; }).catch(() => {});
    await avisarAparelhos({ titulo: '🆕 Novo lead: ' + (conv.nome || conv.fone), texto: 'A primeira pergunta não saiu. Responda pelo sistema.', wa: conv.wa, tag: 'wa-' + st.wa + '-filtro', grupo: 'wa-' + st.wa }).catch(() => {});
  }
  if (falha && noite) await avisarAparelhos({ titulo: '🆕 Novo lead: ' + (conv.nome || conv.fone), texto: 'As boas-vindas automáticas não saíram. Responda pelo sistema.', wa: conv.wa, tag: 'wa-' + st.wa + '-noite', grupo: 'wa-' + st.wa }).catch(() => {});
  const la = await ler(`lead:${st.leadId}`);
  if (la) {
    if (!falha && d.passo > 0 && (la.etapa === 'novo' || la.etapa === 'conversa')) setEtapa(la, 'sem_resposta', 'Etapa: Não respondeu');
    if (!falha && d.passo === 0) { if (!la.regua || la.regua.etapa !== la.etapa) la.regua = { etapa: la.etapa, enviados: {} }; la.regua.enviados[p.id] = new Date().toISOString(); }
    hist(la, falha ? `Mensagem automática não saiu (${p.titulo}): ${falha}` : `Mensagem automática enviada: ${p.titulo}`);
    await gravar(`lead:${la.id}`, la, la.criadoEmMs);
  }
  return !falha;
}
// "Novo contato" é só para quem ainda não recebeu nada: 1 minuto depois da primeira mensagem automática sem resposta,
// o lead vai para "Não respondeu" (se responder depois, o webhook passa para "Em conversa")
const SEM_RESPOSTA_MS = 60000;
async function autoNaoRespondeu(row, st, conv, agora) {
  if (st.nr) return;
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop();
  if (!ult || !ult.auto || agora - ult.em < SEM_RESPOSTA_MS || conv.msgs.some(m => m.de === 'paciente' && m.em > ult.em)) return;
  const marcou = await supa(`/images?key=eq.${encodeURIComponent(row.key)}&created_at=eq.${row.created_at}`, { method: 'PATCH', prefer: 'return=representation',
    body: JSON.stringify({ data: JSON.stringify({ ...st, nr: true }), created_at: Math.max(agora, Number(row.created_at) + 1) }) });
  if (!marcou || !marcou.length) return;
  const l = await ler(`lead:${st.leadId}`);
  if (!l || l.etapa !== 'novo') return;
  setEtapa(l, 'sem_resposta', 'Etapa: Não respondeu');
  await gravar(`lead:${l.id}`, l, l.criadoEmMs);
}
// Deixa um trabalho rodando depois de responder à Meta (waitUntil da Vercel). Sem isso, o agendador manda no minuto seguinte
function depoisDeResponder(tarefa) {
  const ctx = globalThis[Symbol.for('@vercel/request-context')]?.get?.();
  if (ctx?.waitUntil) ctx.waitUntil(tarefa().catch(e => console.error('depois', e.message)));
}

// Igual, mas sem o waitUntil da Vercel faz na hora: esta tarefa não pode se perder
// Aviso à Meta (lib/meta-evento.js), sempre depois de responder ao lead: se falhar, só fica anotado. A linha meta:evento:<clique>, criada antes de enviar, garante um aviso por clique
const META_EVENTO = AUTO_PADRAO.metaEvento || {};
async function metaAvisar(ficha) {
  if (!META_EVENTO.ligado || !META_EVENTO.conjunto || !ficha.pixCartaoEm || ficha.metaEvento) return;
  await depoisOuAgora(async () => {
    await espera(20000); // as mensagens dele saem primeiro
    const l = await ler(`lead:${ficha.id}`), ev = l && !l.metaEvento && metaEvento(l, await ler(`wa:conv:${digitos(l.wa)}`), WABA_ID, Date.now());
    if (!ev) return;
    const criou = await supa('/images', { method: 'POST', prefer: 'resolution=ignore-duplicates,return=representation', body: JSON.stringify({ key: ev.chave, data: JSON.stringify({ st: 'enviando', em: Date.now() }), created_at: Date.now() }) });
    if (!criou?.length) return;
    let st;
    for (let vez = 0; vez < 2; vez++) {
      if (vez) await espera(5000);
      try { const r = await graph(`/${META_EVENTO.conjunto}/events`, ev.corpo); st = { ok: r.events_received === 1, recebidos: r.events_received, rastreio: r.fbtrace_id || '' }; break; }
      catch (e) { st = { ok: false, erro: e.message.slice(0, 200) }; }
    }
    st.em = Date.now();
    await gravar(ev.chave, st, st.em);
    const agora = await ler(`lead:${l.id}`); // a ficha pode ter mudado enquanto a Meta respondia
    if (agora) { agora.metaEvento = st; await gravar(`lead:${l.id}`, agora, agora.criadoEmMs); }
  });
}
async function depoisOuAgora(tarefa) {
  if (globalThis[Symbol.for('@vercel/request-context')]?.get?.()?.waitUntil) depoisDeResponder(tarefa);
  else await tarefa().catch(e => console.error('depois', e.message));
}

// Atendimento automático com IA (lib/ia.js). Espera um pouco, porque o lead costuma escrever em várias mensagens: só a última
// responde, já lendo todas (12 segundos sem escrever, contados da mensagem dele). Se uma pessoa da clínica escrever nesse meio-tempo, não manda nada.
const IA_ESPERA = 12000, QUER_ATENDENTE = 'Quer falar com o doutor. O automático parou nesta conversa: responda pelo sistema.';
// Perguntou o nome ou o CRO do dentista (lib/identidade.js): nada é respondido, o automático desliga nesta conversa e o celular da clínica avisa.
// O aviso toca na hora, 24 horas por dia: só os lembretes ao lead não saem de madrugada (Dr. Cádes, 27/12/2026)
// 'sala': perguntou a sala, o andar ou o endereço completo, que ainda não estão nos textos (Dr. Cádes, 27/12/2026)
const PERGUNTOU = o => o === 'sala' ? 'Perguntou a sala, o andar ou o endereço completo. O automático parou nesta conversa: responda você' : `Perguntou o seu ${o || 'nome ou CRO'}. O automático parou nesta conversa: responda você`;
// Quer uma pessoa: o aviso do celular diz isso no título
// 'orcatendente': quer outra entrada no boleto, e uma pessoa faz o orçamento personalizado (Dr. Cádes, 26/12/2026). Nos dois casos o automático para
// 'naocompreende': ignora os botões e escreve muito, ou insiste no áudio: o sistema avisa que não compreendeu e passa para o atendente (Dr. Cádes, 29/12/2026)
// 'duvida': tocou em Falar com o doutor. Pedimos para escrever a dúvida, e quem responde é o doutor (Dr. Cádes, 31/12/2026)
const COM_ATENDENTE = ['falaratendente', 'orcatendente', 'naocompreende', 'duvida'], QUER_DOUTOR = 'Quer falar com o doutor. O automático parou nesta conversa: responda pelo sistema.';
// Já respondeu as perguntas e disse que tem o exame: não pedimos o arquivo, é a clínica que chama (Dr. Cádes, 28/12/2026)
const JA_TEM = 'Já tem o exame e espera o contato da clínica';
const querAtendente = (id, dito) => id === 'duvida' ? QUER_DOUTOR : id === 'orcatendente' ? `Quer outra entrada no boleto: "${String(dito || '').slice(0, 120)}". O automático parou nesta conversa: faça o orçamento personalizado.` : id === 'naocompreende' ? `O automático não conseguiu entender e parou. Fale com ele o quanto antes${dito ? `. Ele escreveu: "${String(dito).slice(0, 120)}"` : ': está mandando áudio'}` : QUER_ATENDENTE;
function chamarAtendente(aviso, l, texto = QUER_ATENDENTE) {
  Object.assign(aviso, { naTela: true, titulo: '🙋 Aguardando atendimento: ' + (l.nome || foneBonito(l.wa)), texto, mudo: false });
}
// O mesmo, fora do atendimento com botões: no fim do pedido da panorâmica e nas mensagens da régua
function passarAoDoutor(aviso, l, conv) {
  hist(l, QUER_DOUTOR); marcarAtendente(l); chamarAtendente(aviso, l, QUER_DOUTOR);
  conv.noite = { ...(conv.noite || {}), em: conv.noite?.em || Date.now(), vistos: conv.noite?.vistos || [], manual: Date.now() };
}
function identidadeNoLead(l, conv, o, dito) {
  hist(l, `Perguntou ${o === 'sala' ? 'a sala, o andar ou o endereço completo' : `o ${o || 'nome ou CRO'} do dentista`}: "${String(dito || '').slice(0, 200)}". Automático desligado nesta conversa`);
  if (o === 'sala') marcarAtendente(l); // fica em Aguardando atendimento até a clínica responder
  else if (!l.pid && !l.optout && ['novo', 'sem_resposta', 'conversa'].includes(l.etapa)) setEtapa(l, 'manual', 'Etapa: Conversa manual');
  const g = 'wa-' + digitos(conv.wa);
  return { titulo: (o === 'sala' ? '📍 ' : '🪪 ') + (l.nome || conv.nome || conv.fone), texto: PERGUNTOU(o), wa: conv.wa, tag: g + '-identidade', grupo: g };
}
const soOEndereco = n => [{ texto: emPartes(n.mensagens.find(x => x.id === 'local').texto)[0] }];
const semLembretes = async wa => { for (const k of [`auto:${wa}`, `auto:sumiu:${wa}`, `auto:volta:${wa}`, `auto:desp:${wa}`]) await supa(`/images?key=eq.${encodeURIComponent(k)}`, { method: 'DELETE' }).catch(e => console.error('automático', e.message)); };
// 'valorde', 'precoestranho' e 'valor' (os R$ 700 do anúncio) terminam com botões próprios, que levam à resposta: ficam como estão
const panFechar = (l, partes, id) => !['valorde', 'valor', 'valorunitario', 'precoestranho'].includes(id) && l?.etapa === 'pan_solicitada' && l.pan?.enviadoEm && partes?.length
  ? [...(partes.some(p => p.texto) ? partes.filter(p => p.texto) : partes.map(p => ({ texto: p.interativo?.texto })).filter(p => p.texto)), { interativo: { texto: 'Posso ajudar com mais alguma dúvida?', botoes: PAN_FIM } }] : partes;
// Régua nova: o que a resposta dele muda na ficha, na etapa e no aviso do celular (Dr. Cádes, 01/01/2027, 12h48)
function novaNoLead(x, l, conv, aviso, dito, quando, msg) {
  const linha = perfilNaFicha(l, x.grava || {}), nv = conv.noite.nova;
  aviso.mudo = true;
  if (linha) hist(l, linha);
  if (x.aviso) hist(l, 'Escreveu, mandou áudio ou foto em vez de tocar: saiu o aviso da sirene');
  if (x.partes.length) conv.noite.vistos = [...new Set([...(conv.noite.vistos || []), x.id])];
  if (x.preco) hist(l, `Viu o preço ${{ pix: 'no Pix', cartao: 'no cartão', boleto: 'no boleto' }[nv.r.pag]}`);
  if (x.quer) { const t = `Quer fazer: ${novaResumo(nv)}`; l.querFazer = quando; hist(l, t); marcarAtendente(l); chamarAtendente(aviso, l, t); aviso.titulo = '✅ Quer fazer: ' + (l.nome || foneBonito(l.wa)); }
  if (x.doutor) {
    const t = x.doutor + (nv.viu.length ? `. ${novaResumo(nv)}` : '');
    hist(l, t); marcarAtendente(l); chamarAtendente(aviso, l, t);
    conv.noite.manual = Date.now(); // daqui para a frente, só a clínica responde
  }
  if (x.arquivo && !nv.ruim) {
    hist(l, 'Mandou uma foto ou um arquivo depois do preço'); marcarAtendente(l); chamarAtendente(aviso, l, 'Mandou uma foto ou um arquivo. Veja se é o outro orçamento ou o exame');
  }
  // Bom lead que encerrou: não vai para Perdido nem para Arquivadas. Só as réguas continuam
  if (x.encerra) {
    hist(l, 'Viu o preço e encerrou o atendimento: o sistema agradeceu. Não vai para Perdido');
    if (['novo', 'conversa'].includes(l.etapa)) setEtapa(l, 'sem_resposta', 'Etapa: Não respondeu (recebeu o valor)');
    desligar(conv, quando);
  }
  // Não tem como pagar: Perdido, que já fica em Arquivadas
  if (x.ruim === 'nome') perderNomeSujo(l, 'não tem avalista, Pix nem cartão');
  if (x.ruim === 'entrada') aplicarDesfecho(l, { motivo: 'Sem a entrada mínima', porque: 'disse duas vezes que não consegue a entrada do boleto' });
}
// Respondeu ao convite para a ligação (lib/ligacao.js). l.ligar fica na ficha: quem põe na ordem é a aba Follow-up
function ligacaoNoLead(x, l, conv, aviso, quando) {
  aviso.mudo = true;
  if (!x.ligar) return; // tocou duas vezes
  const nv = conv.noite.nova, caso = nv ? novaResumo(nv) : '', nome = l.nome || foneBonito(l.wa);
  l.ligar = x.ligar;
  conv.noite.vistos = [...new Set([...(conv.noite.vistos || []), x.id])];
  if (x.ligar.quer === 'nao') { hist(l, 'Não quer contato agora: o sistema agradeceu. Não vai para Perdido nem recebe mensagem automática'); desligar(conv, quando); return; }
  if (x.ligar.quer === 'mensagem') { hist(l, 'Prefere falar por mensagem, sem ligação'); marcarAtendente(l); chamarAtendente(aviso, l, ['Prefere mensagem: escreva para ele', caso].filter(Boolean).join('. ')); aviso.titulo = '💬 Prefere mensagem: ' + nome; }
  else if (!x.ligar.periodo) { hist(l, 'Aceitou a ligação. Falta escolher o horário'); delete conv.noite.manual; return; }
  else { const t = `Aceitou a ligação: ${x.quando}`; hist(l, t); chamarAtendente(aviso, l, [`Ligar ${x.quando}`, caso].filter(Boolean).join('. ')); aviso.titulo = '📞 Aceitou a ligação: ' + nome; }
  if (!nv) conv.noite.manual = quando; // régua anterior: daqui para a frente, só a clínica responde
}
// "Compreendo{nome}!" → "Compreendo, Maria!"
const comNome = (partes, nome) => partes && partes.map(p => p.texto ? { ...p, texto: p.texto.replace(/\{nome\}/g, nome ? ', ' + nome : '') } : p);
async function iaAtender(ck, leadId, msgId, reserva, n, dia) {
  const valeAinda = conv => conv && !noiteAssumida(conv) && conv.msgs.filter(x => x.de === 'paciente' && x.tipo !== 'reaction').pop()?.id === msgId;
  await espera(Math.max(3000, (reserva.em || Date.now()) + IA_ESPERA - Date.now()));
  let conv = await ler(ck);
  if (!valeAinda(conv)) return;
  let r = null, demais = '';
  const noMotivo = conv.noite?.motivo && !conv.noite.motivo.m; // respondeu por que não tem interesse: tenta contornar uma vez
  const doAnuncio = noMotivo ? '' : noiteDoAnuncio(conv, conv.msgs.find(x => x.id === msgId)?.texto); // resposta certa, sem gastar IA
  if (doAnuncio) { r = { id: 'anuncio', partes: noiteMensagem(n, 'anuncio', conv.noite?.vistos || [], dia) }; if (doAnuncio === 'reclama') r.partes = [{ texto: 'Desculpe a confusão, vou explicar melhor' }, ...r.partes]; }
  else if (!noMotivo && !precoEstranho(conv, conv.msgs.find(x => x.id === msgId)?.texto) && (demais = noiteFalaDemais(conv)) && !(BASE_IA.lerRoteiro && demais === 'naocompreende')) { const id = demais; r = { id, partes: noiteMensagem(n, id, [], dia) }; }
  else try { r = noMotivo ? await iaContornar(conv, n, dia) : await iaResponder(conv, n, dia); } catch (e) { console.error('ia', e.message); }
  // Escreve muito: quem passa para o atendente é quem a IA também não entendeu (Dr. Cádes, 30/12/2026)
  if (demais === 'naocompreende' && r?.id !== demais && (!r || r.pessoa || /^n[aã]o (compreendi|entendi)/i.test(r.partes?.[0]?.texto || ''))) r = { id: demais, partes: noiteMensagem(n, demais, [], dia) };
  if (r?.identidade) {
    let vale = false;
    await atualizarConv(ck, c => { vale = valeAinda(c); if (!vale) return false; const { ligado, ...noite } = c.noite || {}; c.noite = { ...noite, manual: Date.now() }; });
    const l = vale && await ler(`lead:${leadId}`);
    if (!l) return;
    await semLembretes(digitos(conv.wa));
    const av = identidadeNoLead(l, conv, r.identidade === 'sala' ? 'sala' : '', conv.msgs.find(x => x.id === msgId)?.texto);
    await gravar(`lead:${l.id}`, l, l.criadoEmMs);
    await avisarTelas([digitos(conv.wa)]);
    await avisarAparelhos(av).catch(e => console.error('push', e.message));
    if (r.identidade === 'sala' && !jaTemEndereco(conv)) await enviarPartes({ para: conv.wa, leadId: l.id, auto: true, noite: 'local' }, soOEndereco(n)).catch(e => console.error('ia', e.message));
    return;
  }
  // Cinto de segurança: a pessoa recusou ou se despediu de um jeito que a regra não conhece e a resposta ia falar de preço. Vai a despedida (Dr. Cádes, 30/12/2026)
  if (!r?.desfecho && !noMotivo && pareceRecusa(conv.msgs.find(x => x.id === msgId)?.texto) && !FALA_DE_PRECO.test(semAcento(conv.msgs.find(x => x.id === msgId).texto).toLowerCase()) && (r?.partes || []).some(p => /R\$|parcel|boleto/i.test(p.texto || p.interativo?.texto || ''))) r = { id: 'semint', desfecho: { motivo: 'Não tem interesse' }, partes: noiteMensagem(n, 'semint', [], dia) };
  if (r?.desfecho) r.desfecho = comMotivo(conv, r.desfecho);
  if (r?.nada) { // não pede resposta, mas também não diz se quer continuar: daqui a pouco o sistema pergunta
    conv = await atualizarConv(ck, c => { if (!valeAinda(c)) return false; c.noite = { ...(c.noite || {}), nada: msgId }; });
    if (conv?.noite?.nada === msgId) await sumiuMarcar(conv, leadId).catch(e => console.error('sumiu', e.message));
    return;
  }
  if (r?.caro && faltaToque(conv)) r = { id: 'total', partes: [{ texto: '' }] }; // nenhum preço antes dos botões: a pergunta volta (perfilResposta)
  const caro = !r?.caro ? null : r.menor ? caroAbrirEntrada(n, sumiuNome(conv.nome), Date.now(), caroInicio(conv, n), r.menor) : caroAbrir(n, sumiuNome(conv.nome), Date.now(), caroInicio(conv, n, conv.msgs.find(x => x.id === msgId)), { varios: (noiteQuanto(conv).q || 1) > 1 });
  if (caro) { r.partes = caro.partes; r.id = caro.id; }
  if (r?.id === 'precoestranho') r.partes = comNome(r.partes, sumiuNome(conv.nome));
  let id = r ? r.id : reserva.regra, leu = null;
  const jaPediu = PLANO[id] && !!(await ler(`lead:${leadId}`))?.pan?.enviadoEm;
  let avisar = caro ? false : r ? !!r.pessoa || !noiteInforma(id) && id !== 'ia' : !id || !noiteInforma(id), partes = r ? r.partes : null, mandar = false, semExame = false;
  conv = await atualizarConv(ck, c => {
    mandar = valeAinda(c);
    if (!mandar) return false;
    const vistos = [...(c.noite?.vistos || [])], hoje = new Date().toISOString().slice(0, 10);
    const p = c.noite?.perfil, aberta = aLer(n, c);
    leu = null;
    if (r?.opcao) { // escreveu a resposta da pergunta do roteiro: segue como se tivesse tocado
      // O que ele escreve não vale como o toque: a pergunta volta, pedindo o botão (Dr. Cádes, 31/12/2026)
      leu = p?.q === 'pfsimular' || r.opcao === 'ja' ? perfilReceber(n, c, { tipo: 'interactive', botao: 'p|' + r.opcao, texto: '', em: Date.now() }, null, sumiuNome(c.nome)) : p ? perfilPedirToque(n, c, reserva.em || Date.now()) : null;
      if (leu?.passo) { id = leu.passo; avisar = false; partes = noiteMensagem(n, id, vistos, dia); }
      else {
        if (!leu?.partes?.length) { mandar = false; return false; }
        delete p.nc; delete p.rq;
        if (leu.id === 'pfsimulacao') perfilCotou(c.noite, reserva.em || Date.now());
        id = leu.id; avisar = !!leu.boca; partes = [...r.partes, ...leu.partes];
      }
    } else if (!r && reserva.insiste) { // a IA falhou: a repetição de antes
      id = reserva.insiste.passo || reserva.insiste.id; avisar = false;
      partes = reserva.insiste.passo ? noiteMensagem(n, id, vistos, dia) : reserva.insiste.partes;
    } else if (aberta && r?.id === 'ia' && /^n[aã]o (compreendi|entendi)/i.test(r.partes[0]?.texto || '')) { // pergunta uma vez o que ele quis dizer; na segunda, passa para uma pessoa
      p.nc = (p.nc || 0) + 1;
      if (p.nc > 1) { id = 'naocompreende'; partes = noiteMensagem(n, id, vistos, dia); } else partes = partes.filter(x => x.texto);
    } else if (r?.pessoa && vistos.includes('pessoa')) partes = null; // já dissemos que o doutor responde: não repete
    else if (!r) partes = id ? noiteMensagem(n, id, vistos, dia, noiteQuanto(c)) : null;
    if (id === 'inicio' && jaSaudamos(c)) { partes = null; id = null; } // as boas-vindas já saíram
    if (caro) c.noite = { ...(c.noite || {}), caro: caro.estado };
    const lido = !!leu || ['sotoque', 'naocompreende'].includes(id) || !r && !!reserva.insiste || aberta && p.nc && /^n[aã]o (compreendi|entendi)/i.test(r?.partes?.[0]?.texto || '');
    if (!r?.pessoa && !caro && !lido) partes = noiteMaisDeUm(n, c, id, noiteLembrarDados(n, c, id, partes));
    const aj = !lido && !r?.pessoa && !caro && !r?.desfecho && id !== 'contorno' && partes && perfilResposta(n, c, id, partes, dia);
    if (aj) { id = aj.id; partes = aj.partes; vistos.push(...aj.vistos); if (aj.boca) avisar = true; }
    if (aj && aberta && r) { // entendeu e respondeu ao assunto: a pergunta do roteiro volta em seguida, mas não em toda resposta
      delete p.nc; p.t = 0;
      const daPergunta = x => !!x.interativo && (x.interativo.botoes || x.interativo.lista?.itens || []).some(b => /^p\|/.test(b.id)), semEla = partes.filter(x => !daPergunta(x));
      if (p.rq === p.q && semEla.length && !semEla.some(x => /toque em uma das opções/i.test(x.texto || ''))) { partes = semEla; delete p.rq; } else p.rq = p.q;
    }
    const falta = !lido && !(r?.pessoa && aberta) && !aj && !caro && !r?.desfecho && id && id !== 'contorno' && !noMotivo && roteiroComPergunta(n, c, id, partes); // respondeu no meio de uma pergunta do roteiro: ela vai junto de novo
    if (falta) { id = falta.id; partes = falta.partes; vistos.push(...falta.vistos); }
    if (partesComPreco(partes) && id !== 'pfsimulacao' && faltaToque(c)) { const x = perfilResposta(n, c, 'total', partes, dia); if (x) { id = x.id; partes = x.partes; vistos.push(...x.vistos); } } // cinto de segurança: nenhum valor antes de ele tocar em todos os botões
    if (r?.muda) Object.assign(c.noite = { ...(c.noite || {}) }, r.muda);
    if (PLANO[id] && jaPediu) { partes = null; avisar = true; } // voltou ao automático já com o pedido da panorâmica: não pede de novo
    else if (PLANO[id]) { c.noite = { ...(c.noite || {}), plano: planoDepois(c.noite, id) }; const d = noiteDados(c); if (d?.nome && d.nascimento) partes = null; } // os dados já vieram: não pede de novo
    c.noite = noiteGuardar({ ...(c.noite || {}), em: c.noite?.em || Date.now(), vistos: [...new Set([...vistos, ...(id ? [id] : [])])] }, id, r);
    if (['naotenho', 'pedir'].includes(id) && c.noite.perfil && c.noite.perfil.exame !== 'sem') { c.noite.perfil = { ...c.noite.perfil, exame: 'sem' }; delete c.recebiEm; c.noite.vistos = c.noite.vistos.filter(x => x !== 'arquivo'); semExame = true; } // disse que não tem: corrige o que tínhamos entendido
    if (COM_ATENDENTE.includes(id)) c.noite.manual = Date.now(); // daqui para a frente, só a clínica responde (o botão da conversa fica vermelho)
    if (noMotivo && r?.motivo) c.noite.motivo = { ...c.noite.motivo, m: r.motivo };
    c.ia = { dia: hoje, n: (c.ia?.dia === hoje ? c.ia.n : 0) + 1 };
  });
  if (!mandar) return;
  if (r?.desfecho?.dia && partes) { // só promete o dia se a mensagem vai poder sair sozinha
    const em = retornoEm(r.desfecho.dia), a = autoCfg(await lerCfg().catch(() => null));
    if (a.retorno.pago || em < conv.ultimaRecebidaEm + DIA || em < (conv.gratisAte || 0) - 10 * 60000) partes = noiteMensagem(n, 'voltadia', [], dia).map(p => ({ texto: p.texto.replace('{diavolta}', r.desfecho.dia.slice(5).split('-').reverse().join('/')) }));
  }
  if (perfilPagamento(id)) { const l = await ler(`lead:${leadId}`); if (l) { const linha = perfilNaFicha(l, perfilPagamento(id)); if (linha) hist(l, linha); const sujo = !l.pid && marcarNomeSujo(l, conv); if (sujo) { hist(l, sujo); for (const x of marcarSinais(l, conv)) hist(l, x); } await gravar(`lead:${l.id}`, l, l.criadoEmMs); await metaAvisar(l); } }
  if (leu) { const l = await ler(`lead:${leadId}`); if (l) { const linha = perfilNaFicha(l, leu.grava || {}); if (linha) hist(l, `${linha} (escreveu)`); for (const x of marcarSinais(l, conv)) hist(l, x); await gravar(`lead:${l.id}`, l, l.criadoEmMs); if (leu.boca) reserva.aviso.texto = 'Quer implante na boca toda e respondeu as perguntas. Prepare a simulação.'; } }
  if (r?.hist) { const l = await ler(`lead:${leadId}`); if (l) { hist(l, r.hist); await gravar(`lead:${l.id}`, l, l.criadoEmMs); } }
  if (semExame) { const l = await ler(`lead:${leadId}`); if (l) { const linha = perfilNaFicha(l, { exame: 'sem' }); if (linha) hist(l, linha); await gravar(`lead:${l.id}`, l, l.criadoEmMs); } }
  if (caro && !noMotivo) { const l = await ler(`lead:${leadId}`); if (l) { hist(l, r.menor ? 'Quer uma entrada menor: o sistema pergunta a entrada e a parcela boas para ele' : 'Achou o orçamento caro: o sistema pergunta que condição ficaria boa'); await gravar(`lead:${l.id}`, l, l.criadoEmMs); } }
  if (mandar && COM_ATENDENTE.includes(id)) { const quer = querAtendente(id, conv.msgs.filter(x => x.de === 'paciente' && x.tipo !== 'reaction').pop()?.texto); reserva.aviso.texto = quer; const l = await ler(`lead:${leadId}`); if (l) { hist(l, quer); marcarAtendente(l); chamarAtendente(reserva.aviso, l, quer); await gravar(`lead:${l.id}`, l, l.criadoEmMs); } }
  if (mandar && id === 'tenho') { reserva.aviso.texto = JA_TEM; const l = await ler(`lead:${leadId}`); if (l) { hist(l, JA_TEM); marcarAtendente(l); chamarAtendente(reserva.aviso, l, JA_TEM); await gravar(`lead:${l.id}`, l, l.criadoEmMs); } avisar = true; }
  if (r?.desfecho || noMotivo) {
    const l = await ler(`lead:${leadId}`), dito = conv.msgs.filter(x => x.de === 'paciente').pop()?.texto;
    if (l && noMotivo) { hist(l, `Por que não tem interesse: "${String(dito).slice(0, 200)}"${r?.motivo ? ` (${r.motivo})` : ''}`); if (!r?.desfecho) await gravar(`lead:${l.id}`, l, l.criadoEmMs); }
    if (l && r?.desfecho && !l.pid && ['novo', 'sem_resposta', 'conversa', 'manual', 'contatar', 'negociacao', 'pan_solicitada'].includes(l.etapa)) { aplicarDesfecho(l, r.desfecho); await gravar(`lead:${l.id}`, l, l.criadoEmMs); }
  }
  // Já recebeu o pedido da panorâmica: depois da dúvida, volta ao fechamento no lugar dos botões de quem ainda vai agendar
  if (partes?.length && !r?.pessoa && !r?.desfecho && !caro && !noMotivo) {
    const l = await ler(`lead:${leadId}`);
    partes = panFechar(l, partes, id);
  }
  if (partes) {
    try { await esperarVez(ck); await enviarPartes({ para: conv.wa, leadId, auto: true, noite: id }, partes); await anotarVagaNoLead(leadId, n, id); }
    catch (e) { console.error('ia envio', e.message); avisar = true; reserva.aviso.texto = 'A resposta automática não saiu. Responda pelo sistema.'; }
  }
  if (PLANO[id]) await panAutomatico(ck, leadId, n, dia).catch(e => console.error('pan', e.message));
  if (avisar) await avisarAparelhos(reserva.aviso).catch(e => console.error('push', e.message));
}

// Imagem que veio quando o assunto é o exame. Parece raio-X ou tomografia, ou ficou a dúvida: segue como antes e o celular da clínica avisa.
// Com certeza é outra coisa: diz com educação e pede o exame. Recusa no máximo 2 vezes; depois quem responde é a clínica.
const IMAGENS = ['image/jpeg', 'image/png', 'image/webp'];
async function verImagem(midia, orcamento) {
  const info = await graph(`/${midia.id}`);
  if (Number(info.file_size) > 3.7e6) return null; // limite da IA
  const r = await fetch(info.url, { headers: { Authorization: `Bearer ${WA_TOKEN}` } });
  return r.ok ? iaImagem(Buffer.from(await r.arrayBuffer()).toString('base64'), midia.mime, orcamento) : null;
}
// Foto no lugar do outro orçamento: true quando com certeza não é um (Dr. Cádes, 01/01/2027, 17h35). Se a IA falhar ou demorar, vale como orçamento e o doutor confere
const naoEOrcamento = midia => Promise.race([verImagem(midia, true), espera(9000)]).then(x => ['outra', 'boca'].includes(x?.tipo), e => { console.error('ia imagem', e.message); return false; });
// Mandou várias fotos ou arquivos seguidos, e cada um chega numa chamada separada da Meta: só o primeiro recebe "Recebi!" (Dr. Cádes, 25/12/2026)
const jaRecebi = c => { if (c.recebiEm && Date.now() - c.recebiEm < 30 * 60000) return true; c.recebiEm = Date.now(); return false; };
async function fotoConferir(ck, leadId, foto, n, dia) {
  await espera(4000); // costuma mandar várias fotos seguidas
  let tipo = 'duvida';
  try { tipo = (await verImagem(foto.midia))?.tipo || 'duvida'; } catch (e) { console.error('ia imagem', e.message); }
  const recusa = ['boca', 'outra'].includes(tipo), textos = id => emPartes(n.mensagens.find(m => m.id === id).texto);
  let partes = null, noite = '', calado = false;
  const conv = await atualizarConv(ck, c => {
    partes = null; noite = ''; calado = false;
    const msg = c.msgs.find(x => x.id === foto.id), vez = c.noite?.fotos || 0;
    if (!msg) return false;
    if (recusa) msg.naoExame = true; else msg.exame = tipo;
    if (noiteAssumida(c)) return;
    const outras = c.msgs.filter(x => x !== msg && x.de === 'paciente' && x.midia && !x.naoExame && Math.abs(x.em - msg.em) < 120000 && (x.exame || x.em > msg.em)); // a foto certa veio junto, ou chegou outra depois
    if (!recusa) {
      if (!foto.pan && (foto.partes || !c.msgs.some(x => x.de === 'clinica' && x.noite === 'arquivo' && x.em > msg.em - 120000) && (c.noite?.fotos || 0) > 0)) {
        if (jaRecebi(c)) { calado = true; return; }
        partes = foto.partes || noiteMensagem(n, 'arquivo', [], dia); noite = foto.noite || 'arquivo';
      }
      return;
    }
    if (outras.length) { calado = true; return; }
    if (vez >= 2) return; // já pedimos duas vezes
    const id = tipo === 'boca' ? 'fotoboca' : 'naoexame', t = textos(id), p = c.noite?.perfil;
    c.noite = { ...(c.noite || {}), em: c.noite?.em || Date.now(), fotos: vez + 1, vistos: [...new Set([...(c.noite?.vistos || []).filter(x => x !== 'arquivo'), id])] };
    noite = id;
    if (foto.pan) partes = [...t.slice(0, -1), 'Pode me enviar outra foto, bem nítida, ou o arquivo do exame?'].map(texto => ({ texto }));
    else if (p && p.q !== 'fim' && p.q) { // no meio das perguntas iniciais: volta à do exame, ou repete a que está em aberto
      delete p.foto;
      if (foto.perguntou && ['pfnasc', 'pfcidade', 'pfsimular', 'pfprazo', 'pfdados'].includes(p.q)) { delete p.exame; p.q = 'pfexame'; }
      noite = p.q; partes = [...t.slice(0, -1).map(texto => ({ texto })), ...perfilAbrir(n, p).partes];
    } else partes = [...t.slice(0, -1).map(texto => ({ texto })), { interativo: { texto: t[t.length - 1], botoes: [{ id: 'n|tenho', t: 'Já tenho' }, { id: 'n|naotenho', t: 'Não tenho o exame' }] } }];
  });
  if (!conv) return;
  const l = await ler(`lead:${leadId}`);
  if (l) {
    if (recusa && foto.perguntou && !conv.noite?.perfil?.exame && l.perfil) delete l.perfil.exame;
    hist(l, 'Imagem recebida: ' + { exame: 'parece um raio-X ou tomografia', boca: 'foto dos dentes, não é o exame', outra: 'não parece raio-X nem tomografia', duvida: 'não deu para saber se é o exame' }[tipo]);
    const exame = tipo === 'exame' && marcarTemExame(l, conv, conv.msgs.find(x => x.id === foto.id));
    if (exame) hist(l, exame);
    for (const x of marcarSinais(l, conv)) hist(l, x);
    await gravar(`lead:${l.id}`, l, l.criadoEmMs);
  }
  let falhou = false;
  if (partes) try { await esperarVez(ck); await enviarPartes({ para: conv.wa, leadId, auto: true, noite }, partes); } catch (e) { falhou = true; console.error('foto', e.message); }
  if (calado || recusa && partes && !falhou && tipo === 'outra') return;
  await avisarAparelhos({ ...foto.aviso, mudo: false, texto: falhou ? 'Mandou uma imagem e a resposta automática não saiu.' : { exame: 'Mandou uma imagem que parece o raio-X ou a tomografia', boca: 'Mandou uma foto dos dentes. O sistema pediu o exame', outra: 'Mandou de novo uma imagem que não parece o exame. Responda pelo sistema', duvida: 'Mandou uma imagem. Confira se é o exame' }[tipo] }).catch(e => console.error('push', e.message));
}

// Paciente respondeu nome completo e/ou nascimento: grava na ficha do lead sem ninguém clicar. Se a conversa
// fala da panorâmica e os dois estão certos, marca o pedido como pronto (a tela mostra a faixa) e avisa no celular.
// Lê tudo de novo do banco: nome e data costumam chegar em duas mensagens ao mesmo tempo.
async function guardarDadosPaciente(ck, leadId, avisos) {
  const conv = await ler(ck), d = conv && dadosDaConversa(conv.msgs);
  const l = d && await ler(`lead:${leadId}`);
  if (!l || l.pid) return; // já é paciente: vale o cadastro
  // Nome lido errado antes ("Funciona sábado"): volta o do perfil do WhatsApp
  if (l.dadosLidos?.nome && !nomeServe(l.dadosLidos.nome)) {
    if (l.nome === l.dadosLidos.nome) { hist(l, `Nome lido errado da conversa (${l.nome}): voltou o do perfil`); l.nome = semAcento(conv.nome || '').toUpperCase(); }
    delete l.dadosLidos.nome;
    if (!d.nome && !d.nascimento) await gravar(`lead:${l.id}`, l, l.criadoEmMs);
  }
  if (!d.nome && !d.nascimento) return;
  const lido = l.dadosLidos || {}, novo = {};
  // Só o que mudou desde a última leitura: o que a clínica corrigir à mão não é desfeito
  if (d.nome && d.nome !== lido.nome) novo.nome = d.nome;
  if (d.nascimento && d.nascimento !== lido.nascimento) novo.nascimento = d.nascimento;
  if (!Object.keys(novo).length) return;
  const antes = l.nome;
  Object.assign(l, novo);
  l.dadosLidos = { ...lido, ...novo, em: Date.now() };
  const partes = [novo.nome && `nome ${novo.nome}${antes && antes !== novo.nome ? ` (antes: ${antes})` : ''}`, novo.nascimento && `nascimento ${novo.nascimento.split('-').reverse().join('/')}`].filter(Boolean);
  hist(l, `Lido da conversa: ${partes.join(' e ')}`);
  if (d.pan && l.dadosLidos.nome && l.dadosLidos.nascimento && !l.pan?.enviadoEm && !(conv.noite?.plano && noiteAtende(conv, l))) { // com o plano respondido, quem cuida é o panAutomatico
    l.panPronta = { em: Date.now() };
    const g = 'wa-' + digitos(conv.wa);
    avisos.push({ titulo: '🦷 Panorâmica pronta: ' + l.nome, texto: 'Nome e nascimento salvos. Toque para conferir e enviar o pedido.', wa: conv.wa, tag: g + '-pan', grupo: g });
  }
  await gravar(`lead:${l.id}`, l, l.criadoEmMs);
}

// Uma vez por hora: lead que tocou em "Não tenho" e mandou nome e nascimento, mas a ficha não foi preenchida na hora
async function relerDados(agora) {
  const K = 'config:releitura', hora = Math.floor(agora / 3600000);
  if (horaFeita[K] === hora) return;
  const row = (await supa(`/images?select=data,created_at&key=eq.${encodeURIComponent(K)}&limit=1`))?.[0];
  if (row) {
    if (parse(row.data)?.hora === hora) { horaFeita[K] = hora; return; }
    const reservou = await supa(`/images?key=eq.${encodeURIComponent(K)}&created_at=eq.${row.created_at}`, { method: 'PATCH', prefer: 'return=representation',
      body: JSON.stringify({ data: JSON.stringify({ hora }), created_at: Math.max(agora, Number(row.created_at) + 1) }) });
    if (!reservou || !reservou.length) return;
  } else await gravar(K, { hora });
  const avisos = [], nCfgAgora = noiteCfg(await lerCfg().catch(() => null));
  const olhar = (await lerPrefixo('lead:')).filter(x => x.wa && !x.pid && !(x.dadosLidos?.nome && x.dadosLidos?.nascimento) && agora - (x.ultimaMsgEm || 0) <= 3 * DIA);
  const vistasAgora = await lerVarias(olhar.map(x => `wa:conv:${digitos(x.wa)}`));
  for (const x of olhar) {
    try {
      const ck = `wa:conv:${digitos(x.wa)}`, conv = parse(vistasAgora.get(ck) ?? null);
      if (conv?.noite?.vistos?.includes('naotenho')) { await guardarDadosPaciente(ck, x.id, avisos); await panAutomatico(ck, x.id, nCfgAgora, horaBrasilia(agora) >= 6); }
    } catch (e) { console.error('reler', x.id, e.message); }
  }
  for (const a of avisos) await avisarAparelhos(a).catch(e => console.error('push', e.message));
}

async function receber(value) {
  const contatos = value.contacts || [];
  const avisos = [];
  const cfg = await lerCfg().catch(() => null);
  const f = filtroCfg(cfg), aCfg = autoCfg(cfg);
  let leads = null, autoNovo = false, autoEspera = 0, saudar = null;
  const iaTarefas = [];
  for (const m of value.messages || []) {
    const wa = m.from;
    if (await bloqueio.descartar(wa)) continue; // contato bloqueado (lib/bloqueio.js)
    const nomePerfil = contatos.find(c => c.wa_id === wa)?.profile?.name || '';
    const quando = Number(m.timestamp) * 1000 || Date.now();
    const r = resumoMsg(m);
    // Conversa
    const ck = `wa:conv:${digitos(wa)}`;
    const conv = (await ler(ck)) || { wa, fone: foneBonito(wa), nome: nomePerfil, msgs: [], criadoEm: Date.now() };
    if (conv.msgs.some(x => x.id === m.id)) continue; // a Meta às vezes reenvia
    const nLida = conv.noite?.nova?.n || 0, qLida = conv.noite?.perfil?.q; // a pergunta que estava em aberto quando esta mensagem foi lida (gravarConvComMsg)
    conv.nome = nomePerfil || conv.nome;
    // Última vez que os dois lados conversaram (o que o sistema mandou sozinho não conta)
    const conversaram = Math.max(0, ...conv.msgs.filter(x => x.de === 'paciente' || !x.auto && x.status !== 'failed').map(x => x.em || 0));
    const cit = m.type === 'reaction' ? null : citacao(conv, m.context?.id); // paciente respondeu a uma mensagem específica
    conv.msgs.push({ id: m.id, de: 'paciente', em: quando, tipo: m.type, ...r, ...(cit ? { resp: cit } : {}), ...(m.referral ? { anuncio: { titulo: m.referral.headline || '', id: m.referral.source_id || '', url: m.referral.source_url || '' } } : {}) });
    const nCfg = noiteCfg(cfg, conv);
    if (conv.msgs.length > MAX_MSGS) conv.msgs = conv.msgs.slice(-MAX_MSGS);
    conv.ultimaEm = quando; conv.ultimaRecebidaEm = quando;
    conv.naoLidas = (conv.naoLidas || 0) + 1;
    marcarLidasAte(conv, quando);
    // Como o WhatsApp: uma notificação para cada mensagem, com o nome do lead no título
    const aviso = { titulo: conv.nome || foneBonito(wa), texto: previaMsg(conv.msgs[conv.msgs.length - 1] || {}), wa: conv.wa || wa, tag: 'wa-' + digitos(wa) + '-' + String(m.id).slice(-12), grupo: 'wa-' + digitos(wa) };
    avisos.push(aviso);
    // Conversa aberta pelo "Nova conversa" sem funil: só guarda a mensagem, não cria lead
    if (conv.semFunil && !conv.leadId) { await gravarConvComMsg(ck, conv, m.id, quando); continue; }
    // Lead no funil
    let filtroManda = false, recusou = false, dispensa = '', saiu = false, tchau = false, votos = '', avisaCortesia = false, voltou = false, fora = false;
    const encerrada = religar(conv); // ele tinha encerrado: a trava volta antes de gravar, se continuar em Perdido
    // Madrugada: usa o mesmo agendador das mensagens automáticas, então só vale com elas ligadas
    const naHora = noiteNaHora(nCfg, horaBrasilia(Date.now()));
    const madrugada = nCfg.ligado && aCfg.ativo && naHora;
    // Botão "Atendimento automático" ligado: vale a qualquer hora, para todos os que nenhuma pessoa da clínica atendeu
    const botaoAuto = nCfg.agoraEm > 0 && aCfg.ativo;
    let noiteId = null, perfil = null;
    if (!leads) leads = await leadsDoFone(wa); // as mensagens de uma chamada podem ser de números diferentes
    else if (!leads.some(x => mesmoFone(x.fone, wa))) leads.push(...await leadsDoFone(wa));
    let l = leads.find(x => mesmoFone(x.fone, wa));
    let leadNovo = !l;
    // Perdido (fora do perfil também aparece como Perdido): o automático fica ligado nos arquivados. O que o doutor desligou ou escreveu antes do Perdido não conta mais; o que fez depois, conta
    const arquivado = !!l && ['perdido', 'fora_perfil'].includes(l.etapa), dePerdido = l?.voltou ? { ...l.voltou } : arquivado ? { motivo: l.motivoPerda || '' } : null, etapaDesde = l?.etapaEm;
    const comDoutor = !!l && l.etapa === 'perdido' && conv.msgs.some(x => x.de === 'clinica' && !x.auto && x.status !== 'failed' && x.em > l.etapaEm && quando - x.em < DIA);
    if (l?.etapa === 'perdido' && conv.noite?.manual && conv.noite.manual <= l.etapaEm) delete conv.noite.manual;
    if (!l) {
      const agora = Date.now();
      const origem = origemDoLead(cfg, m, r.texto);
      l = { id: 'ld_' + uid(), nome: semAcento(nomePerfil).toUpperCase(), fone: foneBonito(wa), wa, origem, indicadoPor: '', primeiraMsg: r.texto,
        etapa: null, etapaEm: agora, criadoEm: new Date(agora).toISOString(), criadoEmMs: agora, notas: '', hist: [], marcos: {} };
      if (m.referral) l.anuncio = { titulo: m.referral.headline || '', id: m.referral.source_id || '', tipo: m.referral.source_type || '', url: m.referral.source_url || '', ctwaClid: m.referral.ctwa_clid || '' };
      aviso.titulo = '🆕 Novo lead: ' + (nomePerfil || foneBonito(wa));
      aviso.som = 'caixa'; // caixa registradora só na primeira mensagem do lead (Dr. Cádes, 27/12/2026)
      hist(l, `Lead criado pelo WhatsApp${m.referral ? ' · anúncio' + (m.referral.headline ? ': ' + m.referral.headline : '') : ''}`);
      setEtapa(l, 'novo', 'Etapa: Novo contato');
      leads.push(l);
    } else {
      if (!l.wa) l.wa = wa;
      if (conv.filtro && m.type !== 'reaction') filtroManda = filtroReceber(conv, l, conv.msgs[conv.msgs.length - 1], aviso, f);
      const noFiltro = conv.filtro && ['andamento', 'separado', 'qualificado'].includes(conv.filtro.st);
      fora = semPerfil(conv, l) && !(conv.noite?.nova?.ruim && ['n|pgpix', 'n|pgcartao', 'n|avalista', 'n|semrestricao'].includes(r.botao)); // na régua nova, tocou numa forma que dá para pagar: volta a ser atendido
      // "Por enquanto não. Obrigado": uma despedida curta e mais nada (recusaDita, em lib/retorno.js). Vale para as nossas mensagens de retorno, mesmo se a clínica assumiu a conversa, e para o atendimento automático
      { const dita = conv.msgs.find(x => x.id === m.id); saiu = querSair(dita) && !encerrouPesquisa(conv, dita) && !(conv.noite?.nova?.viu?.length && !conv.noite.nova.ruim && (!dita.botao && /encerr/i.test(dita.texto || '') || dita.botao === 'n|fimja')) && !(!dita.botao && l.pan?.enviadoEm && !l.pan.feito); } // quem já recebeu o pedido da panorâmica e escreve "encerrar" só não tem mais dúvidas: continua esperando o exame
      const jaAgradecemos = conv.msgs.filter(x => x.de === 'clinica' && x.status !== 'failed').pop()?.noite === 'pesqfim' && agradeceu(conv, conv.msgs.find(x => x.id === m.id)); // encerrou depois do orçamento, nós agradecemos e ele disse "obrigado"
      if (jaAgradecemos) dispensa = 'calado';
      // "Feliz Ano Novo" e outras cortesias: responde no mesmo tom, uma vez, ou fica em silêncio. A etapa não muda (lib/cortesia.js; Dr. Cádes, 31/12/2026)
      const dela = conv.msgs.find(x => x.id === m.id), gentil = !(conv.noite?.nova?.ruim && dela && !soCortesia(dela) && !soCortes(conv, dela.texto || '')) && !saiu && !fora && aCfg.ativo && !conv.filtro && !l.pid && !l.optout && !conv.noite?.manual ? cortesia(conv.msgs.filter(x => x !== dela && x.status !== 'failed' && x.tipo !== 'reaction'), dela, l.etapa === 'perdido') : null;
      if (encerrada && l.etapa !== 'perdido') desligar(conv, encerrada); // encerrou depois de "Só pesquisando", ou o doutor mudou a etapa: o automático só volta pelo botão
      if (gentil) {
        dispensa = 'calado'; votos = gentil.votos || '';
        if (gentil.avisa) { avisaCortesia = true; hist(l, 'Escreveu depois de encerrar, sem pedir nada: o sistema não respondeu'); }
        if (votos) hist(l, 'Mandou votos: o sistema respondeu no mesmo tom');
      }
      if (l.etapa === 'perdido' && /^\s*(n[aã]o|nn?)( quero| precisa| obrigad[oa])*( mais)?[\s.!]*$/i.test(r.texto || '') && !r.botao) dispensa = 'calado'; // um "não" depois da despedida: não voltou a conversar
      if (!dispensa && !saiu && !fora && aCfg.ativo && !conv.filtro && !l.pid && !l.optout) {
        const dita = conv.msgs.find(x => x.id === m.id), antes = conv.msgs.filter(x => x !== dita && x.status !== 'failed' && x.tipo !== 'reaction'), nossa = antes.filter(x => x.de === 'clinica').pop();
        const como = recusaDita(conv, dita), doRetorno = !!nossa?.auto && !nossa.noite && !!nossa.passo;
        if (como && (doRetorno || (madrugada || botaoAuto || conv.noite?.ligado) && (noiteAtende(conv, l) || l.etapa === 'perdido' && !noiteAssumida(conv)))) {
          const dele = antes.slice(antes.indexOf(nossa) + 1).filter(x => x.de === 'paciente');
          dispensa = nossa.passo === 'recusa' || NOSSAS.includes(nossa.noite) || dele.some(x => recusaDita(conv, x) || querSair(x)) ? 'calado' : como; // já nos despedimos: não repete
        }
      }
      if (saiu) {
        const noFunil = AINDA_NO_FUNIL.includes(l.etapa) || l.etapa === 'perdido';
        const dita = conv.msgs.find(x => x.id === m.id), antes = conv.msgs.filter(x => x !== dita && x.status !== 'failed' && x.tipo !== 'reaction'), i = antes.map(x => x.de).lastIndexOf('clinica');
        // Agradece uma vez só: tocou de novo, ou já tínhamos nos despedido, fica em silêncio. Quem já é paciente ou agendou é com a clínica
        tchau = noFunil && aCfg.ativo && !l.pid && !l.optout && antes[i]?.passo !== 'recusa' && !antes.slice(i + 1).some(querSair) && (!!dita.botao || !noiteAssumida(conv));
        await sairDeVez(conv, l, dita);
        dispensa = 'calado'; filtroManda = false; aviso.mudo = noFunil; // quem já agendou: a clínica fica sabendo
      } else if (fora) {
        const dito = semAcento(String(r.texto || '')).toLowerCase();
        aviso.mudo = !MUDOU_CONDICAO.test(dito) || /\bnao\b/.test(dito);
        if (!aviso.mudo) aviso.texto = `Tinha restrição e não tinha avalista. Agora escreveu: ${String(r.texto).slice(0, 200)}`;
      } else if (dispensa) {
        aviso.mudo = !avisaCortesia;
        if (dispensa === 'fim') desligar(conv, quando);
        if (dispensa === 'fim' && ['novo', 'sem_resposta', 'conversa', 'manual', 'atendente', 'contatar', 'negociacao', 'proposta', 'qualificado', 'pan_solicitada'].includes(l.etapa)) {
          l.motivoPerda = 'Não tem interesse';
          setEtapa(l, 'perdido', `Perdido: escreveu "${String(r.texto).slice(0, 200)}". Conversa arquivada`);
          l.arquivadoEm = l.etapaEm;
        }
      } else if (r.botao === 'modelo|nao' && ['novo', 'sem_resposta', 'conversa', 'manual', 'atendente', 'contatar', 'negociacao', 'proposta', 'qualificado', 'pan_solicitada', 'perdido'].includes(l.etapa)) { // tocou em "Não, obrigado"
        l.motivoPerda = 'Não tem interesse';
        setEtapa(l, 'perdido', `Perdido: tocou em "${r.texto}". Conversa arquivada`);
        l.arquivadoEm = l.etapaEm;
        aviso.mudo = true;
      } else if (l.etapa === 'perdido' && (l.desfecho || l.arquivadoEm && l.motivoPerda === 'Não tem interesse' || l.motivoPerda === NOME_SUJO) && soCortesia(conv.msgs.find(x => x.id === m.id) || {})) aviso.mudo = true;
      else if (l.etapa === 'perdido' && soCortesia(conv.msgs.find(x => x.id === m.id) || {})) aviso.mudo = true; // "ok", "obrigado", figurinha: não voltou a conversar
      else if (l.etapa === 'perdido') {
        delete l.desfecho;
        const antiga = conv.msgs.some(x => x.de === 'clinica');
        const noExame = antiga && l.pan?.enviadoEm && !l.pan.feito; // foi para Perdido no fim da régua 4: volta para o pedido do exame
        setEtapa(l, !antiga ? 'novo' : noExame ? 'pan_solicitada' : conv.noite?.manual || comDoutor ? 'manual' : 'conversa', 'Voltou a chamar no WhatsApp');
        if (noExame && !conv.filtro && !conv.noite?.manual && !comDoutor) conv.noite = { vistos: [], ...(conv.noite || {}), em: conv.noite?.em || quando, livre: quando - 1 }; // o automático responde também a quem está com o pedido do exame
        // Perdido que volta não recebe as boas-vindas: o sistema continua a conversa, mesmo que antes uma pessoa atendesse
        if (antiga && !noExame && !conv.filtro && !conv.noite?.manual && !comDoutor && !l.pid && !l.optout) {
          voltou = true;
          const { motivo, nada, plano, convite, ...noite } = conv.noite || {};
          const respondeMotivo = conv.msgs.filter(x => x.de === 'clinica').pop()?.noite === 'motivo' && !cumprimentou(r.texto); // demorou, mas é a resposta do que pesou na decisão
          conv.noite = { ...noite, ...(respondeMotivo && motivo ? { motivo } : {}), em: noite.em || quando, livre: quando - 1, voltou: { em: quando, motivo: l.motivoPerda || '' }, vistos: (noite.vistos || []).filter(x => !['pessoa', 'dados', 'falta', 'motivo', 'contorno'].includes(x)) };
          perfilFechar(conv.noite.perfil);
          aviso.titulo = '↩️ Voltou a chamar: ' + (l.nome || conv.nome || foneBonito(wa));
        }
      }
      else if (l.etapa === 'sem_resposta' || l.etapa === 'contatar' && !soGentil(conv.msgs.find(x => x.id === m.id) || {}) || (!noFiltro && l.etapa === 'novo')) setEtapa(l, l.orcEnviadoEm && l.etapa === 'contatar' ? 'negociacao' : noiteAssumida(conv) ? 'manual' : 'conversa', 'Respondeu no WhatsApp'); // quem já tem orçamento volta para a negociação
      // Voltou a falar antes do dia combinado. O dia marcado pelo doutor (tarefa) continua: só ele cancela, e na hora a tarefa confere a conversa
      if (l.retorno && !l.retorno.sempre && (!l.retorno.tarefa || /^pan\d{10}/.test(l.retorno.tarefa)) && !votos && !soGentil(conv.msgs.find(x => x.id === m.id) || {})) delete l.retorno;
      if (!l.nome && nomePerfil) l.nome = semAcento(nomePerfil).toUpperCase();
      // Já tinha ficha, mas nunca foi atendido nesta conversa (ela foi apagada, ou ficou sem resposta): começa do zero, como um contato novo
      // Muito tempo sem conversar (recomecar, em dias, no regua-auto.json; 0 desliga): também, guardando o histórico. Perdido que volta fica de fora, acima
      const nunca = !conv.noite && !conv.msgs.some(x => x.de === 'clinica'), faz = quando - conversaram;
      if (aCfg.ativo && (madrugada || botaoAuto) && !dispensa && !conv.filtro && !conv.noite?.manual && !voltou && !l.pid && !l.optout && ['novo', 'sem_resposta', 'conversa', 'manual', 'contatar', 'negociacao'].includes(l.etapa) && (nunca || conversaram && aCfg.recomecar > 0 && faz > aCfg.recomecar * DIA)) {
        leadNovo = true;
        if (!nunca) conv.recomeco = quando;
        aviso.titulo = '🆕 Voltou a chamar: ' + (l.nome || conv.nome || foneBonito(wa));
        hist(l, 'Atendimento automático começou de novo, como contato novo');
        if (l.etapa === 'manual') setEtapa(l, 'conversa', 'Etapa: Em conversa');
      }
    }
    const identidade = m.type === 'text' && !fora && !(novaAberta(conv.noite?.nova) && !noiteAssumida(conv)) ? perguntouIdentidade(r.texto) || (perguntouSala(conv, r.texto) ? 'sala' : '') : '';
    // Perguntou a sala sem ter recebido o endereço: o endereço sai, e depois o automático para
    const soEndereco = identidade === 'sala' && !jaTemEndereco(conv) && aCfg.ativo && !noiteAssumida(conv) && !l.pid && !l.optout && (madrugada || botaoAuto || !!conv.noite?.ligado);
    if (identidade) {
      const { ligado, ...noite } = conv.noite || {};
      conv.noite = { vistos: [], ...noite, em: noite.em || quando, manual: quando };
      delete conv.filtro; leadNovo = false; voltou = false; filtroManda = false;
      const av = identidadeNoLead(l, conv, identidade, r.texto);
      Object.assign(aviso, av, { mudo: false });
      await semLembretes(digitos(wa));
    }
    if (leadNovo) {
      // De madrugada: com a.noturno a primeira resposta sai às 6h; sem ele, a linha começa no passo 1 e espera a clínica escrever
      const a = aCfg, agora = Date.now();
      if (a.ativo) {
        const naJanela = autoNaJanela(a, agora);
        const robo = madrugada || botaoAuto;
        const filtro = !robo && f.ativo && (naJanela || f.noturno);
        if (filtro) { conv.filtro = { st: 'andamento', em: agora }; l.filtro = { st: 'andamento', r: [] }; if (naJanela) aviso.mudo = true; }
        if (robo) { conv.noite = { em: agora, vistos: [], espera: true, ...(conv.recomeco ? { livre: conv.recomeco - 1 } : {}) }; } // o aviso de lead novo toca 24 horas (Dr. Cádes, 28/12/2026)
        autoNovo = autoNovo || naJanela || robo;
        await gravar(`auto:${digitos(wa)}`, { wa: digitos(wa), leadId: l.id, passo: naJanela || robo || filtro || a.noturno ? 0 : 1, desde: agora, noite: !naJanela && !robo, ...(robo ? { madrugada: true, dia: !naHora } : {}), ...(filtro ? { filtro: true } : {}) }).catch(e => console.error('auto', e.message));
        if (naJanela || robo) autoEspera = Number(a.passos[0].min) * 60000;
        if (robo) saudar = { ck, desde: agora };
        if (robo && nCfg.perfil && !l.roteiro) {
          l.roteiro = await proximoRoteiro(wa, a.roteiro).catch(e => { console.error('roteiro', e.message); return 'anterior'; });
          hist(l, l.roteiro === 'nova' ? 'Atendimento pela régua nova' : 'Atendimento pela régua anterior');
        }
      }
    }
    // "SAIR"/"PARAR" (política de privacidade): a régua para de mandar mensagens para este lead
    const cmd = semAcento(String(r.texto || '')).trim().toUpperCase().replace(/[^A-Z ]/g, '').trim();
    if (['SAIR', 'PARAR', 'STOP', 'CANCELAR MENSAGENS'].includes(cmd) && !l.optout) { l.optout = new Date().toISOString(); hist(l, 'Pediu para não receber mais mensagens (régua parada)'); }
    // Atendimento da madrugada: responde na hora a quem nenhuma pessoa atendeu ainda. Depois das 6h só o toque num botão
    // que já foi mandado ainda recebe a resposta, até a clínica escrever
    const recebida = conv.msgs.find(x => x.id === m.id), deLembrete = sumiuAjudaResposta(conv, recebida) || doutorDito(conv, recebida) || (encerrouPesquisa(conv, recebida) ? 'n|pesqfim' : '') || pesquisaDita(conv, recebida) || (tocouDoutor(recebida) && aCfg.ativo && noiteAtende(conv, l) ? 'n|duvida' : ''), msgNova = panEncerra(conv, recebida) ? { ...recebida, botao: 'n|fimpan' } : deLembrete ? { ...recebida, botao: deLembrete } : recebida, toque = /^[np]\|/.test(msgNova?.botao || '');
    const manual = !!conv.noite?.manual, peloBotao = botaoAuto || !!conv.noite?.ligado && aCfg.ativo; // quem uma pessoa já atende fica de fora em noiteAtende
    const volta = !dispensa && !manual && aCfg.ativo && aCfg.volta && !leadNovo && !conv.filtro && !l.optout && ['novo', 'sem_resposta', 'conversa', 'manual', 'contatar', 'negociacao'].includes(l.etapa) ? voltaEscolha(conv, msgNova) : null;
    if (volta) hist(l, `Prefere conversar ${PERIODOS[volta].nome}: o sistema volta a chamar nesse período`);
    // Recebeu o pedido da panorâmica e respondeu que dia vai fazer, ou se já fez. O celular só toca quando já fez
    const noFim = panFechou(conv.msgs.filter(x => x.de === 'clinica' && x.status !== 'failed').pop()), tocouFim = ['pan|duvida', 'pan|tchau'].includes(msgNova.botao);
    const daRegua = l.pan?.enviadoEm && (/^pan\|(feito|naofiz)$/.test(msgNova.botao || '') || !msgNova.botao && panPerguntou(conv)); // régua 4: vale também se a clínica assumiu a conversa ou mudou a etapa
    let pan = !dispensa && aCfg.ativo && !leadNovo && !l.optout && (daRegua || (!manual || tocouFim) && l.etapa === 'pan_solicitada') ? panEscolha(conv, msgNova, panVagaDe(l, nCfg), Date.now()) : null;
    if (pan?.duvida && !iaLigada(cfg)) pan = null;
    if (pan?.duvida) aviso.mudo = true; // a IA lê depois de gravar (panLerComIA)
    else if (pan) { aviso.texto = panAnotar(l, pan); aviso.mudo = !pan.feito && !(pan.pergunta && manual); }
    // Perguntamos se ainda tem dúvida: a que ele escrever é o automático que responde, mesmo se o pedido saiu pela mão da clínica
    if (!manual && !l.pid && !l.optout && l.etapa === 'pan_solicitada' && (pan?.pergunta || !pan && msgNova.tipo === 'text' && (noFim && !soCortesia(msgNova) || recebeuPedido(conv.msgs.filter(x => x.de === 'clinica' && x.status !== 'failed').pop()) && (noiteValorExame(conv, msgNova.texto) || noiteQual(conv, msgNova.texto) === 'fenelonplano')))) conv.noite = { vistos: [], ...(conv.noite || {}), em: conv.noite?.em || quando, livre: quando - 1 };
    if (pan?.pergunta) passarAoDoutor(aviso, l, conv);
    // Respondeu ao convite para um dia certo (lib/convite.js)
    const disse = !dispensa && aCfg.ativo && !leadNovo && !pan && noiteAtende(conv, l) ? conviteResposta(conv, msgNova) : null;
    const convite = disse ? conviteSeguir(conv.noite.convite, disse, l.nome || conv.nome) : null;
    if (convite) {
      const d = conv.noite.convite.d;
      if (convite.reserva) l.reserva = { ...convite.reserva, em: quando };
      if (convite.d) conv.noite.convite = { d: convite.d, ...(convite.outro ? { outro: convite.outro } : {}), em: quando }; else delete conv.noite.convite;
      const txt = disse === 'denovo' ? 'Tocou em "Quero agendar": o sistema repetiu o convite' : convite.reserva ? `Consegue vir ${panDia(d)}, pela manhã. Falta a panorâmica` : `Não consegue vir ${panDia(d)}${convite.d ? `: o sistema ofereceu ${panDia(convite.d)}` : '. Combine outra data'}`;
      hist(l, txt); aviso.texto = txt; aviso.mudo = !!convite.d;
    }
    // Achou caro, ou está respondendo às perguntas da contraproposta (lib/caro.js)
    let caro = null, perguntouExame = false;
    // Já disse que tem restrição e que não tem cartão nem avalista: nada de outras perguntas, só a despedida
    const naNova = !!conv.noite?.nova?.q; // régua nova (lib/roteiro-novo.js): nenhuma regra da anterior entra no meio
    const acabou = !naNova && !saiu && !convite && !pan && !volta && aCfg.ativo && !leadNovo && !conv.filtro && (madrugada || peloBotao || toque) && noiteAtende(conv, l) && semSaidaAgora(conv, msgNova);
    // Já escolheu como pagar e tocou em Encerrar: só a despedida, e daqui a 24 horas a pergunta (lib/despedida.js)
    const despede = !naNova && !saiu && !acabou && !convite && !pan && !volta && aCfg.ativo && !leadNovo && !conv.filtro && (madrugada || peloBotao || toque) && noiteAtende(conv, l) && despediu(conv, msgNova) && caroEscolha(conv, msgNova) !== 'caroencerrar';
    if (dispensa && dispensa !== 'calado') { recusou = true; hist(l, dispensa === 'duvida' ? 'Disse que não tem mais dúvidas: o sistema se despediu' : `Não quer agora: "${String(r.texto).slice(0, 200)}". O sistema se despediu`); if (dispensa !== 'duvida') await semLembretes(digitos(wa)); }
    const naoAgora = msgNova.botao === 'seguir|nao' && aCfg.ativo; // "Agora não" numa mensagem de follow-up (lib/seguir.js): só agradece
    if (naoAgora) { recusou = true; hist(l, 'Tocou em "Agora não"'); }
    const quieto = !!dispensa || naoAgora || agradeceu(conv, msgNova) && !noiteAssumida(conv); // agradeceu a despedida: não manda mais nada
    // Ignora os botões e só escreve: o aviso da sirene e, em seguida, a pergunta que ficou sem resposta (lib/botoes.js)
    if (msgNova.botao && conv.noite?.toq) delete conv.noite.toq;
    const daLigacao = !saiu && !fora && !quieto && !identidade && aCfg.ativo && !leadNovo && !conv.filtro && !l.optout && !l.pid ? ligacaoReceber(nCfg, conv, msgNova, quando, sumiuNome(l.dadosLidos?.nome || conv.nome)) : null; // convite depois do preço, nas duas réguas
    const nova = daLigacao || (naNova && !saiu && !fora && !quieto && !convite && !pan && !volta && !identidade && aCfg.ativo && !leadNovo && !conv.filtro && (madrugada || peloBotao || toque) && (noiteAtende(conv, l) || l.etapa === 'atendente' && !l.optout && !l.pid && !noiteAssumida(conv)) ? novaReceber(nCfg, conv, msgNova, quando) : null);
    if (nova?.primeiro) nova.partes = comAbertura(nCfg, nova.partes, sumiuNome(l.dadosLidos?.nome || conv.nome));
    const naConversa = !nova && !saiu && !voltou && !acabou && !despede && !quieto && !convite && !pan && !volta && !identidade && aCfg.ativo && !leadNovo && !conv.filtro && !!conv.noite && !(conv.noite.motivo && !conv.noite.motivo.m) && !conv.noite.plano && l.etapa !== 'pan_solicitada' && (madrugada || peloBotao || toque) && noiteAtende(conv, l);
    const fotoErrada = naConversa && IMAGENS.includes(msgNova.midia?.mime) && iaLigada(cfg) && (conv.noite.orcNao || 0) < 2 && !faltaToque(conv) && !!caroSeguir(conv, msgNova, nCfg)?.estado?.foto && await naoEOrcamento(msgNova.midia);
    if (fotoErrada) { conv.noite.orcNao = (conv.noite.orcNao || 0) + 1; hist(l, 'Mandou uma imagem que não é um orçamento: o sistema avisou e repetiu os botões'); }
    const continuou = naConversa && querContinuar(conv, msgNova), semTocar = fotoErrada ? 'foto' : naConversa && !continuou && escreveuSemTocar(conv, msgNova) ? vezDoToque(conv, quando) : null;
    if (continuou) delete conv.noite.toq;
    const retoma = continuou || ['sotoque', 'foto'].includes(semTocar) ? continuarAtendimento(nCfg, conv, msgNova, !naHora, continuou ? undefined : fotoErrada ? 'naoorcamento' : 'nvaviso') : null;
    if (semTocar && !fotoErrada) hist(l, semTocar === 'naocompreende' ? 'Terceira mensagem sem tocar nos botões: passou para o doutor' : 'Escreveu, mandou áudio ou foto em vez de tocar: saiu o aviso da sirene');
    const rot = nova ? null : continuou || semTocar !== null ? { muda: {}, ...(retoma ? { id: retoma.id, partes: retoma.partes } : semTocar ? { passo: semTocar } : { partes: [] }) } : !acabou && !despede && !quieto && !convite && !pan && !volta && !(conv.noite?.motivo && !conv.noite.motivo.m) && aCfg.ativo && !leadNovo && !conv.filtro && (madrugada || peloBotao || toque) && noiteAtende(conv, l) ? roteiroReceber(nCfg, conv, msgNova) : null;
    if (rot) {
      conv.noite = rot.noite || { ...conv.noite, ...rot.muda };
      if (rot.hist) hist(l, rot.hist);
      if (rot.atendente) { hist(l, rot.atendente); marcarAtendente(l); conv.noite.manual = Date.now(); }
    }
    // Não é uma resposta clara: em vez de repetir a pergunta, a IA lê o que ele escreveu (Dr. Cádes, 30/12/2026). Se ela falhar, sai a repetição
    const lerIsto = BASE_IA.lerRoteiro && (madrugada || peloBotao) && iaLigada(cfg) && iaAtende(conv, msgNova, true);
    let insiste = null;
    if (rot?.insiste && lerIsto) { insiste = { id: rot.id, partes: rot.partes, passo: rot.passo }; rot.partes = rot.passo = null; }
    const pronto = !!(rot?.partes || rot?.passo), travado = msgNova.tipo === 'text' && !msgNova.botao && perfilTravado(conv) && !foraDoRoteiro(msgNova.texto);
    // Entrada no Pix e o restante no cartão ou no boleto: a conta é do sistema, sem a IA
    const podeCaro = !nova && !faltaToque(conv) && msgNova.botao !== 'n|pesqfim' && !pronto && !travado && !acabou && !despede && !quieto && !convite && !pan && !volta && aCfg.ativo && !leadNovo && !conv.filtro && (madrugada || peloBotao) && noiteAtende(conv, l);
    const maisVezes = podeCaro ? caroMaisVezes(conv, msgNova, nCfg, sumiuNome(l.dadosLidos?.nome || conv.nome), quando) : null; // protocolo em 24 vezes
    const lida = podeCaro && !maisVezes ? entradaParcelada(conv, msgNova, nCfg) : null, ent = lida?.id ? lida : null;
    if (ent) {
      conv.noite = { ...conv.noite, ec: ent.ec, ...(ent.ec.b ? { e: ent.ec.e, k: ent.ec.k, b: ent.ec.k } : {}) };
      if (conv.noite.motivo && !conv.noite.motivo.m) conv.noite.motivo = { ...conv.noite.motivo, m: 'Preço' };
      if (conv.noite.caro && ['entcartao', 'entboletonome', 'entboletook'].includes(ent.id)) conv.noite.caro = { ...conv.noite.caro, fim: ent.ec.b ? 'boleto' : 'cartao' }; // as perguntas da negociação não continuam
      hist(l, `Quer dar entrada: "${String(r.texto).slice(0, 200)}"`);
    }
    const semCartao = msgNova.botao === 'n|entboleto' && conv.noite?.ec; // o restante é no boleto: vale a entrada que ele já disse
    if (semCartao) conv.noite = { ...conv.noite, e: semCartao.e || 0, k: semCartao.k || 0 };
    if (podeCaro && !ent) {
      const escolha = caroEscolha(conv, msgNova);
      const inicio = caroInicio(conv, nCfg, msgNova), varios = { varios: (noiteQuanto(conv).q || 1) > 1, ...(msgNova.botao === 'n|pesqfoto' ? { pesq: true } : {}) }, nomeDele = sumiuNome(l.dadosLidos?.nome || conv.nome), jaVe = conv.noite?.caro, menor = escolha ? null : lida?.menor || caroEntrada(conv, msgNova, nCfg);
      if (escolha && !(msgNova.botao === 'n|contraprop' && quando - jaVe?.em > 60000) && (jaVe?.p === escolha || escolha === 'caro' && ['caropartes', 'caropartesnome'].includes(jaVe?.p)) && !jaVe.fim) caro = { estado: conv.noite.caro, id: escolha, partes: [] }; // tocou duas vezes
      else caro = maisVezes || (escolha ? caroAbrir(nCfg, nomeDele, quando, escolha === 'caro' ? inicio : escolha, varios) : menor ? caroAbrirEntrada(nCfg, nomeDele, quando, inicio, menor) : caroAchou(conv, msgNova, nCfg) ? caroAbrir(nCfg, nomeDele, quando, inicio, varios) : caroSeguir(conv, msgNova, nCfg));
      if (caro && jaVe?.mais) caro.estado.mais = true; // as entradas maiores também
      if (caro && jaVe?.partes) caro.estado.partes = true; // a oferta em duas etapas sai uma vez só
      if (caro) {
        const c = caro.estado, abriu = !!caro.partes.length && (maisVezes ? /^caromaisvezes/.test(c.p) : escolha || menor ? true : ['caro', 'caropartes', 'caropartesnome'].includes(c.p) && !conv.noite?.caro);
        conv.noite = { ...(conv.noite || {}), em: conv.noite?.em || quando, vistos: [...new Set([...(conv.noite?.vistos || []), caro.id])], caro: c, ...(caro.ec ? { ec: caro.ec, e: caro.ec.e, k: caro.ec.k, b: caro.ec.k } : {}), ...(abriu && conv.noite?.motivo && !conv.noite.motivo.m ? { motivo: { ...conv.noite.motivo, m: 'Preço' } } : {}) };
        aviso.mudo = true;
        if (maisVezes && c.vezes) hist(l, `Protocolo em ${c.vezes} vezes: "${String(r.texto).slice(0, 200)}"`);
        else if (abriu) hist(l, c.pesq ? 'Está só pesquisando e quer enviar o outro orçamento: o sistema pediu a foto' : msgNova.botao === 'n|contraprop' ? 'Quer fazer uma contraproposta: o sistema pergunta se tem outro orçamento e que condição ficaria boa' : menor && c.p !== 'caropartesnome' ? `Quer uma entrada menor: "${String(r.texto).slice(0, 200)}"` : c.p === 'caroencerrar' ? 'Tocou em Encerrar depois do preço: o sistema agradeceu e pergunta amanhã se analisou o orçamento' : c.p === 'caropartesnome' ? 'Tem restrição no nome, não tem avalista e não consegue pagar tudo no Pix' : c.p === 'carovalores' ? 'Já tem outro orçamento: o sistema pergunta os valores' : c.p === 'caroforma' ? 'Parou por causa da forma de pagamento: o sistema pergunta qual ficaria melhor' : `Achou o orçamento caro: "${String(r.texto).slice(0, 200)}"`);
        if (c.cartao2 && c.cartao2 !== jaVe?.cartao2) hist(l, `Perguntou da 2ª etapa no cartão: ${c.cartao2}`);
        if (c.plano && c.plano !== jaVe?.plano) {
          hist(l, c.fim === 'aceitou' ? `Aceitou no boleto: ${c.plano}` : `Escolheu fazer a 1ª etapa ${c.plano}`);
          perfilNaFicha(l, perfilPagamento(c.fim === 'aceitou' ? 'pgboleto' : caro.id) || {});
          if (c.fim === 'aceitou') l.contraproposta = { ...(l.contraproposta || {}), texto: c.plano + ' (aceitou)', forma: true, em: quando };
        }
        if (caro.partes.length && c.p !== jaVe?.p && ['caropartes', 'caropartesnome', 'caropartes2'].includes(c.p)) hist(l, c.p !== 'caropartes2' ? 'Ofereceu fazer o protocolo em duas etapas' : `Quis saber das duas etapas: ${nCfg.valores.protPartes?.parte1} e ${nCfg.valores.protPartes?.parte2}, no Pix`);
        if (['carofim', 'caroveja'].includes(c.p) && !abriu) l.contraproposta = { ...(l.contraproposta || {}), texto: caroPedido(c), forma: !!c.forma, em: quando };
        if (caro.ec) { l.contraproposta = { ...(l.contraproposta || {}), texto: caroPedido(c), forma: true, em: quando }; hist(l, `Recebeu o orçamento com a condição que pediu: ${caroPedido(c)}`); }
        if (c.p === 'carofim' && caro.id === 'carofim') hist(l, 'Condição que ficaria boa para ele: ' + caroPedido(c));
        if (caro.veja) {
          const av = caroAviso(l, conv, c, nCfg);
          hist(l, 'Quer que o doutor veja a condição. ' + caroOpcoes(nCfg, noiteQuanto(conv), c));
          setEtapa(l, 'proposta', 'Etapa: Proposta'); // espera o doutor: fora da IA e dos lembretes
          Object.assign(aviso, av, { mudo: false });
        }
        // Encerrou depois do orçamento, sem reclamar do preço: não vai para Perdido, espera a mensagem de 24 horas (Dr. Cádes, 27/12/2026). Ela sai uma vez só
        const espera24 = (escolheuPagar(conv) || !conv.noite.vistos.includes('analisou')) && c.p === 'caroencerrar' && (escolha || caro.encerra);
        if (espera24 && !conv.noite.vistos.includes('analisou')) await despedidaMarcar(conv, l, quando);
        if (caro.nomeSujo) perderNomeSujo(l, 'não quis fazer em duas etapas no Pix');
        else if (caro.encerra && espera24) hist(l, 'Encerrou o atendimento: o sistema se despediu');
        else if (caro.encerra && c.p === 'caroencerrar') aplicarDesfecho(l, { motivo: 'Não tem interesse', porque: 'recebeu o preço e preferiu encerrar, sem dizer o motivo' });
        else if (caro.encerra) aplicarDesfecho(l, { motivo: 'Preço', porque: c.forma ? 'a forma de pagamento não serviu e preferiu encerrar' : 'achou o orçamento caro e preferiu encerrar' });
      }
    }
    if (acabou) { noiteId = 'encerrar'; voltou = false; }
    else if (despede) { noiteId = 'despedida'; voltou = false; aviso.mudo = true; }
    else if (quieto) aviso.mudo = true;
    else if (daLigacao) ligacaoNoLead(daLigacao, l, conv, aviso, quando);
    else if (nova) novaNoLead(nova, l, conv, aviso, r.texto, quando, msgNova);
    else if (pronto) {
      aviso.mudo = true;
      if (rot.partes) { perfil = { id: rot.id, grava: rot.grava || {}, partes: rot.partes }; const linha = perfilNaFicha(l, perfil.grava); if (linha) hist(l, linha); }
      else noiteId = rot.passo;
      if (rot.atendente) chamarAtendente(aviso, l, rot.atendente);
    } else if (!caro && !convite && !pan && !volta && aCfg.ativo && !leadNovo && !conv.filtro && (madrugada || peloBotao || toque) && noiteAtende(conv, l)) {
      perguntouExame = conv.noite?.perfil?.q === 'pfexame';
      // Perguntas iniciais (lib/perfil.js): se é a resposta de uma delas, guarda na ficha e manda a próxima
      const continua = !ent && msgNova.botao === 'n|orcamento' && /^continuar/i.test(msgNova.texto || '') ? continuarOrcamento(nCfg, conv) : null;
      perfil = ent ? null : continua || perfilReceber(nCfg, conv, msgNova, msgNova.tipo === 'text' ? noiteEntender(msgNova.texto) : null, sumiuNome(l.dadosLidos?.nome || conv.nome));
      if (perfil?.grava.quantos > 1) conv.noite.q = Number(perfil.grava.quantos); // vale para as próximas perguntas de preço
      if (['um', 'boca'].includes(perfil?.grava.implante)) delete conv.noite.q;
      if (perfil?.id === 'pfsimulacao' && perfil.partes?.[0]?.interativo) perfil.partes = comAbertura(nCfg, perfil.partes, sumiuNome(l.dadosLidos?.nome || conv.nome));
      if (perfil?.id === 'pfsimulacao') perfilCotou(conv.noite, quando); // primeiro orçamento: vale o que ele tocou
      if (perfil?.grava?.quantos && !l.perfil?.implante && conv.noite?.perfil?.implante) perfil.grava.implante = conv.noite.perfil.implante; // dois toques ao mesmo tempo: a ficha tinha perdido esta resposta
      const linha = perfil && perfilNaFicha(l, perfil.grava);
      if (linha) hist(l, linha);
      if (perfil?.partes?.length && /^n\|pesq(sim|nao)$/.test(msgNova.botao || '')) hist(l, `Está só pesquisando e ${msgNova.botao === 'n|pesqsim' ? 'já' : 'ainda não'} fez outro orçamento. O sistema mandou o nosso`);
      if (perfil?.ddd === 'dfnao') aplicarDesfecho(l, { motivo: 'Distância / localização', porque: 'DDD de fora, não consegue fazer em Brasília' });
      if (perfil?.passo) noiteId = perfil.passo;
      else if (perfil?.partes) {
        aviso.mudo = true;
        if (perfil.boca) { aviso.mudo = false; aviso.texto = (l.perfil?.quantos > 1 ? `Quer ${l.perfil.quantos} implantes` : 'Quer implante na boca toda') + ' e respondeu as perguntas. Prepare a simulação.'; }
      } else noiteId = ent ? ent.id : msgNova.tipo === 'text' && !msgNova.botao && noiteDoAnuncio(conv, msgNova.texto) ? 'anuncio' : noiteDecidir(conv, msgNova);
      if ((madrugada || peloBotao) && noiteId && noiteInforma(noiteId)) aviso.mudo = true;
    }
    if (perfil?.insiste && lerIsto) { insiste = { id: perfil.id, partes: perfil.partes, passo: perfil.passo }; perfil = null; noiteId = null; }
    let noiteMsg = null, iaReserva = null, foto = null;
    // Escreveu com as próprias palavras: a IA responde depois de gravar tudo; se ela falhar, sai a resposta das regras
    if (!nova && !acabou && !despede && !quieto && !caro && !convite && !pan && !perfil?.partes && !perfil?.passo && !volta && aCfg.ativo && !leadNovo && !conv.filtro && (madrugada || peloBotao) && noiteAtende(conv, l) && iaLigada(cfg) && !ent && !pronto && (insiste || iaAtende(conv, msgNova) || !noiteId && perguntaNoMeio(conv, msgNova) && iaAtende(conv, msgNova, true))) {
      iaReserva = { insiste, regra: noiteId, aviso: { ...aviso, mudo: false }, em: quando };
      noiteId = null; aviso.mudo = true;
    }
    // Perdido que voltou: só cumprimentou, ou escreveu algo que nem a IA nem as regras respondem
    let saudacao = null;
    if (voltou && !nova && !caro && !convite && !pan && !volta && aCfg.ativo && (madrugada || peloBotao) && noiteAtende(conv, l)) {
      const oi = m.type === 'text' && cumprimentou(r.texto);
      if (oi || !iaReserva && !noiteId && !perfil?.partes) {
        const nome = sumiuNome(l.dadosLidos?.nome || conv.nome);
        saudacao = emPartes(nCfg.mensagens.find(x => x.id === 'voltou').texto.replace('{cumprimento}', (oi ? oi.texto : 'Oi') + (nome ? ', ' + nome : '')).replace('Tudo bem?', oi?.perguntou ? 'Tudo bem sim, obrigado' : 'Tudo bem?')).map(texto => ({ texto }));
        iaReserva = null; noiteId = null; perfil = null;
      }
      aviso.mudo = false;
      aviso.texto = `${aviso.texto || 'Mandou mensagem'} (estava em Perdido, o atendimento automático está respondendo)`;
    }
    if (iaReserva && conv.noite?.motivo && !conv.noite.motivo.m) iaReserva.regra = null;
    if (soEndereco) { // só o endereço, sem botões: daqui em diante quem responde é uma pessoa
      noiteId = 'local'; noiteMsg = soOEndereco(nCfg);
      conv.noite.vistos = [...new Set([...conv.noite.vistos, 'local'])];
    } else if (nova) { noiteMsg = nova.partes.length ? nova.partes : null; noiteId = nova.id; }
    else if (despede) {
      noiteMsg = conv.noite.desp && quando - conv.noite.desp.em < 15000 ? null : despedidaPartes(nCfg, sumiuNome(l.dadosLidos?.nome || conv.nome)); // tocou duas vezes
      hist(l, 'Já tinha escolhido a forma de pagamento e encerrou o atendimento: o sistema se despediu');
      if (!conv.noite.vistos.includes('analisou')) await despedidaMarcar(conv, l, quando); // a mensagem de 24 horas sai uma vez só
      conv.noite = { ...conv.noite, desp: { em: quando }, vistos: [...new Set([...conv.noite.vistos, 'despedida'])] };
    } else if (caro) { noiteMsg = caro.partes.length ? caro.partes : null; noiteId = caro.id; }
    else if (saudacao) { noiteMsg = saudacao; noiteId = 'voltou'; }
    else if (perfil?.partes?.length) {
      noiteMsg = perfil.partes; noiteId = perfil.id;
      conv.noite.vistos = [...new Set([...(conv.noite.vistos || []), perfil.id])];
    } else if (noiteId) {
      let vistos = conv.noite?.vistos || [];
      noiteMsg = noiteMensagem(nCfg, noiteId, vistos, !naHora, noiteQuanto(conv));
      noiteMsg = noiteMaisDeUm(nCfg, conv, noiteId, noiteLembrarDados(nCfg, conv, noiteId, noiteMsg));
      if (noiteId === 'precoestranho') noiteMsg = comNome(noiteMsg, sumiuNome(l.dadosLidos?.nome || conv.nome));
      if (['raiovalor', 'fenelonplano'].includes(noiteId) || msgNova.botao === 'n|valorimplante' || msgNova.tipo === 'text' && !msgNova.botao && noiteValorExame(conv, msgNova.texto) === 'valor') noiteMsg = panFechar(l, noiteMsg, noiteId);
      const fecho = comMotivo(conv, desfechoDe(noiteId)), aj = !fecho && !pronto && noiteId !== 'sotoque' && (perfilResposta(nCfg, conv, noiteId, noiteMsg, !naHora) || roteiroComPergunta(nCfg, conv, noiteId, noiteMsg));
      if (aj) { noiteId = aj.id; noiteMsg = aj.partes; vistos = [...vistos, ...aj.vistos]; if (aj.boca) { aviso.mudo = false; aviso.texto = 'Perguntou o valor da boca toda. Prepare a simulação.'; } }
      const pagou = perfilPagamento(noiteId), linhaPag = pagou && perfilNaFicha(l, pagou);
      if (linhaPag && !toque) hist(l, linhaPag);
      if (['pgpix', 'pgposso'].includes(noiteId)) { aviso.mudo = false; aviso.texto = noiteId === 'pgpix' ? 'Escolheu pagar à vista no Pix' : 'Sem avalista, mas disse que pode pagar'; }
      if (noiteId === 'outradata') { hist(l, `Quer outra data para a consulta: "${String(r.texto).slice(0, 200)}". Agendamento manual`); aviso.mudo = false; aviso.texto = 'Quer outra data para a consulta. Faça o agendamento manual.'; }
      if (COM_ATENDENTE.includes(noiteId)) { const quer = querAtendente(noiteId, semCartao ? `R$ ${semCartao.e}${semCartao.k ? ` e o restante em ${semCartao.k} vezes` : ''}` : r.texto); hist(l, quer); marcarAtendente(l); chamarAtendente(aviso, l, quer); }
      if (noiteId === 'tenho') { hist(l, JA_TEM); marcarAtendente(l); chamarAtendente(aviso, l, JA_TEM); }
      if (noiteId === 'boleto') conv.noite = { ...(conv.noite || {}), b: conv.noite?.k || 0 };
      conv.noite = { ...(conv.noite || {}), em: conv.noite?.em || Date.now(), vistos: [...new Set([...vistos, noiteId, ...(noiteId === 'agendarpedido' ? ['naotenho'] : []), ...(msgNova.botao === 'n|semrestricao' ? ['semrestricao'] : [])])] };
      if (COM_ATENDENTE.includes(noiteId)) conv.noite.manual = Date.now(); // daqui para a frente, só a clínica responde
      if (noiteId === 'comecar' || (aj && aj.vistos.includes('comecar'))) marcarPartes(l, conv, nCfg);
      if (toque) hist(l, `Atendimento automático: tocou em "${r.texto}"`);
      anotarVaga(l, nCfg, noiteId);
      if (fecho) { aplicarDesfecho(l, fecho); aviso.mudo = true; }
      if (noiteId === 'pesqfim') { // recebeu o orçamento, está só pesquisando e encerrou: agradece, fica na etapa de quem recebeu o valor e o automático para. Só a régua continua (Dr. Cádes, 31/12/2026)
        hist(l, 'Recebeu o orçamento, está só pesquisando e encerrou: o sistema agradeceu. Só a régua continua');
        if (['novo', 'conversa'].includes(l.etapa)) setEtapa(l, 'sem_resposta', 'Etapa: Não respondeu (recebeu o valor)');
        desligar(conv, quando); aviso.mudo = true;
        await semLembretes(digitos(wa));
      }
      if (noiteId === 'fimpan') { hist(l, 'Não quis o pedido da panorâmica agora e encerrou'); noiteMsg = comNome(noiteMsg, sumiuNome(l.dadosLidos?.nome || conv.nome)); aviso.mudo = true; }
      if (noiteId === 'encerrar') { perderNomeSujo(l, acabou ? 'disse que tem restrição, não tem cartão e não tem avalista' : 'não pode pagar no Pix nem no cartão de terceiros'); aviso.mudo = true; }
      if (PLANO[noiteId]) {
        conv.noite.plano = planoDepois(conv.noite, noiteId);
        const d = noiteDados(conv);
        if (l.pan?.enviadoEm) { noiteMsg = [{ texto: FALA_PESSOA }]; aviso.mudo = false; aviso.texto = 'Já tinha recebido o pedido da panorâmica e quer agendar de novo.'; }
        else if (d?.nome && d.nascimento) noiteMsg = null; // os dados já vieram: o pedido sai logo abaixo
      }
    }
    if (m.type === 'text' && !leadNovo && !nova && !noiteMsg && !iaReserva && conv.noite && !conv.msgs.some(x => x.de === 'clinica' && x.status !== 'failed')) recebida.noMeio = true; // ver boasVindas
    // Pedimos o exame e veio uma imagem: antes de responder "Recebi!", vê se parece raio-X ou tomografia (fotoConferir)
    if (!nova && semTocar === null && !caro && !convite && !leadNovo && !conv.filtro && aCfg.ativo && iaLigada(cfg) && IMAGENS.includes(msgNova.midia?.mime) && !l.optout && !l.pid && !noiteAssumida(conv)
      && (l.etapa === 'pan_solicitada' || (madrugada || peloBotao) && noiteAtende(conv, l) && (perguntouExame || ['pan', 'tomo'].includes(conv.noite?.perfil?.exame) || (conv.noite?.vistos || []).some(x => ['proximos', 'comecar', 'tenho', 'naotenho', 'naoexame', 'fotoboca'].includes(x))))) {
      foto = { id: m.id, midia: msgNova.midia, partes: noiteMsg, noite: noiteId, perguntou: perguntouExame, pan: l.etapa === 'pan_solicitada', aviso: { ...aviso } };
      noiteMsg = null; aviso.mudo = true;
    }
    // Uma pessoa da clínica já está na conversa e ele disse o dia em que volta: só anota, sem responder
    if (m.type === 'text' && !leadNovo && !iaReserva && !noiteMsg && noiteAssumida(conv) && !l.pid && !l.optout && ['novo', 'sem_resposta', 'conversa', 'manual', 'atendente', 'contatar', 'negociacao', 'pan_solicitada', 'qualificado'].includes(l.etapa)) {
      const dia = retornoDito(msgNova.texto, quando);
      if (dia) marcarRetorno(l, dia);
    }
    if (recebida.botao === 'seguir|sim' && !tocouDoutor(recebida)) { hist(l, `Tocou em "${r.texto}"`); chamarAtendente(aviso, l, `Tocou em "${r.texto}"`); } // quer agendar, fechar, remarcar ou tirar dúvida: quem responde é a clínica
    l.ultimaMsgEm = quando;
    if (m.referral?.ctwa_clid) l.clique = { id: m.referral.source_id || '', ctwaClid: m.referral.ctwa_clid, em: quando }; // o clique mais novo num anúncio, também de quem volta a escrever; l.anuncio é sempre o primeiro
    conv.leadId = l.id;
    const sujo = !l.pid && marcarNomeSujo(l, conv, conv.msgs.find(x => x.id === m.id));
    if (sujo) hist(l, sujo);
    const exame = marcarTemExame(l, conv, conv.msgs.find(x => x.id === m.id));
    if (exame) hist(l, exame);
    const primeiro = !!l.primeiro;
    for (const x of marcarSinais(l, conv)) hist(l, x);
    if (l.primeiro && !primeiro && !leadNovo) avisos.push({ naTela: true, titulo: '🔥 Chamar primeiro: ' + l.nome, texto: 'Já tem exame e quer fazer o quanto antes.', wa: conv.wa, tag: 'wa-' + digitos(conv.wa) + '-primeiro', grupo: 'wa-' + digitos(conv.wa) });
    const calado = !noiteMsg?.length && !iaReserva && !pan && !volta && !convite && !recusou && !foto && !perfil?.ddd && !conv.noite?.plano && !saiu && !votos;
    const doutor = calado && aCfg.ativo && !l.optout && tocouDoutor(msgNova); // conversa que a clínica assumiu: só pede para escrever a dúvida, e quem responde é ela
    if (doutor) passarAoDoutor(aviso, l, conv);
    if (calado && !doutor) recebida.muda = true; // ver cedeVez
    if (encerrada && l.etapa === 'perdido') desligar(conv, encerrada);
    // Estava arquivado e escreveu: a conversa volta para a lista e ele continua Perdido. Encerrou de novo agora: fica nos arquivados
    if (dePerdido && m.type !== 'reaction') {
      if (saiu || dispensa === 'fim' || r.botao === 'modelo|nao' || l.etapa === 'perdido' && l.etapaEm !== etapaDesde) delete l.voltou;
      else if (nova?.preco && ['Sem a entrada mínima', NOME_SUJO].includes(dePerdido.motivo)) { // estava em Perdido só porque não tinha como pagar, e agora tem: é um bom lead de novo
        delete l.voltou; delete l.arquivadoEm; l.motivoPerda = null;
        hist(l, 'Agora consegue pagar: viu o preço e saiu de Perdido');
      }
      else if (arquivado || l.voltou) l.voltou = { em: quando, motivo: dePerdido.motivo };
    }
    await gravar(`lead:${l.id}`, l, l.criadoEmMs);
    // Dois toques ao mesmo tempo na régua nova: o segundo a gravar refaz a conta com a resposta do outro, e só a última mensagem sai
    const junto = nova && { nLida, n: conv.noite.nova?.n || 0, partes: noiteMsg, refaz: c => novaReceber(nCfg, c, msgNova, quando) };
    await gravarConvComMsg(ck, conv, m.id, quando, qLida, junto);
    if (junto && noiteMsg) noiteMsg = junto.partes?.length ? junto.partes : null;
    if (nova?.encerra || nova?.ruim) await semLembretes(digitos(wa));
    await metaAvisar(l);
    if (m.type === 'text') await guardarDadosPaciente(ck, l.id, avisos).catch(e => console.error('dados', e.message));
    // As mensagens saem depois de responder à Meta: com a pausa entre elas, a Meta desistiria de esperar e mandaria tudo de novo
    const naoSaiu = texto => avisarAparelhos({ ...aviso, mudo: false, texto }).catch(e => console.error('push', e.message));
    const temPlano = conv.noite?.plano && !leadNovo && ['text', 'interactive', 'button'].includes(m.type);
    const tarefa = f => iaTarefas.push(Object.assign(f, m.type === 'reaction' ? {} : { de: m.id })); // o que sair daqui responde a esta mensagem
    if (doutor) tarefa(async () => {
      try { await esperarVez(ck); await enviarPartes({ para: conv.wa, leadId: l.id, auto: true, passo: 'falardoutor' }, emPartes(nCfg.mensagens.find(x => x.id === 'duvida').texto).map(texto => ({ texto }))); }
      catch (e) { console.error('doutor', e.message); await naoSaiu('Quer falar com o doutor. A resposta automática não saiu.'); }
    });
    if (tchau) tarefa(async () => {
      try { await esperarVez(ck); await enviarPartes({ para: conv.wa, leadId: l.id, auto: true, passo: 'recusa' }, autoPartes(aCfg.encerrou, conv.nome, cfg, aCfg)); }
      catch (e) { console.error('encerrou', e.message); }
    });
    if (votos && aCfg.votos?.[votos]) tarefa(async () => {
      try { await esperarVez(ck); await enviarPartes({ para: conv.wa, leadId: l.id, auto: true, passo: 'votos' }, autoPartes(aCfg.votos[votos], conv.nome, cfg, aCfg)); }
      catch (e) { console.error('votos', e.message); }
    });
    if (recusou || volta || convite || pan || noiteMsg || temPlano || perfil?.ddd) tarefa(async () => {
      if (recusou && !l.optout && aCfg.recusa) { // 'duvida': "Alguma dúvida?", "Por enquanto não, obrigado"
        try { await esperarVez(ck); await enviarPartes({ para: conv.wa, leadId: l.id, auto: true, passo: 'recusa' }, autoPartes(dispensa === 'duvida' ? aCfg.semDuvida || aCfg.recusa : aCfg.recusa, conv.nome, cfg, aCfg)); }
        catch (e) { console.error('recusa', e.message); }
      }
      if (volta) {
        try { await esperarVez(ck); await voltaMarcar(wa, l.id, volta, conv, cfg, aCfg); }
        catch (e) { console.error('volta', e.message); await naoSaiu(`Prefere conversar ${PERIODOS[volta].nome}. A resposta automática não saiu.`); }
      }
      if (convite) {
        try { await esperarVez(ck); await conviteResponder(conv, l, convite); }
        catch (e) { console.error('convite', e.message); await naoSaiu(aviso.texto + '. A resposta automática não saiu.'); }
      }
      if (pan) {
        try { if (pan.duvida) await panLerComIA(ck, l.id, nCfg, aviso); else { await esperarVez(ck); await panResponder(conv, l, pan, nCfg); } }
        catch (e) { console.error('pan', e.message); await naoSaiu(aviso.texto + '. A resposta automática não saiu.'); }
      }
      if (perfil?.ddd === 'dfsim') {
        try { await esperarVez(ck); await boasVindas({ wa: digitos(conv.wa), leadId: l.id, dia: !naHora, depois: true }, soRecomeco(await ler(ck)), cfg, aCfg.passos[0].id); }
        catch (e) { console.error('ddd', e.message); await naoSaiu('Disse que consegue fazer em Brasília, mas a próxima pergunta não saiu. Responda pelo sistema.'); }
      }
      let repetido = false;
      if (noiteMsg && noiteId === 'arquivo') await atualizarConv(ck, c => { repetido = jaRecebi(c); });
      if (noiteMsg && noiteId === 'inicio') { // ainda sem as boas-vindas: saem as de sempre, uma vez só
        repetido = true;
        try { const c = await ler(ck); if (!jaSaudamos(c)) await boasVindas({ wa: digitos(conv.wa), leadId: l.id, dia: !naHora }, soRecomeco(c), cfg, aCfg.passos[0].id); }
        catch (e) { console.error('boas-vindas', e.message); await naoSaiu('A resposta automática não saiu. Responda pelo sistema.'); }
      }
      if (noiteMsg && !repetido && await cedeVez(ck, recebida, noiteId).catch(() => false)) repetido = true;
      if (noiteMsg && !repetido) {
        try {
          if (['pfdadosnome', 'pfdadosnasc', 'pfdadoserrada'].includes(noiteId)) { // o que falta costuma vir logo em seguida
            await espera(7000);
            let pronto = null;
            await atualizarConv(ck, c => { pronto = perfilJuntar(nCfg, c); if (!pronto) return false; c.noite.vistos = [...new Set([...(c.noite.vistos || []), pronto.id])]; });
            if (pronto) { noiteMsg = pronto.partes; noiteId = pronto.id; conv.noite.perfil.q = 'fim'; }
          }
          await esperarVez(ck);
          // Enquanto esta pergunta esperava a vez, ele já a respondeu: não repete
          const q = perfil?.partes && /^pf/.test(noiteId) && conv.noite?.perfil?.q, vale = async () => ((await ler(ck))?.noite?.perfil?.q || q) === q;
          // Já tocou em outro botão: a resposta vem logo a seguir e "Quer saber mais alguma coisa?" só atrapalharia
          const jaTocou = async p => !/^Quer saber mais alguma coisa/.test(p.interativo.texto) || !(await ler(ck))?.msgs.some(x => x.de === 'paciente' && x.botao && x.em >= quando && x.id !== m.id && !conv.msgs.some(y => y.id === x.id));
          const valeNova = async () => ((await ler(ck))?.noite?.nova?.n || 0) === junto.n; // tocou em outro botão enquanto esta esperava a vez: a resposta dele vem logo a seguir
          if (q && !await vale() || junto && !nova.doutor && !await valeNova()) await soltarVez(conv.wa);
          else await enviarPartes({ para: conv.wa, leadId: l.id, auto: true, noite: noiteId, vale: junto ? valeNova : q ? vale : jaTocou }, noiteMsg);
        }
        catch (e) { console.error('madrugada', e.message); await naoSaiu('A resposta automática não saiu. Responda pelo sistema.'); }
      }
      if (['depois', 'fimpan'].includes(noiteId)) await panDepois(ck).catch(e => console.error('pan depois', e.message));
      if (temPlano) await panAutomatico(ck, l.id, nCfg, !naHora).catch(e => console.error('pan', e.message));
    });
    if (!noiteMsg && !iaReserva && !saiu && aCfg.ativo && !leadNovo && m.type === 'text') await sumiuMarcar(conv, l.id).catch(e => console.error('sumiu', e.message)); // só agradeceu
    if (foto) tarefa(() => fotoConferir(ck, l.id, foto, nCfg, !naHora));
    if (iaReserva) tarefa(() => iaAtender(ck, l.id, m.id, iaReserva, nCfg, !naHora));
    if (filtroManda && !l.optout) {
      const linha = { wa: digitos(wa), leadId: l.id, passo: 1, desde: Date.now(), filtro: true };
      if (!autoNaJanela(aCfg, Date.now())) await gravar(`auto:${linha.wa}`, { ...linha, pend: true });
      else {
        try {
          await filtroMandar(conv, f, l.id);
          if (conv.filtro.st === 'andamento') await gravar(`auto:${linha.wa}`, linha); // lembretes contam desta pergunta
        } catch (e) { console.error('filtro', e.message); aviso.mudo = false; aviso.texto = 'A próxima pergunta não saiu. Responda pelo sistema.'; }
      }
    }
  }
  for (const t of iaTarefas) await depoisOuAgora(() => t.de ? aResponder.run({ id: t.de }, t) : t());
  if (autoNovo) depoisDeResponder(async () => { await espera(Math.min(autoEspera + 500, 50000));
    for (let vez = 0; vez < 4; vez++) { // escreveu bem na hora em que a saudação ia sair: espera de novo
      let c = null;
      for (let falta; saudar && (falta = calmaAte(c = await ler(saudar.ck), saudar.desde) - Date.now()) > 0;) await espera(falta + 100);
      if (vez && (!c || jaSaudamos(c))) break;
      await tick();
      if (!saudar) break;
    }
  });
  await avisarTelas(avisos.map(a => a.wa));
  // Aviso no celular/computador (som e vibração do próprio aparelho)
  for (const a of avisos) if (!a.mudo) await avisarAparelhos(a).catch(e => console.error('push', e.message));
  // Por último, para não atrasar a mensagem nem o aviso
  for (const m of value.messages || []) if (m.referral) await guardarImagemAnuncio(m.referral).catch(e => console.error('anuncio', e.message));
  // Entregue / lida / falhou das mensagens enviadas
  const mudaram = [];
  for (const s of value.statuses || []) {
    mudaram.push(digitos(s.recipient_id));
    const ck = `wa:conv:${digitos(s.recipient_id)}`;
    const quer = s.status === 'failed' ? 'failed' : s.status;
    // Janela grátis do anúncio: a Meta informa até quando vale. Fora dela, nenhum modelo sai sozinho
    const gratis = s.pricing?.type === 'free_entry_point' || s.conversation?.origin?.type === 'referral_conversion' ? Number(s.conversation?.expiration_timestamp) * 1000 : 0;
    if (gratis > 0) await atualizarConv(ck, conv => { if (conv.gratisAte === gratis) return false; conv.gratisAte = gratis; });
    await atualizarConv(ck, conv => {
      const msg = conv.msgs?.find(x => x.id === s.id);
      if (!msg) return false;
      if (quer === 'failed') { msg.status = 'failed'; msg.erro = (s.errors || []).map(e => e.title || e.message).join('; ').slice(0, 200); return; }
      if (ORDEM_ST.indexOf(quer) <= ORDEM_ST.indexOf(msg.status || 'enviada')) return false;
      msg.status = quer;
      if (quer === 'read') marcarLidasAte(conv, msg.em);
    });
  }  await avisarTelas(mudaram);


}

async function graph(path, body) {
  const r = await fetch(`${GRAPH}${path}`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(erroMeta(j, r.status));
  return j;
}
// Erro da Meta legível, com o código (o "Something went wrong" sozinho não diz nada)
function erroMeta(j, st) {
  const e = j?.error || {};
  const txt = e.error_user_msg || e.error_data?.details || e.message || `Meta ${st}`;
  const cod = [e.code, e.error_subcode].filter(x => x !== undefined && x !== null).join('/');
  return cod ? `${txt} (código ${cod})` : txt;
}

// Sobe um áudio gravado no sistema para a Meta e devolve o id da mídia
const AUDIO_TIPOS = { 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/mpeg': 'mp3', 'audio/amr': 'amr' };
async function subirAudio(a) {
  const mime = String(a.mime || '').split(';')[0].trim().toLowerCase();
  if (!AUDIO_TIPOS[mime]) throw new Error('Formato de áudio não aceito pelo WhatsApp: ' + (a.mime || '?'));
  const buf = Buffer.from(String(a.b64 || ''), 'base64');
  if (!buf.length) throw new Error('Áudio vazio');
  if (buf.length > 3 * 1024 * 1024) throw new Error('Áudio grande demais (máximo 3 MB, uns 10 minutos)');
  const fd = new FormData();
  fd.append('messaging_product', 'whatsapp');
  const tipoMeta = mime === 'audio/ogg' ? 'audio/ogg; codecs=opus' : mime; // mensagem de voz exige Ogg com Opus
  fd.append('type', tipoMeta);
  fd.append('file', new Blob([buf], { type: tipoMeta }), 'audio.' + AUDIO_TIPOS[mime]);
  const r = await fetch(`${GRAPH}/${WA_PHONE_ID}/media`, { method: 'POST', headers: { Authorization: `Bearer ${WA_TOKEN}` }, body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) throw new Error(j?.error?.error_data?.details || j?.error?.message || `Meta ${r.status} ao subir o áudio`);
  return { id: j.id, mime };
}

// Sobe um PDF feito no sistema (ex.: pedido de PAN) para a Meta e devolve o id da mídia
async function subirPdf(d) {
  const buf = Buffer.from(String(d.b64 || ''), 'base64');
  if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Error('O arquivo não é um PDF');
  if (buf.length > 3 * 1024 * 1024) throw new Error('PDF grande demais (máximo 3 MB)');
  const nome = String(d.nome || 'documento.pdf').replace(/[\\/:*?"<>|\r\n]/g, '').slice(0, 120);
  const fd = new FormData();
  fd.append('messaging_product', 'whatsapp');
  fd.append('type', 'application/pdf');
  fd.append('file', new Blob([buf], { type: 'application/pdf' }), 'documento.pdf');
  const r = await fetch(`${GRAPH}/${WA_PHONE_ID}/media`, { method: 'POST', headers: { Authorization: `Bearer ${WA_TOKEN}` }, body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) throw new Error(erroMeta(j, r.status));
  return { id: j.id, nome };
}

// Arquivo do computador ou do celular, anexado na conversa (arquivo-conversa.js): foto, vídeo ou documento.
// A Vercel recusa pedido acima de 4,5 MB: o arquivo grande chega em pedaços, que ficam no banco só até o envio
const ARQ_MAX = 16 * 1024 * 1024, ARQ_PEDACOS = 10, ARQ_ID = /^[a-z0-9]{10,40}$/;
const ARQ_TIPOS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'video/mp4': 'mp4', 'video/3gpp': '3gp', 'application/pdf': 'pdf', 'text/plain': 'txt', 'application/msword': 'doc', 'application/vnd.ms-excel': 'xls', 'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx' };
const arqChave = (id, i) => `arq:tmp:${id}:${i}`;
const arqApagar = filtro => supa(`/images?${filtro}`, { method: 'DELETE' }).catch(e => console.error('arquivo', e.message));
async function arqPedaco({ id, i, b64 }) {
  if (!ARQ_ID.test(String(id || '')) || !Number.isInteger(i) || i < 0 || i >= ARQ_PEDACOS || typeof b64 !== 'string' || !b64) throw new Error('Arquivo inválido');
  if (!i) await arqApagar(`key=like.${encodeURIComponent('arq:tmp:')}%25&created_at=lt.${Date.now() - 3600000}`); // sobras de um envio interrompido
  await gravar(arqChave(id, i), b64);
}
async function arqJuntar(a) {
  if (a.b64) return Buffer.from(String(a.b64), 'base64');
  if (!ARQ_ID.test(String(a.id || '')) || !Number.isInteger(a.partes) || a.partes < 1 || a.partes > ARQ_PEDACOS) throw new Error('Arquivo inválido');
  const chaves = Array.from({ length: a.partes }, (_, i) => arqChave(a.id, i));
  try {
    const bufs = [];
    for (const k of chaves) { const x = await ler(k); if (!x) throw new Error('O arquivo não chegou inteiro. Tente de novo.'); bufs.push(Buffer.from(x, 'base64')); }
    return Buffer.concat(bufs);
  } finally { for (const k of chaves) await arqApagar(`key=eq.${encodeURIComponent(k)}`); }
}
// Os primeiros bytes têm de combinar com o tipo: a Meta aceita o envio de um arquivo trocado e só depois avisa que falhou
const arqConfere = (buf, mime) => mime === 'application/pdf' ? buf.subarray(0, 1024).includes('%PDF-') : mime === 'image/jpeg' ? buf[0] === 0xff && buf[1] === 0xd8 : mime === 'image/png' ? buf.readUInt32BE(0) === 0x89504e47
  : mime.startsWith('video/') ? buf.toString('latin1', 4, 8) === 'ftyp' : mime.includes('openxml') ? buf.toString('latin1', 0, 2) === 'PK' : true;
async function subirArquivo(a) {
  const mime = String(a.mime || '').toLowerCase(), ext = ARQ_TIPOS[mime], buf = await arqJuntar(a);
  if (!ext) throw new Error('O WhatsApp não aceita este tipo de arquivo');
  if (buf.length < 8 || !arqConfere(buf, mime)) throw new Error('O arquivo está vazio ou danificado');
  if (buf.length > ARQ_MAX) throw new Error('Arquivo grande demais (máximo 16 MB)');
  const tipo = a.tipo === 'document' ? 'document' : mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : 'document';
  if (tipo === 'image' && buf.length > 5 * 1024 * 1024) throw new Error('Foto grande demais (máximo 5 MB). Envie como documento.');
  const nome = String(a.nome || '').replace(/[\\/:*?"<>|\r\n]/g, '').slice(-120) || 'arquivo.' + ext;
  const fd = new FormData();
  fd.append('messaging_product', 'whatsapp');
  fd.append('type', mime);
  fd.append('file', new Blob([buf], { type: mime }), 'arquivo.' + ext);
  const r = await fetch(`${GRAPH}/${WA_PHONE_ID}/media`, { method: 'POST', headers: { Authorization: `Bearer ${WA_TOKEN}` }, body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) throw new Error(erroMeta(j, r.status));
  return { id: j.id, tipo, mime, nome };
}

// Tocou duas vezes no mesmo botão, trocou de botão logo em seguida ou continuou escrevendo: só a última resposta sai (Dr. Cádes, 28/12/2026).
// Vale para botões e para as perguntas do orçamento (pf...), que voltam junto da resposta seguinte. Se a mais nova ficar sem resposta, esta sai
// Fez uma pergunta enquanto as partes da nossa resposta ainda saíam: a IA responde quando elas terminarem. Antes ficava sem resposta (28/12/2026)
const perguntaNoMeio = (conv, msg) => {
  const ult = conv.msgs.filter(m => m.de === 'clinica' && m.status !== 'failed').pop();
  return !!ult?.segue && Date.now() - ult.em < 15000 && msg.tipo === 'text' && !msg.botao && (/\?/.test(msg.texto) || !!noiteEntender(msg.texto));
};
const JUNTO_MS = 15000;
async function cedeVez(ck, msg, id) {
  const botao = !!msg.botao;
  if (!botao && !(msg.tipo === 'text' && /^(pf|confirmatrat$)/.test(id || ''))) return false;
  await espera(Math.max(0, msg.em + (botao ? 5000 : 8000) - Date.now()));
  for (const fim = Date.now() + 40000; Date.now() < fim; await espera(2000)) {
    const msgs = (await ler(ck))?.msgs || [], i = msgs.findIndex(x => x.id === msg.id), dele = x => x.de === 'paciente' && x.tipo !== 'reaction', mesma = x => dele(x) && x.botao && x.resp?.id === msg.resp?.id;
    if (i < 0) return false;
    if (botao && msgs.slice(0, i).some(x => mesma(x) && x.botao === msg.botao && msg.em - x.em < 30000)) return true;
    const novas = msgs.slice(i + 1).filter(x => x.em - msg.em <= JUNTO_MS && (botao ? mesma(x) && x.botao !== msg.botao : dele(x) && ['text', 'interactive'].includes(x.tipo)));
    if (novas.every(x => x.muda)) return false; // nenhuma, ou nenhuma vai ter resposta
    if (msgs.some(x => x.de === 'clinica' && x.status !== 'failed' && novas.some(y => y.id === x.resp?.id))) return true;
  }
  return false;
}

// Várias mensagens seguidas. A Meta não garante a ordem de envios colados, por isso a pausa entre elas
const PAUSA_PARTES = 5000; // escolha do doutor, 24/12: 5 segundos entre uma mensagem e outra
// Tocou em dois botões seguidos: a segunda resposta espera a primeira terminar, para as mensagens não se misturarem
async function esperarVez(ck) {
  const id = uid(), chegou = Date.now();
  for (let i = 0; i < 170; i++) {
    const agora = Date.now();
    let minha = false;
    const achou = await atualizarConv(ck, c => {
      minha = false;
      const antes = JSON.stringify(c.fila || []), fila = (c.fila || []).filter(x => agora - x.em < 180000), pos = fila.findIndex(x => x.id === id);
      const ult = (c.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop();
      const mandando = ult?.segue && agora - ult.em < 12000 || c.vez && agora - c.vez < 12000 || i && ult?.auto && agora - ult.em < PAUSA_PARTES;
      if (!mandando && (pos < 0 ? !fila.length : pos === 0)) { minha = true; c.vez = agora; c.fila = fila.slice(pos + 1); if (!c.fila.length) delete c.fila; return; }
      if (pos < 0) fila.push({ id, em: chegou });
      if (JSON.stringify(fila) === antes) return false;
      c.fila = fila;
    });
    if (minha || !achou) return;
    await espera(1000);
  }
}
// "Digitando..." no celular do lead. A Meta liga o aviso à última mensagem que ele mandou, que também fica como lida; some sozinho quando a
// próxima mensagem sai, ou em 25 segundos. Se falhar, as mensagens saem do mesmo jeito e o erro fica anotado na conversa
async function digitando(para) {
  const ck = `wa:conv:${digitos(para)}`;
  const id = ((await ler(ck))?.msgs || []).filter(m => m.de === 'paciente' && m.tipo !== 'reaction' && /^wamid\./.test(m.id)).pop()?.id;
  if (!id) return;
  try { await graph(`/${WA_PHONE_ID}/messages`, { messaging_product: 'whatsapp', status: 'read', message_id: id, typing_indicator: { type: 'text' } }); }
  catch (e) { await atualizarConv(ck, c => { c.semDigitando = { em: Date.now(), erro: e.message.slice(0, 200) }; }); throw e; }
}
// juntas: quantas das primeiras saem de uma vez, no começo da conversa (Dr. Cádes, 25/12/2026); a seguinte espera PAUSA_PERGUNTA
const PAUSA_PERGUNTA = 4000;
// A resposta a uma mensagem ou botão do lead sai citando o que ele mandou, só na primeira mensagem (Dr. Cádes, 27/12/2026).
// Lembretes e boas-vindas não respondem a nada: vão sem citar
const { AsyncLocalStorage } = require('async_hooks'), aResponder = new AsyncLocalStorage();
// Desistiu de mandar o resto: libera quem está esperando a vez
const soltarVez = para => atualizarConv(`wa:conv:${digitos(para)}`, c => { const u = (c.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop(); if (u) delete u.segue; delete c.vez; });
// Ele falou depois da nossa última mensagem? Então ela vira a última desta vez, e a resposta dele não espera
async function respondeuAgora(para) {
  let sim = false;
  await atualizarConv(`wa:conv:${digitos(para)}`, c => {
    const msgs = (c.msgs || []).filter(m => m.tipo !== 'reaction' && m.status !== 'failed'), i = msgs.map(m => m.de).lastIndexOf('clinica');
    sim = i >= 0 && i < msgs.length - 1;
    if (!sim) return false;
    delete msgs[i].segue;
  });
  return sim;
}
// base.vale: antes de cada pergunta com botões, confere se ela ainda faz sentido (ele pode ter respondido no meio das boas-vindas)
// Tocou em Encerrar ou Desistir enquanto a resposta anterior ainda saía: o que faltava não sai mais
async function saiuAgora(para) {
  const c = await ler(`wa:conv:${digitos(para)}`).catch(() => null);
  return !!c?.saiuEm && Date.now() - c.saiuEm < 120000 && !c.msgs.some(x => x.de === 'paciente' && x.tipo !== 'reaction' && x.em > c.saiuEm);
}
async function enviarPartes(base, partes, juntas = 0) {
  const dele = aResponder.getStore(), cita = 'responder' in base ? base.responder : dele && !dele.usada ? dele.id : '';
  if (cita && dele) dele.usada = true;
  const { vale, ...resto } = base;
  base = { ...resto, responder: '' };
  for (let i = 0; i < partes.length; i++) {
    const jaPerguntou = i && partes[i - 1].interativo; // continuação da mesma pergunta ("Ou escolha uma destas opções"): vai junto e, se ele já respondeu, não vai mais
    if (jaPerguntou || i && i < juntas) await espera(300); // só para a Meta entregar na ordem
    else if (i) {
      await espera(700); // depois que a mensagem anterior chegou, senão ela apaga o aviso
      digitando(base.para).catch(e => console.error('digitando', e.message));
      await espera((i === juntas ? PAUSA_PERGUNTA : PAUSA_PARTES) - 700);
    }
    if (jaPerguntou && await respondeuAgora(base.para)) return;
    if (base.auto && base.passo !== 'recusa' && await saiuAgora(base.para)) return soltarVez(base.para);
    if (vale && partes[i].interativo && !await vale(partes[i])) return soltarVez(base.para);
    await enviar({ ...base, ...(i ? {} : { responder: cita }), ...partes[i], ...(i < partes.length - 1 ? { segue: true } : {}) });
  }
}
async function enviar(b) {
  const para = digitos(b.para);
  if (para.length < 10) throw new Error('Número inválido');
  const wa = para.length <= 11 ? '55' + para : para;
  if (await bloqueio.bloqueado(wa)) throw new Error('Contato bloqueado. Para escrever, desbloqueie na ficha do lead');
  let corpo, resumo;
  if (b.template && b.template.nome) {
    const params = Array.isArray(b.template.params) ? b.template.params : [];
    const botoes = Array.isArray(b.template.botoes) ? b.template.botoes : []; // os mesmos do modelo aprovado, na mesma ordem
    corpo = { messaging_product: 'whatsapp', to: wa, type: 'template', template: { name: String(b.template.nome), language: { code: b.template.idioma || 'pt_BR' },
      ...(params.length || botoes.length ? { components: [...(params.length ? [{ type: 'body', parameters: params.map(t => ({ type: 'text', text: String(t) })) }] : []),
        ...botoes.map((t, i) => ({ type: 'button', sub_type: 'quick_reply', index: String(i), parameters: [{ type: 'payload', payload: b.template.ids?.[i] ? b.template.ids[i] : /^nao\b/.test(norm(t)) ? 'modelo|nao' : b.template.toque || 'modelo|sim' }] }))] } : {}) } };
    resumo = { texto: b.template.texto || `[modelo ${b.template.nome}]`, modelo: b.template.nome, ...(botoes.length ? { botoes } : {}) };
  } else if (b.audio && b.audio.b64) {
    const m = await subirAudio(b.audio);
    // Ogg/Opus vai como MENSAGEM DE VOZ (foto do perfil + microfone + ondinha, como gravado na hora)
    corpo = { messaging_product: 'whatsapp', to: wa, type: 'audio', audio: { id: m.id, ...(m.mime === 'audio/ogg' ? { voice: true } : {}) } };
    const onda = Array.isArray(b.audio.onda) ? b.audio.onda.slice(0, 64).map(v => Math.max(0, Math.min(100, Math.round(Number(v) || 0)))) : null;
    resumo = { midia: { id: m.id, tipo: 'audio', mime: m.mime }, ...(b.audio.dur ? { dur: Math.round(b.audio.dur) } : {}), ...(onda && onda.length ? { onda } : {}) };
  } else if (b.interativo?.lista) {
    const { botao, itens } = b.interativo.lista; // limites da Meta: 10 opções, 24 letras no título, 72 na explicação
    corpo = { messaging_product: 'whatsapp', to: wa, type: 'interactive', interactive: { type: 'list', body: { text: String(b.interativo.texto).slice(0, 1024) },
      action: { button: String(botao).slice(0, 20), sections: [{ rows: itens.slice(0, 10).map(x => ({ id: x.id, title: String(x.t).slice(0, 24), ...(x.d ? { description: String(x.d).slice(0, 72) } : {}) })) }] } } };
    resumo = { texto: b.interativo.texto, botoes: itens.map(x => x.t), ids: itens.map(x => x.id), lista: true };
  } else if (b.interativo) {
    const botoes = b.interativo.botoes.slice(0, 3); // limites da Meta: 3 botões, 20 letras cada
    corpo = { messaging_product: 'whatsapp', to: wa, type: 'interactive', interactive: { type: 'button', body: { text: String(b.interativo.texto).slice(0, 1024) },
      action: { buttons: botoes.map(x => ({ type: 'reply', reply: { id: x.id, title: String(x.t).slice(0, 20) } })) } } };
    resumo = { texto: b.interativo.texto, botoes: botoes.map(x => x.t), ids: botoes.map(x => x.id) };
  } else if (b.arquivo) {
    const m = await subirArquivo(b.arquivo), legenda = String(b.texto || '').trim().slice(0, 1024);
    corpo = { messaging_product: 'whatsapp', to: wa, type: m.tipo, [m.tipo]: { id: m.id, ...(m.tipo === 'document' ? { filename: m.nome } : {}), ...(legenda ? { caption: legenda } : {}) } };
    resumo = { texto: legenda, midia: m, anexo: true };
  } else if (b.documento && b.documento.b64) {
    const m = await subirPdf(b.documento), legenda = String(b.texto || '').trim().slice(0, 1024);
    corpo = { messaging_product: 'whatsapp', to: wa, type: 'document', document: { id: m.id, filename: m.nome, ...(legenda ? { caption: legenda } : {}) } };
    resumo = { texto: legenda, midia: { id: m.id, tipo: 'document', mime: 'application/pdf', nome: m.nome } };
  } else {
    const texto = String(b.texto || '').trim();
    if (!texto) throw new Error('Mensagem vazia');
    corpo = { messaging_product: 'whatsapp', to: wa, type: 'text', text: { body: texto.slice(0, 4096), preview_url: true } };
    resumo = { texto };
  }
  const citada = /^wamid\./.test(String(b.responder || '')) ? String(b.responder).slice(0, 300) : '';
  if (citada) corpo.context = { message_id: citada };
  const t0 = Date.now();
  const j = await graph(`/${WA_PHONE_ID}/messages`, corpo).catch(e => {
    if (!citada || b.auto !== true || !/\(código \d/.test(e.message)) throw e;
    delete corpo.context; // a Meta recusou: se foi pela citação, a resposta sai sem ela
    return graph(`/${WA_PHONE_ID}/messages`, corpo);
  });
  const msMeta = Date.now() - t0;
  const id = j.messages?.[0]?.id || 'out_' + uid();
  // A Meta devolve o número como o WhatsApp conhece (no Brasil às vezes sem o 9): a conversa fica nesse número
  const waReal = digitos(j.contacts?.[0]?.wa_id || wa);
  let ck = `wa:conv:${waReal}`;
  if (waReal !== digitos(wa) && !await ler(ck) && await ler(`wa:conv:${digitos(wa)}`)) ck = `wa:conv:${digitos(wa)}`;
  const em = Date.now();
  const conv = await mudarConv(ck, atual => {
    const conv = atual || { wa: waReal, fone: foneBonito(waReal), nome: b.nome || '', msgs: [], criadoEm: em, ...(b.semFunil ? { semFunil: true } : {}) };
    const cit = citacao(conv, citada);
    conv.msgs.push({ id, de: 'clinica', em, tipo: corpo.type, status: 'enviada', ...resumo, ...(cit ? { resp: cit } : {}), ...(b.passo ? { passo: b.passo } : {}), ...(b.auto === true ? { auto: true } : {}), ...(b.noite ? { noite: b.noite } : {}), ...(b.segue ? { segue: true } : {}), ...(b.ajuda ? { ajuda: true } : {}), ...(b.lembrete ? { lembrete: b.lembrete, ...(b.alvo ? { alvo: b.alvo } : {}) } : {}) });
    if (conv.msgs.length > MAX_MSGS) conv.msgs = conv.msgs.slice(-MAX_MSGS);
    conv.ultimaEm = em;
    if (b.auto !== true && conv.noite?.ligado) delete conv.noite.ligado; // a clínica escreveu: a conversa volta a ser dela
    delete conv.vez; // a mensagem saiu: quem espera a vez agora olha para ela
    if (b.leadId) conv.leadId = b.leadId;
    return conv;
  });
  if (b.noite && !b.segue && !b.lembrete) await sumiuMarcar(conv, b.leadId || conv.leadId).catch(e => console.error('sumiu', e.message));
  if (b.auto !== true) await naoLidasApagar(conv.wa, em);
  avisarTelas([conv.wa]).catch(() => {});
  return { id, wa: conv.wa, msMeta };
}

// Botão verde/vermelho no alto da conversa. Ligar: o automático responde a partir da próxima mensagem dele. Desligar: só a clínica responde
async function conversaAutomatico(wa, ligar) {
  const ck = 'wa:conv:' + wa, antes = wa.length >= 10 && await ler(ck), l = antes?.leadId && await ler(`lead:${antes.leadId}`);
  if (!antes) return { erro: 'Conversa não encontrada' };
  if (ligar && (!l || l.pid || l.optout)) return { erro: l?.pid ? 'Já é paciente cadastrado: só a clínica responde' : l ? 'Pediu para não receber mensagens' : 'Esta conversa não está ligada a um lead' };
  const agora = Date.now();
  const conv = await atualizarConv(ck, c => {
    const { manual, ligado, ...noite } = { vistos: [], ...(c.noite || {}), em: c.noite?.em || agora };
    if (!ligar) { c.noite = { ...noite, manual: agora }; return; }
    c.noite = { ...noite, livre: agora, ligado: agora };
    delete c.filtro;
    if (c.msgs.some(m => m.de === 'clinica' && !m.auto && m.status !== 'failed' && m.em > (noite.livre || 0))) { // uma pessoa conversou: as perguntas que o automático tinha deixado abertas não valem mais
      for (const k of ['motivo', 'nada', 'plano', 'convite', 'caro']) delete c.noite[k];
      c.noite.vistos = noite.vistos.filter(x => !['pessoa', 'dados', 'falta', 'motivo', 'contorno'].includes(x));
      if (c.noite.perfil?.q) c.noite.perfil = { ...c.noite.perfil, q: 'fim' };
      if (novaAberta(c.noite.nova)) delete c.noite.nova; // régua nova parada no meio: daqui em diante segue a conversa de sempre
    }
  });
  if (!ligar) await semLembretes(wa);
  else if (maoDecidir(conv, l, autoCfg(await lerCfg()), agora, horaBrasilia).espera) await maoMarcar(conv).catch(e => console.error('mao', e.message));
  if (l) {
    hist(l, ligar ? 'Automático ligado nesta conversa' : 'Automático desligado nesta conversa');
    // A etapa acompanha o botão (Dr. Cádes, 25/12/2026). "Em negociação" e as seguintes ficam onde estão
    if (!ligar && !l.pid && !l.optout && ['novo', 'sem_resposta', 'conversa'].includes(l.etapa)) setEtapa(l, 'manual', 'Etapa: Conversa manual');
    if (ligar && l.etapasMais) l.etapasMais = l.etapasMais.filter(x => !['manual', 'atendente'].includes(x));
    if (ligar && ['manual', 'atendente'].includes(l.etapa)) setEtapa(l, l.orcEnviadoEm ? 'negociacao' : 'conversa', `Etapa: ${l.orcEnviadoEm ? 'Em negociação' : 'Em conversa'}`);
    await gravar(`lead:${l.id}`, l, l.criadoEmMs);
  }
  await avisarTelas([wa]);
  return { ok: true, noite: conv.noite, etapa: l?.etapa, etapaEm: l?.etapaEm };
}

// Mensagem ditada pelo doutor na conversa (lib/recado.js): { interpretar } a IA escreve; { ver } mostra o que o automático manda em seguida, sem mudar nada;
// { enviar } manda a mensagem e liga o automático, que segue como se o lead tivesse escolhido o tratamento que o doutor disse
const RECADO_ETAPAS = ['novo', 'sem_resposta', 'conversa', 'manual', 'atendente', 'contatar', 'negociacao', 'perdido', 'pan_solicitada', 'qualificado', 'proposta', 'fora_perfil'];
async function recadoPedido(b) {
  const x = b.interpretar || b.ver || b.enviar || {}, wa = digitos(x.wa), ck = 'wa:conv:' + wa, conv = wa.length >= 10 && await ler(ck), agora = Date.now();
  if (!conv) throw new Error('Conversa não encontrada');
  if (b.interpretar) {
    const ditado = String(x.texto || '').trim().slice(0, 2000);
    if (!ditado) throw new Error('Dite ou escreva a mensagem');
    if (!process.env.ANTHROPIC_API_KEY) throw new Error('Falta a chave da IA na Vercel');
    try { return { recado: await iaRecado(conv, ditado) }; }
    catch (e) { console.error('recado IA', e.message); throw new Error(/credit balance/i.test(e.message) ? 'Os créditos da IA acabaram. Coloque mais créditos na conta da Anthropic.' : /^A IA/.test(e.message) ? e.message : 'A IA não respondeu agora. Tente de novo.'); }
  }
  const cfg = await lerCfg(), n = noiteCfg(cfg, conv), segue = recadoSegue(x.segue, x.quantos);
  if (b.ver) return { depois: segue ? perfilEscolher(n, conv, segue).partes.map(p => ({ texto: p.texto || p.interativo.texto, botoes: (p.interativo?.lista?.itens || p.interativo?.botoes || []).map(y => y.t) })) : [] };
  const texto = recadoLimpo(x.texto), l0 = conv.leadId && await ler(`lead:${conv.leadId}`);
  if (!texto) throw new Error('Escreva a mensagem');
  if (!l0) throw new Error('Esta conversa não está ligada a um lead');
  if (l0.pid) throw new Error('Já é paciente cadastrado: só a clínica responde');
  if (l0.optout) throw new Error('Esta pessoa pediu para não receber mensagens');
  if (!RECADO_ETAPAS.includes(l0.etapa)) throw new Error('Nesta etapa só a clínica responde. Mande a mensagem pela conversa');
  if (!autoCfg(cfg).ativo) throw new Error('Ligue antes as Mensagens automáticas na Régua');
  if (agora > (conv.ultimaRecebidaEm || 0) + DIA - 5 * 60000) throw new Error('Passaram 24 horas da última mensagem da pessoa. Pela regra da Meta, só dá para escrever quando ela responder');
  let vez = false;
  await atualizarConv(ck, c => { vez = !(agora - (c.recadoEm || 0) < 30000); if (!vez) return false; c.recadoEm = agora; });
  if (!vez) throw new Error('A mensagem já está sendo enviada');
  try {
    const lig = await conversaAutomatico(wa, true);
    if (lig.erro) throw new Error(lig.erro);
    await semLembretes(wa); // os lembretes do que ficou para trás não valem mais; os novos começam depois desta mensagem
    let r = null;
    await atualizarConv(ck, c => {
      const { motivo, nada, plano, convite, caro, espera, nova, ...noite } = c.noite || {}; // o doutor ditou: daqui em diante segue a conversa de sempre
      if (!segue) { c.noite = { ...noite, ...(plano ? { plano } : {}), vistos: [...new Set([...(noite.vistos || []).filter(v => v !== 'naoentendi'), 'recado'])] }; delete c.filtro; return; }
      ({ r, noite: c.noite } = tratTrocar(n, c, noite, segue, agora, 'recado'));
    });
    const l = await ler(`lead:${l0.id}`);
    hist(l, `Mensagem ditada: "${texto.slice(0, 200)}"${segue ? `. O automático segue como ${recadoNome(segue)}` : ''}`);
    if (r) perfilNaFicha(l, r.grava);
    if (l.etapa === 'perdido') { delete l.desfecho; delete l.arquivadoEm; setEtapa(l, l.orcEnviadoEm ? 'negociacao' : 'conversa', 'A clínica retomou a conversa'); }
    delete l.voltou; // o doutor retomou: sai de Perdido
    await gravar(`lead:${l.id}`, l, l.criadoEmMs);
    await esperarVez(ck);
    await enviarPartes({ para: conv.wa, leadId: l.id, auto: true, noite: r?.id || 'recado' }, [{ texto }, ...(r?.partes || [])]);
    await naoLidasApagar(conv.wa, Date.now());
    return { etapa: l.etapa, etapaEm: l.etapaEm, perfil: l.perfil };
  } catch (e) { await atualizarConv(ck, c => { delete c.recadoEm; }); throw e; }
}

// Perfil do WhatsApp (foto, recado, descrição...): ler e salvar pela API
const PERFIL_CAMPOS = 'about,address,description,email,profile_picture_url,websites,vertical';
async function lerPerfil() {
  const j = await graph(`/${WA_PHONE_ID}/whatsapp_business_profile?fields=${PERFIL_CAMPOS}`);
  return (j.data && j.data[0]) || {};
}
async function salvarPerfil(p) {
  const corpo = { messaging_product: 'whatsapp' };
  // Só manda o que tem conteúdo: campo vazio ou lista vazia a Meta às vezes recusa
  for (const k of ['about', 'address', 'description', 'email', 'vertical']) if (typeof p[k] === 'string' && p[k].trim()) corpo[k] = p[k].trim();
  if (Array.isArray(p.websites)) { const w = p.websites.map(String).map(x => x.trim()).filter(Boolean).slice(0, 2); if (w.length) corpo.websites = w; }
  if (Object.keys(corpo).length > 1) {
    try { await graph(`/${WA_PHONE_ID}/whatsapp_business_profile`, corpo); } catch (e) { throw new Error('Textos do perfil: ' + e.message); }
  }
  let avisoFoto = '';
  if (p.foto && p.foto.b64) {
    try {
      const buf = Buffer.from(String(p.foto.b64), 'base64'), tipo = p.foto.mime === 'image/png' ? 'image/png' : 'image/jpeg';
      if (buf.length > 3 * 1024 * 1024) throw new Error('Foto grande demais');
      // Upload "retomável" da Meta: abre a sessão no app e manda os bytes; devolve o handle da foto
      const r1 = await fetch(`${GRAPH}/${APP_ID}/uploads?file_name=perfil.${tipo === 'image/png' ? 'png' : 'jpg'}&file_length=${buf.length}&file_type=${encodeURIComponent(tipo)}&access_token=${encodeURIComponent(WA_TOKEN)}`, { method: 'POST' });
      const j1 = await r1.json().catch(() => ({}));
      if (!r1.ok || !j1.id) throw new Error('abrir envio: ' + erroMeta(j1, r1.status));
      const r2 = await fetch(`${GRAPH}/${j1.id}`, { method: 'POST', headers: { Authorization: `OAuth ${WA_TOKEN}`, file_offset: '0' }, body: buf });
      const j2 = await r2.json().catch(() => ({}));
      if (!r2.ok || !j2.h) throw new Error('enviar arquivo: ' + erroMeta(j2, r2.status));
      try { await graph(`/${WA_PHONE_ID}/whatsapp_business_profile`, { messaging_product: 'whatsapp', profile_picture_handle: j2.h }); }
      catch (e) { throw new Error('trocar foto: ' + e.message); }
    } catch (e) { avisoFoto = e.message; console.error('Foto do perfil:', e.message); }
  }
  const perfil = await lerPerfil();
  return { perfil, avisoFoto };
}

// Junta a mensagem recebida ao que está guardado agora (a conversa pode ter mudado desde a leitura)
// Um lead novo na régua nova, o seguinte na anterior, pela ordem de chegada (Dr. Cádes, 01/01/2027). created_at serve de versão: dois leads no mesmo segundo não pegam a mesma vez.
// Se o banco falhar, vale a régua anterior, que não depende disto
async function proximoRoteiro(wa, modo) {
  const K = 'config:roteiro';
  for (let i = 0; i < 12; i++) {
    const row = (await supa(`/images?select=data,created_at&key=eq.${K}&limit=1`))?.[0], { roteiro, muda } = escolherRoteiro(row && parse(row.data), digitos(wa), modo), agora = Date.now();
    if (!muda) return roteiro;
    const ok = row ? await supa(`/images?key=eq.${K}&created_at=eq.${row.created_at}`, { method: 'PATCH', prefer: 'return=representation', body: JSON.stringify({ data: JSON.stringify(muda), created_at: Math.max(agora, Number(row.created_at) + 1) }) })
      : await supa('/images', { method: 'POST', prefer: 'resolution=ignore-duplicates,return=representation', body: JSON.stringify({ key: K, data: JSON.stringify(muda), created_at: agora }) });
    if (ok?.length) return roteiro;
    await espera(20 + Math.random() * 80 * (i + 1));
  }
  throw new Error('a vez da régua não foi gravada');
}
const jaSaudamos = c => (c?.msgs || []).some(m => m.de === 'clinica' && m.status !== 'failed') || Date.now() - (c?.noite?.saudou || 0) < SAUDOU_MS;
async function gravarConvComMsg(ck, conv, msgId, quando, qLida, junto) {
  const nova = conv.msgs.find(x => x.id === msgId);
  await gravar(naoLidaChave(conv.wa || ck.slice(8), quando, msgId), 1, quando).catch(e => console.error('nao lida', e.message)); // antes da conversa: quem está com ela aberta já apaga a linha ao ler
  await mudarConv(ck, d => {
    if (!d) return conv;
    if (d.msgs?.some(x => x.id === msgId)) return false;
    const perfilJa = d.noite?.perfil;
    const novaJa = d.noite?.nova;
    d.nome = conv.nome; if (conv.leadId) d.leadId = conv.leadId;
    if (conv.filtro) d.filtro = conv.filtro;
    if (conv.recomeco) d.recomeco = conv.recomeco;
    if (conv.noite && [conv.recomeco, conv.noite.voltou?.em].includes(quando)) d.noite = conv.noite; // recomeçou agora: vale só o estado novo
    else if (conv.noite && d.noite?.saudou !== conv.noite.saudou && Date.now() - (d.noite?.saudou || 0) < SAUDOU_MS) { // as boas-vindas começaram depois da nossa leitura: não apaga a pergunta que elas deixaram em aberto
      const { espera, ...lida } = conv.noite;
      d.noite = { ...lida, ...d.noite, ...(lida.manual ? { manual: lida.manual } : {}), vistos: [...new Set([...(d.noite.vistos || []), ...(lida.vistos || [])])] };
    } else if (conv.noite?.trocou === quando) d.noite = conv.noite; // mudou de tratamento: os preços do anterior podem sair de novo
    else if (conv.noite) d.noite = { ...conv.noite, vistos: [...new Set([...(d.noite?.vistos || []), ...conv.noite.vistos])] };
    // Dois toques ao mesmo tempo ("Mais de um implante" e "Tenho interesse"): o outro já respondeu a pergunta e este não mexeu nela. Não volta atrás (01/01/2027)
    if (qLida && perfilJa && perfilJa.q !== qLida && conv.noite?.perfil?.q === qLida && d.noite !== conv.noite) d.noite.perfil = perfilJa;
    if (junto && novaJa && novaJa.n !== junto.nLida && d.noite !== conv.noite) {
      d.noite.nova = novaJa; d.noite.perfil = perfilJa;
      junto.partes = junto.refaz(d)?.partes || [];
      junto.n = d.noite.nova.n;
    }
    d.msgs = [...(d.msgs || []), nova].sort((a, b) => a.em - b.em).slice(-MAX_MSGS);
    d.ultimaEm = Math.max(d.ultimaEm || 0, quando); d.ultimaRecebidaEm = Math.max(d.ultimaRecebidaEm || 0, quando);
    d.naoLidas = (d.naoLidas || 0) + 1; marcarLidasAte(d, quando);
  });
  await avisarTelas([digitos(conv.wa || ck.slice(8))]);
}
// Número no ícone do sistema (Dr. Cádes, 28/12/2026): cada mensagem ainda não lida tem uma linha vazia, wa:nl:<numero>:<hora>:<id>, para contar sem baixar as conversas.
// A linha some quando a conversa é lida (mktWaLidasGravar, no index.html) ou respondida à mão. O número vai junto de cada aviso; não há aviso só para atualizá-lo
const NAO_LIDA = 'wa:nl:';
const naoLidaChave = (wa, em, id) => `${NAO_LIDA}${digitos(wa)}:${em}:${crypto.createHash('sha256').update(String(id)).digest('hex').slice(0, 8)}`;
const naoLidasApagar = (wa, ate) => supa(`/images?key=like.${encodeURIComponent(`${NAO_LIDA}${digitos(wa)}:`)}%25&created_at=lte.${ate}`, { method: 'DELETE' }).catch(e => console.error('nao lidas', e.message));
const naoLidasContar = async () => (await supa(`/images?select=key&key=like.${encodeURIComponent(NAO_LIDA)}%25&limit=1000`) || []).length;

// ---------- Notificações no celular (Web Push, padrão aberto, sem custo) ----------
// As chaves VAPID são criadas na primeira vez e ficam no Supabase (config:vapid), nunca no código.
const b64u = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64u = s => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
let vapidCache = null;
async function vapid() {
  if (vapidCache) return vapidCache;
  let v = await ler('config:vapid');
  if (!v || !v.jwk) {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const jwk = privateKey.export({ format: 'jwk' });
    v = { jwk, criadoEm: new Date().toISOString() };
    await gravar('config:vapid', v);
    v = (await ler('config:vapid')) || v; // se duas chamadas criaram ao mesmo tempo, fica a que foi gravada
  }
  const pub = Buffer.concat([Buffer.from([4]), deB64u(v.jwk.x), deB64u(v.jwk.y)]);
  vapidCache = { chave: crypto.createPrivateKey({ key: v.jwk, format: 'jwk' }), publica: b64u(pub) };
  return vapidCache;
}
function jwtVapid(aud, chave) {
  const cab = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const corpo = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://project-7ewt0.vercel.app' }));
  const assin = crypto.sign('sha256', Buffer.from(`${cab}.${corpo}`), { key: chave, dsaEncoding: 'ieee-p1363' });
  return `${cab}.${corpo}.${b64u(assin)}`;
}
// Criptografia do conteúdo (RFC 8291, aes128gcm)
function cifrarPush(sub, texto) {
  const uaPub = deB64u(sub.keys.p256dh), auth = deB64u(sub.keys.auth);
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const asPub = ecdh.getPublicKey(), seg = ecdh.computeSecret(uaPub);
  const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
  const prkKey = hmac(auth, seg);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub, Buffer.from([1])]));
  const sal = crypto.randomBytes(16), prk = hmac(sal, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])])).subarray(0, 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const cifrado = Buffer.concat([c.update(Buffer.concat([Buffer.from(texto), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([sal, rs, Buffer.from([asPub.length]), asPub, cifrado]);
}
async function mandarPush(sub, dados) {
  const v = await vapid(), aud = new URL(sub.endpoint).origin;
  const r = await fetch(sub.endpoint, { method: 'POST', body: cifrarPush(sub, JSON.stringify(dados)),
    headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high',
      Authorization: `vapid t=${jwtVapid(aud, v.chave)}, k=${v.publica}` } });
  return r.status;
}
const pushChave = endpoint => 'push:sub:' + crypto.createHash('sha256').update(String(endpoint)).digest('hex').slice(0, 24);
// Manda para todos os aparelhos cadastrados; aparelho que saiu (404/410) é apagado
// Bloquear e desbloquear um contato, pela ficha do lead
const bloqueio = require('../lib/bloqueio.js')({ supa, ler, gravar, atualizarConv, leadsDoFone, setEtapa, hist, avisarTelas, erroMeta, naoLidasApagar,
  semLembretes: async wa => { await semLembretes(wa); await supa(`/images?key=eq.${encodeURIComponent(panChave(wa))}`, { method: 'DELETE' }); },
  graphUrl: `${GRAPH}/${WA_PHONE_ID}/block_users`, token: WA_TOKEN });

const telegram = require('../lib/telegram.js')({ ler, gravar });
// naTela: é para a clínica chamar alguém. Além da notificação, fica um cartão na tela de quem está com o sistema aberto, em qualquer aparelho,
// até alguém fechar ou abrir a conversa (Dr. Cádes, 28/12/2026). Linhas aviso:<tag>, lidas por mktAvisosConferir no index.html; valem 24 horas
const AVISO_TELA = 'aviso:';
async function guardarAviso({ titulo, texto, wa, tag }) {
  const agora = Date.now(), chave = AVISO_TELA + (tag || agora);
  await gravar(chave, { id: chave, titulo, texto, wa, em: agora }, agora);
  await avisarTelas([wa]);
  await supa(`/images?key=like.${encodeURIComponent(AVISO_TELA)}%25&created_at=lt.${agora - DIA}`, { method: 'DELETE' });
}
async function avisarAparelhos({ naTela, ...dados }) {
  if (naTela) await guardarAviso(dados).catch(e => console.error('aviso', e.message));
  const naoLidas = await naoLidasContar().catch(() => null);
  if (naoLidas !== null) dados = { ...dados, naoLidas };
  const noTelegram = dados.som === 'caixa' ? telegram.avisar(dados.tag === 'teste' ? '🔔 Teste de lead novo' : '🆕 Novo lead! Abra o sistema para ver a conversa') : null;
  const subs = await lerPrefixo('push:sub:').catch(() => []);
  const st = await Promise.all(subs.map(async s => {
    try {
      const code = await mandarPush(s, dados);
      if (code === 404 || code === 410) await supa(`/images?key=eq.${encodeURIComponent(pushChave(s.endpoint))}`, { method: 'DELETE' }).catch(() => {});
      return code;
    } catch (e) { console.error('push', e.message); return 0; }
  }));
  return { aparelhos: subs.length, resultados: st, ...(noTelegram ? { telegram: await noTelegram } : {}) };
}

function lerCorpo(req) {
  return new Promise((ok, erro) => {
    const partes = [];
    req.on('data', c => partes.push(c));
    req.on('end', () => ok(Buffer.concat(partes)));
    req.on('error', erro);
  });
}
const iguais = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const q = req.query || {};
  // "Aquecer": o sistema chama isto ao abrir uma conversa, para a função já estar acordada na hora de enviar
  if (req.method === 'GET' && q.ping !== undefined) return res.status(200).json({ ok: true });
  try {
    if (req.method === 'GET' && q.telegram !== undefined) return res.status(200).json(await telegram.conferir());
    // Verificação do webhook pela Meta
    if (req.method === 'GET' && q['hub.mode']) {
      if (q['hub.mode'] === 'subscribe' && VERIFY && iguais(q['hub.verify_token'] || '', VERIFY)) return res.status(200).send(String(q['hub.challenge'] || ''));
      return res.status(403).send('Token de verificação errado');
    }
    const sistema = CHAVE && iguais(req.headers['x-sistema-chave'] || q.k || '', CHAVE);
    // Situação da ligação (o sistema mostra o que falta configurar)
    if (req.method === 'GET' && q.status !== undefined) {
      if (!sistema) return res.status(401).json({ erro: 'Chave do sistema errada' });
      const falta = Object.entries({ SUPABASE_URL: SUPA_URL, SUPABASE_SERVICE_KEY: SUPA_KEY, WHATSAPP_TOKEN: WA_TOKEN, WHATSAPP_PHONE_ID: WA_PHONE_ID,
        WHATSAPP_APP_SECRET: APP_SECRET, WHATSAPP_VERIFY_TOKEN: VERIFY }).filter(([, v]) => !v).map(([k]) => k);
      let numero = null;
      if (!falta.includes('WHATSAPP_TOKEN') && !falta.includes('WHATSAPP_PHONE_ID')) {
        try { const n = await graph(`/${WA_PHONE_ID}?fields=display_phone_number,verified_name,name_status,quality_rating,messaging_limit_tier`); numero = n; }
        catch (e) { numero = { erro: e.message }; }
      }
      return res.status(200).json({ ok: !falta.length && numero && !numero.erro, falta, numero, ia: !!process.env.ANTHROPIC_API_KEY });
    }
    // Agendador (Supabase, a cada minuto). Sem chave de propósito: só manda o que já está vencido, nunca duas vezes, e não devolve dado de ninguém
    if (req.method === 'GET' && q.tick !== undefined) {
      await tick();
      return res.status(200).json({ ok: true });
    }
    // Situação na Meta dos modelos do "Chamar de novo" (nenhum dado de paciente)
    if (req.method === 'GET' && q.modelos !== undefined) {
      const feito = await ler('config:modelos_chamar') || {};
      let st = {}, erro = ''; try { st = await modelosStatus(); } catch (e) { erro = e.message; }
      return res.status(200).json({ ...(erro ? { erro } : {}), modelos: Object.fromEntries(MODELOS.map(m => {
        const s = st[m.nome] || { st: 'FALTA', ...(feito[m.nome]?.erro ? { erro: feito[m.nome].erro } : {}) };
        return [CHAMAR.includes(m) ? m.id : m.nome, m.antes && s.st !== 'APPROVED' && st[m.antes.nome] ? { ...st[m.antes.nome], antes: true, novo: s } : s]; // antes: ainda sai a versão anterior
      })) });
    }
    // Resultado das tarefas pontuais, sem dado de ninguém: só o andamento e se a mensagem chegou
    if (req.method === 'GET' && q.pontuais !== undefined) {
      const saida = {};
      for (const p of PONTUAIS) {
        const x = await ler('pontual:' + p.id), msg = x?.id && (await ler(x.ck))?.msgs?.find(y => y.id === x.id);
        const depois = p.seguirTomo && x?.ck ? ((await ler(x.ck))?.msgs || []).filter(y => y.passo === 'panquando').map(y => y.status) : null;
        saida[p.id] = x ? { ...(depois ? { depois } : {}), st: x.st.replace(/\d{5,}/g, '#').slice(0, 120), em: x.em, ...(x.n && !(p.levantar && Date.now() > p.ate) ? { n: x.n } : {}), ...(msg ? { entrega: msg.status } : {}) } : null;
      }
      saida.metaEventos = (await supa(`/images?select=data&key=like.${encodeURIComponent('meta:evento:')}%25&order=created_at.desc&limit=5`) || []).map(r => parse(r.data)); // os últimos avisos à Meta: hora e resposta
      return res.status(200).json(saida);
    }
    // Prova da IA com perguntas inventadas: uma vez por versão da IA, não por publicação (a linha gravada antes de rodar segura as repetições)
    if (req.method === 'GET' && q.iateste !== undefined) {
      const cfg = (await lerCfg()) || {}, n = noiteCfg(cfg), soProtocolo = q.iateste === 'protocolo', soLeitura = q.iateste === 'leitura', ck = (soLeitura ? 'ia:teste:leit:' + LEITURAS.length + ':' : soProtocolo ? 'ia:teste:prot:' : 'ia:teste:v:') + iaProvaVersao(n);
      if (!iaLigada(cfg)) return res.status(200).json({ ok: false, erro: 'IA desligada' });
      const feito = await ler(ck);
      if (feito) return res.status(200).json(feito);
      try { await supa('/images', { method: 'POST', prefer: 'return=minimal', body: JSON.stringify({ key: ck, data: JSON.stringify({ ok: false, rodando: true }), created_at: Date.now() }) }); }
      catch { return res.status(200).json({ ok: false, rodando: true }); }
      if (soLeitura) { await iaAquecer(n); const saida = { ok: true, em: Date.now(), casos: await iaProvarLeitura(n) }; await gravar(ck, saida); return res.status(200).json(saida); }
      if (soProtocolo) { const saida = { ok: true, em: Date.now(), casos: await iaProvarProtocolo(n) }; await gravar(ck, saida); return res.status(200).json(saida); }
      await iaAquecer(n);
      const [retomadas, casos, conversa, conversa2, conversa3] = await Promise.all([iaProvarRetomar(n), iaProvar(n), iaSimular(n), iaSimular(n, CONVERSA2), iaSimular(n, CONVERSA3)]), saida = { ok: true, em: Date.now(), retomadas, casos, conversa, conversa2, conversa3 };
      await gravar(ck, saida);
      return res.status(200).json(saida);
    }
    if (req.method === 'GET' && q.tarefateste !== undefined) {
      const ck = 'ia:teste:tarefa:' + tarefaVersao, feito = await ler(ck);
      if (feito || !process.env.ANTHROPIC_API_KEY) return res.status(200).json(feito || { ok: false });
      try { await supa('/images', { method: 'POST', prefer: 'return=minimal', body: JSON.stringify({ key: ck, data: JSON.stringify({ ok: false, rodando: true }), created_at: Date.now() }) }); }
      catch { return res.status(200).json({ ok: false, rodando: true }); }
      const saida = { ok: true, em: Date.now(), casos: await tarefaProvar(Date.now()) };
      await gravar(ck, saida);
      return res.status(200).json(saida);
    }
    if (req.method === 'GET' && q.recadoteste !== undefined) {
      const ck = 'ia:teste:recado:' + recadoVersao, feito = await ler(ck);
      if (feito || !process.env.ANTHROPIC_API_KEY) return res.status(200).json(feito || { ok: false });
      try { await supa('/images', { method: 'POST', prefer: 'return=minimal', body: JSON.stringify({ key: ck, data: JSON.stringify({ ok: false, rodando: true }), created_at: Date.now() }) }); }
      catch { return res.status(200).json({ ok: false, rodando: true }); }
      const saida = { ok: true, em: Date.now(), casos: await recadoProvar() };
      await gravar(ck, saida);
      return res.status(200).json(saida);
    }
    if (req.method === 'GET' && q.vapid !== undefined) {
      if (!sistema) return res.status(401).json({ erro: 'Chave do sistema errada' });
      return res.status(200).json({ ok: true, chave: (await vapid()).publica });
    }
    if (req.method === 'GET' && q.perfil !== undefined) {
      if (!sistema) return res.status(401).json({ erro: 'Chave do sistema errada' });
      return res.status(200).json({ ok: true, perfil: await lerPerfil() });
    }
    // Imagem do anúncio que o lead clicou (cópia guardada; sem cópia, a arte publicada em /anuncios)
    if (req.method === 'GET' && q.anuncio) {
      if (!sistema) return res.status(401).send('Chave do sistema errada');
      const id = String(q.anuncio);
      if (!/^\d{5,30}$/.test(id)) return res.status(400).send('Anúncio inválido');
      const img = await ler(`anuncio:${id}`);
      if (!img?.b64) { res.setHeader('Location', `/anuncios/${id}.jpg`); return res.status(302).send(''); }
      res.setHeader('Content-Type', img.mime);
      res.setHeader('Cache-Control', 'private, max-age=86400');
      return res.status(200).send(Buffer.from(img.b64, 'base64'));
    }
    // Foto/áudio/documento recebido (o sistema mostra pela Vercel, porque precisa do token)
    if (req.method === 'GET' && q.midia) {
      if (!sistema) return res.status(401).send('Chave do sistema errada');
      if (!/^\d{5,30}$/.test(String(q.midia))) return res.status(400).send('Mídia inválida');
      const info = await graph(`/${q.midia}`);
      const r = await fetch(info.url, { headers: { Authorization: `Bearer ${WA_TOKEN}` } });
      if (!r.ok) return res.status(502).send('Não foi possível baixar a mídia');
      res.setHeader('Content-Type', info.mime_type || r.headers.get('content-type') || 'application/octet-stream');
      res.setHeader('Cache-Control', 'private, max-age=86400');
      // A Vercel recusa resposta inteira acima de 4,5 MB (tomografia em PDF passa disso): arquivo grande vai aos pedaços
      if (Number(r.headers.get('content-length') || info.file_size) > 4e6) {
        res.statusCode = 200;
        return await require('stream/promises').pipeline(require('stream').Readable.fromWeb(r.body), res);
      }
      return res.status(200).send(Buffer.from(await r.arrayBuffer()));
    }
    if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido' });

    const bruto = await lerCorpo(req);
    // Envio pelo sistema
    if (req.headers['x-sistema-chave'] !== undefined) {
      if (!sistema) return res.status(401).json({ erro: 'Chave do sistema errada' });
      if (!WA_TOKEN || !WA_PHONE_ID) return res.status(500).json({ erro: 'Falta WHATSAPP_TOKEN ou WHATSAPP_PHONE_ID na Vercel' });
      const b = parse(bruto.toString('utf8')) || {};
      if (b.apagarConversa) {
        const d = digitos(b.apagarConversa);
        if (d.length < 10) return res.status(400).json({ erro: 'Número inválido' });
        await supa(`/images?key=eq.${encodeURIComponent('wa:conv:' + d)}`, { method: 'DELETE' });
        await naoLidasApagar(d, Date.now());
        return res.status(200).json({ ok: true });
      }
      // Apaga uma mensagem só do sistema (a API da Meta não apaga no celular do paciente). Fica a casca, sem o conteúdo: se
      // ela sumisse, o atendimento automático acharia que ninguém da clínica escreveu e voltaria a responder sozinho.
      if (b.apagarMsg) {
        const d = digitos(b.apagarMsg.wa), id = String(b.apagarMsg.id || '');
        if (d.length < 10 || !id) return res.status(400).json({ erro: 'Mensagem inválida' });
        let achou = false;
        await atualizarConv('wa:conv:' + d, c => {
          const i = (c.msgs || []).findIndex(m => m.id === id);
          achou = i >= 0;
          if (!achou || c.msgs[i].apagada) return false;
          const { de, em, tipo, status, auto, botao, passo, noite, segue, lembrete } = c.msgs[i];
          c.msgs[i] = JSON.parse(JSON.stringify({ id, de, em, tipo, status, auto, botao, passo, noite, segue, lembrete, texto: '', apagada: Date.now() }));
          for (const m of c.msgs) if (m.resp?.id === id) m.resp.texto = 'Mensagem apagada';
        });
        if (!achou) return res.status(404).json({ erro: 'Mensagem não encontrada' });
        await avisarTelas([d]);
        return res.status(200).json({ ok: true });
      }
      if (b.follow) {
        const x = await followPedido(b.follow);
        await avisarTelas([digitos(b.follow.wa)]);
        return res.status(200).json({ ok: true, ...x });
      }
      if (b.tarefa) {
        const x = await tarefaPedido(b.tarefa), wa = digitos(b.tarefa.interpretar ? '' : b.tarefa.wa || b.tarefa.criar?.wa);
        if (wa) await avisarTelas([wa]);
        return res.status(200).json({ ok: true, ...x });
      }
      if (b.recado) {
        const x = await recadoPedido(b.recado);
        if (b.recado.enviar) await avisarTelas([digitos(b.recado.enviar.wa)]);
        return res.status(200).json({ ok: true, ...x });
      }
      if (b.automatico) {
        const x = await conversaAutomatico(digitos(b.automatico.wa), !!b.automatico.ligar);
        return res.status(x.erro ? 400 : 200).json(x);
      }
      if (b.bloqueio) return res.status(200).json({ ok: true, ...(await bloqueio.trocar(b.bloqueio)) });
      if (b.perfil) return res.status(200).json({ ok: true, ...(await salvarPerfil(b.perfil)) });
      if (b.push) {
        const p = b.push;
        if (p.inscrever) {
          const sub = p.inscrever;
          if (!/^https:\/\//.test(sub?.endpoint || '') || !sub.keys?.p256dh || !sub.keys?.auth) return res.status(400).json({ erro: 'Inscrição inválida' });
          await gravar(pushChave(sub.endpoint), { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, aparelho: String(p.aparelho || '').slice(0, 80), em: new Date().toISOString() });
          return res.status(200).json({ ok: true });
        }
        if (p.remover) { await supa(`/images?key=eq.${encodeURIComponent(pushChave(p.remover))}`, { method: 'DELETE' }); return res.status(200).json({ ok: true }); }
        if (p.telegram) {
          const x = await telegram.pedido(p.telegram, `https://${req.headers['x-forwarded-host'] || req.headers.host}/sons/caixa-registradora.mp3`);
          return res.status(x.erro ? 400 : 200).json(x);
        }
        if (p.testar) return res.status(200).json({ ok: true, ...(await avisarAparelhos({ titulo: '🔔 Teste de aviso', texto: 'Assim você vai saber quando chegar mensagem ou lead novo.', tag: 'teste', som: 'caixa' })) });
        return res.status(400).json({ erro: 'Pedido inválido' });
      }
      if (b.pedaco) { await arqPedaco(b.pedaco); return res.status(200).json({ ok: true }); }
      if (b.chamar) return res.status(200).json({ ok: true, ...(await chamarDeNovo(b)) });
      const enviada = await enviar(b);
      // Pedido da panorâmica enviado: em 1 minuto o sistema pergunta que dia ele vai fazer (lib/panoramica.js)
      if (b.leadId && panPedido(b)) await panMarcar(enviada.wa, b.leadId, { pan: 'perguntar', em: Date.now() + 60000, pedido: Date.now() }).catch(e => console.error('pan', e.message));
      return res.status(200).json({ ok: true, ...enviada });
    }
    // Webhook da Meta: confere a assinatura antes de gravar qualquer coisa
    if (!APP_SECRET || !SUPA_URL || !SUPA_KEY) return res.status(500).send('WhatsApp ainda não configurado na Vercel');
    const assin = String(req.headers['x-hub-signature-256'] || '');
    const esperado = 'sha256=' + crypto.createHmac('sha256', APP_SECRET).update(bruto).digest('hex');
    if (!iguais(assin, esperado)) return res.status(401).send('Assinatura inválida');
    const corpo = parse(bruto.toString('utf8')) || {};
    for (const e of corpo.entry || []) for (const c of e.changes || []) if (c.field === 'messages' && c.value) await receber(c.value);
    return res.status(200).send('ok');
  } catch (e) {
    console.error(e);
    return res.status(req.method === 'POST' && req.headers['x-sistema-chave'] !== undefined ? 400 : 500).json({ erro: e.message || 'Erro' });
  }
};

// A assinatura da Meta é conferida no corpo original: a Vercel não deve interpretar o corpo antes
module.exports.config = { api: { bodyParser: false } };
