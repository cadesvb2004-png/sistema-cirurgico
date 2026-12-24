// Orçamento ditado: recebe o texto que o doutor falou e devolve os procedimentos organizados. A conta é feita na tela (/orcamento-conta.js).
// Só atende o sistema: exige o cabeçalho x-sistema-chave (a mesma chave do WhatsApp), e há um limite de chamadas por dia, para ninguém gastar os créditos da IA.
// Variáveis na Vercel (já existem): ANTHROPIC_API_KEY, WHATSAPP_SISTEMA_CHAVE, SUPABASE_URL, SUPABASE_SERVICE_KEY.
const crypto = require('crypto');
const { modelo } = require('../conhecimento-ia.json');
const { limpar, conferirValores, pedido } = require('../lib/orcamento-ia.js');
const { versao, provar } = require('../lib/orcamento-teste.js');

const SUPA_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPA_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const CHAVE = process.env.WHATSAPP_SISTEMA_CHAVE || '';
const MAX_DIA = 150, MAX_TEXTO = 4000;
// US$ por milhão de tokens do Claude Haiku 5.5 (dezembro de 2026); leitura do cache custa um décimo e a gravação, 25% a mais
const PRECO = { entrada: 0.10, saida: 0.50 };
const custoUsd = u => ((u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) * 1.25 + (u.cache_read_input_tokens || 0) * 0.1) * PRECO.entrada / 1e6 + (u.output_tokens || 0) * PRECO.saida / 1e6;

const iguais = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
async function supa(path, opts = {}) {
  const r = await fetch(`${SUPA_URL}/rest/v1${path}`, { ...opts, headers: { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' } });
  if (!r.ok) throw new Error('Supabase ' + r.status);
  return r.status !== 204 && (r.headers.get('content-type') || '').includes('json') ? r.json() : null;
}
// Uso do dia, em ia:orcamento:<dia>: quantas chamadas e quanto custaram
async function uso(chave, somar) {
  const rows = await supa(`/images?select=data&key=eq.${encodeURIComponent(chave)}&limit=1`);
  const d = rows?.[0]?.data, x = { n: 0, usd: 0, ...(d ? (typeof d === 'string' ? JSON.parse(d) : d) : {}) };
  if (!somar) return x;
  const novo = { n: x.n + (somar.n || 0), usd: x.usd + (somar.usd || 0) };
  await supa('/images', { method: 'POST', body: JSON.stringify({ key: chave, data: JSON.stringify(novo), created_at: Date.now() }) });
  return novo;
}

async function chamar(corpo) {
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: AbortSignal.timeout(25000), body: JSON.stringify(corpo),
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2026-10-21' } });
  if (!r.ok) {
    const t = await r.text();
    console.error('orcamento IA', r.status, t.slice(0, 300));
    const e = new Error(/credit balance/i.test(t) ? 'Os créditos da IA acabaram. Coloque mais créditos na conta da Anthropic.' : 'A IA não respondeu agora. Tente de novo.');
    e.repetir = r.status === 429 || r.status >= 500;
    throw e;
  }
  return r.json();
}

// Uma ida à IA (com uma segunda tentativa) já conferida
async function montar(corpo, texto, atual) {
  let usd = 0;
  for (let i = 0; i < 2; i++) {
    try {
      const j = await chamar(corpo);
      usd += custoUsd(j.usage || {});
      if (j.stop_reason === 'end_turn') return { usd, orcamento: conferirValores(limpar(JSON.parse((j.content || []).filter(x => x.type === 'text').map(x => x.text).join(''))), texto, atual) };
    } catch (e) { if (i || e.repetir === false) throw e; }
  }
  throw new Error('A IA não conseguiu montar o orçamento. Tente ditar de outro jeito.');
}
// Prova com falas inventadas: uma vez por versão das regras (a linha gravada antes de rodar segura as repetições)
async function prova(res) {
  const chave = 'ia:teste:orcamento:' + versao(modelo), rows = await supa(`/images?select=data&key=eq.${encodeURIComponent(chave)}&limit=1`), d = rows?.[0]?.data;
  if (d) return res.status(200).json(typeof d === 'string' ? JSON.parse(d) : d);
  const r = await fetch(`${SUPA_URL}/rest/v1/images`, { method: 'POST', body: JSON.stringify({ key: chave, data: JSON.stringify({ ok: false, rodando: true }), created_at: Date.now() }),
    headers: { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' } });
  if (!r.ok) return res.status(200).json({ ok: false, rodando: true });
  const casos = await provar((texto, atual) => montar(pedido({ modelo, texto, atual }), texto, atual)), saida = { ok: true, em: Date.now(), usd: casos.reduce((s, c) => s + (c.usd || 0), 0), casos };
  await supa('/images', { method: 'POST', body: JSON.stringify({ key: chave, data: JSON.stringify(saida), created_at: Date.now() }) });
  return res.status(200).json(saida);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET' && req.query?.teste !== undefined && process.env.ANTHROPIC_API_KEY) {
    try { return await prova(res); } catch (e) { console.error(e); return res.status(500).json({ erro: 'A prova falhou' }); }
  }
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido' });
  if (!CHAVE || !iguais(req.headers['x-sistema-chave'] || '', CHAVE)) return res.status(401).json({ erro: 'Chave do sistema errada' });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ erro: 'Falta a chave da IA na Vercel' });
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const texto = String(b.texto || '').trim();
    if (!texto) return res.status(400).json({ erro: 'Dite ou escreva os procedimentos' });
    if (texto.length > MAX_TEXTO) return res.status(400).json({ erro: `Texto comprido demais (máximo de ${MAX_TEXTO} letras)` });
    const chave = 'ia:orcamento:' + new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
    if ((await uso(chave, { n: 1 })).n > MAX_DIA) return res.status(429).json({ erro: `Limite de ${MAX_DIA} usos da IA por dia atingido. Volta amanhã.` });
    const atual = b.atual?.opcoes?.length ? limpar(b.atual) : null, corpo = pedido({ modelo, texto, atual, guardados: b.guardados });
    const { orcamento, usd } = await montar(corpo, texto, atual);
    if (usd) await uso(chave, { usd }).catch(e => console.error('uso', e.message));
    return res.status(200).json({ ok: true, orcamento, usd });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ erro: e.name === 'TimeoutError' ? 'A IA demorou demais. Tente de novo.' : e.message || 'Erro' });
  }
};
