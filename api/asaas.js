// Boletos registrados no Asaas, ligados ao Financeiro do paciente. Roda na Vercel.
//
// A chave do Asaas fica só aqui (variável ASAAS_API_KEY na Vercel), nunca no navegador
// nem no repositório. O sistema chama este endereço com o cabeçalho x-sistema-chave,
// a mesma senha de WHATSAPP_SISTEMA_CHAVE (ou SISTEMA_CHAVE, se existir).
//
// Variáveis na Vercel:
//   ASAAS_API_KEY   chave da conta (a do sandbox começa com $aact_hmlg_ ...)
//   ASAAS_AMBIENTE  "producao" para cobrar de verdade; qualquer outro valor (ou vazio) usa o sandbox
//
// Pedidos (POST JSON):
//   { acao: 'emitir', pagador: {nome, cpf, email, telefone, cep, endereco}, boletos: [{ref, valor, desconto, vencimento, descricao, id?}] }
//   desconto = desconto de pontualidade em R$ (vale até o vencimento)
//   { acao: 'consultar', ids: ['pay_...'] }
// GET ?status=1 -> diz se a chave está configurada e em qual ambiente.
//
// Aviso automático (webhook): o Asaas chama este mesmo endereço quando uma cobrança muda
// (paga, confirmada, vencida, apagada...), com o cabeçalho asaas-access-token = ASAAS_WEBHOOK_TOKEN
// (senha que você inventa e coloca nos dois lados). O aviso fica gravado no Supabase na chave
// asaas:pag:<identificador externo> e o sistema dá baixa sozinho na parcela.
// Usa SUPABASE_URL e SUPABASE_SERVICE_KEY, que já existem na Vercel.
const crypto = require('crypto');

const KEY = process.env.ASAAS_API_KEY || '';
const PRODUCAO = String(process.env.ASAAS_AMBIENTE || '').toLowerCase() === 'producao';
const BASE = PRODUCAO ? 'https://api.asaas.com/v3' : 'https://api-sandbox.asaas.com/v3';
const CHAVE = process.env.SISTEMA_CHAVE || process.env.WHATSAPP_SISTEMA_CHAVE || '';
const MULTA_PCT = 2, JUROS_MES_PCT = 1; // iguais à cláusula 6 do contrato
const WEBHOOK_TOKEN = process.env.ASAAS_WEBHOOK_TOKEN || '';
const SUPA_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPA_KEY = process.env.SUPABASE_SERVICE_KEY || '';

async function gravarAviso(key, obj) {
  const r = await fetch(`${SUPA_URL}/rest/v1/images`, {
    method: 'POST',
    headers: { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ key, data: JSON.stringify(obj), created_at: Date.now() })
  });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${await r.text()}`);
}

async function webhook(req, res) {
  if (!WEBHOOK_TOKEN || !iguais(req.headers['asaas-access-token'] || '', WEBHOOK_TOKEN)) return res.status(401).json({ erro: 'Token do webhook errado' });
  if (!SUPA_URL || !SUPA_KEY) return res.status(500).json({ erro: 'Falta SUPABASE_URL ou SUPABASE_SERVICE_KEY na Vercel' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const pay = b.payment;
  // Só cobranças criadas pelo sistema (identificador externo orc_...:parte:parcela ou avt_... dos avulsos)
  if (!pay || !/^(orc|avt)_[\w]+:\d+:\d+$/.test(pay.externalReference || '')) return res.status(200).json({ ok: true, ignorado: true });
  await gravarAviso(`asaas:pag:${pay.externalReference}`, {
    id: pay.id, ref: pay.externalReference, evento: String(b.event || ''), status: pay.status, valor: pay.value, liquido: pay.netValue,
    vencimento: pay.dueDate, pagoEm: pay.clientPaymentDate || pay.paymentDate || null, creditoEm: pay.creditDate || null,
    url: pay.bankSlipUrl || null, ambiente: PRODUCAO ? 'producao' : 'sandbox', em: new Date().toISOString()
  });
  return res.status(200).json({ ok: true });
}

function iguais(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
const digitos = v => String(v || '').replace(/\D/g, '');
const dataOk = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));

async function asaas(path, opts = {}) {
  const r = await fetch(`${BASE}${path}`, {
    method: opts.method || 'GET',
    headers: { access_token: KEY, 'Content-Type': 'application/json', 'User-Agent': 'SistemaCirurgico/1.0' },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  const txt = await r.text();
  let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (_) {}
  if (!r.ok) {
    const msg = (j?.errors || []).map(e => e.description).filter(Boolean).join(' ') || txt || `HTTP ${r.status}`;
    const err = new Error(`Asaas: ${msg}`); err.status = r.status; throw err;
  }
  return j;
}

// Cliente do Asaas pelo CPF (cria se ainda não existir)
async function cliente(pg) {
  const cpf = digitos(pg.cpf);
  if (cpf.length !== 11 && cpf.length !== 14) throw new Error('CPF do pagador inválido: confira o CPF no orçamento');
  const achados = await asaas(`/customers?cpfCnpj=${cpf}&limit=1`);
  if (achados?.data?.length) return achados.data[0].id;
  const novo = await asaas('/customers', { method: 'POST', body: {
    name: String(pg.nome || '').slice(0, 120) || 'Paciente', cpfCnpj: cpf,
    email: pg.email || undefined, mobilePhone: digitos(pg.telefone) || undefined,
    postalCode: digitos(pg.cep) || undefined, address: pg.endereco ? String(pg.endereco).slice(0, 120) : undefined,
    notificationDisabled: true
  } });
  return novo.id;
}

async function resumo(pay) {
  let linha = null;
  if (pay.billingType === 'BOLETO' && ['PENDING', 'OVERDUE'].includes(pay.status)) {
    try { linha = await asaas(`/payments/${pay.id}/identificationField`); } catch (_) {}
  }
  return {
    id: pay.id, ref: pay.externalReference || null, status: pay.status, valor: pay.value, desconto: pay.discount?.value || 0, liquido: pay.netValue,
    vencimento: pay.dueDate, pagoEm: pay.clientPaymentDate || pay.paymentDate || null, creditoEm: pay.creditDate || null,
    url: pay.bankSlipUrl || null, fatura: pay.invoiceUrl || null, nossoNumero: linha?.nossoNumero || pay.nossoNumero || null,
    linha: linha?.identificationField || null, barras: linha?.barCode || null
  };
}

async function emitir(b) {
  const lista = Array.isArray(b.boletos) ? b.boletos.slice(0, 60) : [];
  if (!lista.length) throw new Error('Nenhum boleto para emitir');
  const customer = await cliente(b.pagador || {});
  const saida = [];
  for (const it of lista) {
    const valor = Math.round(Number(it.valor) * 100) / 100;
    if (!(valor >= 5)) throw new Error(`Valor inválido (${it.valor}): o Asaas aceita boletos a partir de R$ 5,00`);
    if (!dataOk(it.vencimento)) throw new Error('Vencimento inválido');
    const ref = String(it.ref || '').slice(0, 100);
    const desconto = Math.max(0, Math.round(Number(it.desconto || 0) * 100) / 100);
    const descontoBody = desconto > 0 && desconto < valor ? { value: desconto, dueDateLimitDays: 0, type: 'FIXED' } : { value: 0, dueDateLimitDays: 0, type: 'FIXED' };
    let pay = null;
    // Já emitido antes: reaproveita (e muda vencimento/valor quando é um boleto avulso com nova data)
    if (it.id && /^pay_[\w]+$/.test(it.id)) {
      try { pay = await asaas(`/payments/${it.id}`); } catch (_) { pay = null; }
      if (pay && (pay.deleted || !['PENDING', 'OVERDUE'].includes(pay.status))) { if (pay.deleted) pay = null; }
      else if (pay && (pay.dueDate !== it.vencimento || Math.abs(pay.value - valor) > 0.004 || Math.abs((pay.discount?.value || 0) - descontoBody.value) > 0.004)) {
        pay = await asaas(`/payments/${pay.id}`, { method: 'POST', body: { dueDate: it.vencimento, value: valor, description: it.descricao || undefined, discount: descontoBody } });
      }
    }
    if (!pay && ref) {
      const ach = await asaas(`/payments?externalReference=${encodeURIComponent(ref)}&limit=10`);
      pay = (ach?.data || []).find(x => !x.deleted && ['PENDING', 'OVERDUE'].includes(x.status) && x.customer === customer) || null;
      if (pay && (pay.dueDate !== it.vencimento || Math.abs(pay.value - valor) > 0.004 || Math.abs((pay.discount?.value || 0) - descontoBody.value) > 0.004)) {
        pay = await asaas(`/payments/${pay.id}`, { method: 'POST', body: { dueDate: it.vencimento, value: valor, description: it.descricao || undefined, discount: descontoBody } });
      }
    }
    if (!pay) {
      pay = await asaas('/payments', { method: 'POST', body: {
        customer, billingType: 'BOLETO', value: valor, dueDate: it.vencimento,
        description: String(it.descricao || '').slice(0, 500) || undefined, externalReference: ref || undefined,
        fine: { value: MULTA_PCT, type: 'PERCENTAGE' }, interest: { value: JUROS_MES_PCT }, discount: descontoBody
      } });
    }
    saida.push(await resumo(pay));
  }
  return saida;
}

async function consultar(b) {
  const ids = (Array.isArray(b.ids) ? b.ids : []).filter(id => /^pay_[\w]+$/.test(id)).slice(0, 100);
  const saida = [];
  for (const id of ids) {
    try { saida.push(await resumo(await asaas(`/payments/${id}`))); }
    catch (e) { saida.push({ id, erro: e.message }); }
  }
  return saida;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const q = req.query || {};
  if (req.method === 'POST' && req.headers['asaas-access-token'] !== undefined) {
    try { return await webhook(req, res); }
    catch (e) { console.error(e); return res.status(500).json({ erro: e.message }); }
  }
  const sistema = CHAVE && iguais(req.headers['x-sistema-chave'] || '', CHAVE);
  if (!sistema) return res.status(401).json({ erro: 'Chave do sistema errada' });
  const ambiente = PRODUCAO ? 'producao' : 'sandbox';
  try {
    if (req.method === 'GET' && q.status !== undefined) {
      if (!KEY) return res.status(200).json({ ok: false, ambiente, falta: ['ASAAS_API_KEY'] });
      const aviso = !!(WEBHOOK_TOKEN && SUPA_URL && SUPA_KEY);
      try {
        const conta = await asaas('/myAccount/commercialInfo');
        return res.status(200).json({ ok: true, ambiente, aviso, conta: { nome: conta?.name || conta?.companyName || null, cpfCnpj: conta?.cpfCnpj || null } });
      } catch (e) {
        try { await asaas('/customers?limit=1'); return res.status(200).json({ ok: true, ambiente, aviso, conta: null }); }
        catch (e2) { return res.status(200).json({ ok: false, ambiente, erro: e2.message }); }
      }
    }
    if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido' });
    if (!KEY) return res.status(500).json({ erro: 'Falta ASAAS_API_KEY na Vercel' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (b.acao === 'emitir') return res.status(200).json({ ok: true, ambiente, boletos: await emitir(b) });
    if (b.acao === 'consultar') return res.status(200).json({ ok: true, ambiente, boletos: await consultar(b) });
    return res.status(400).json({ erro: 'Pedido inválido' });
  } catch (e) {
    console.error(e);
    return res.status(400).json({ erro: e.message || 'Erro' });
  }
};
