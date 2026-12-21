// Assinatura do paciente pelo celular (link enviado pelo WhatsApp).
// Roda na Vercel. A chave do Supabase fica só nas variáveis de ambiente da Vercel
// (SUPABASE_URL e SUPABASE_SERVICE_KEY), nunca no navegador do paciente.
// O paciente só consegue ler e responder o pedido do próprio link (token aleatório).
const crypto = require('crypto');

const URL_ = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = process.env.SUPABASE_SERVICE_KEY || '';

async function supa(path, opts = {}) {
  const r = await fetch(`${URL_}/rest/v1${path}`, {
    method: opts.method || 'GET',
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: opts.prefer || 'return=minimal' },
    body: opts.body
  });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${await r.text()}`);
  return (r.headers.get('content-type') || '').includes('json') && r.status !== 204 ? r.json() : null;
}
async function ler(key) {
  const rows = await supa(`/images?select=data&key=eq.${encodeURIComponent(key)}&limit=1`);
  if (!rows || !rows.length) return null;
  try { return JSON.parse(rows[0].data); } catch (_) { return null; }
}
async function gravar(key, obj) {
  await supa('/images', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: JSON.stringify({ key, data: JSON.stringify(obj), created_at: Date.now() }) });
}
const tokenOk = t => typeof t === 'string' && /^[a-f0-9]{32,64}$/.test(t);
const imagemOk = (v, max) => typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v) && v.length <= max;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!URL_ || !KEY) return res.status(500).json({ erro: 'Assinatura ainda não configurada na Vercel (SUPABASE_URL e SUPABASE_SERVICE_KEY).' });
  try {
    const t = req.method === 'GET' ? req.query.t : (req.body || {}).t;
    if (!tokenOk(t)) return res.status(400).json({ erro: 'Link inválido.' });
    const pedido = await ler(`assin:req:${t}`);
    if (!pedido) return res.status(404).json({ erro: 'Link inválido ou cancelado.' });

    if (req.method === 'GET') {
      return res.status(200).json({ pacienteNome: pedido.pacienteNome, pacienteCpf: pedido.pacienteCpf, titulo: pedido.titulo, texto: pedido.texto, documentoHtml: pedido.documentoHtml || null, status: pedido.status, assinadoEm: pedido.assinadoEm || null });
    }
    if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido' });
    if (pedido.status === 'assinado') return res.status(409).json({ erro: 'Este documento já foi assinado.', assinadoEm: pedido.assinadoEm });

    const b = req.body || {};
    if (!imagemOk(b.selfie, 700000)) return res.status(400).json({ erro: 'Tire a selfie antes de assinar.' });
    if (!imagemOk(b.rubrica, 400000)) return res.status(400).json({ erro: 'Faça a sua rubrica antes de assinar.' });
    if (b.concordo !== true) return res.status(400).json({ erro: 'Marque a confirmação antes de assinar.' });

    const assinadoEm = new Date().toISOString(); // hora do servidor (não depende do relógio do celular)
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
    const geo = b.geo && typeof b.geo.lat === 'number' && typeof b.geo.lng === 'number'
      ? { lat: b.geo.lat, lng: b.geo.lng, precisao: Math.round(Number(b.geo.precisao) || 0) }
      : { negada: true, motivo: String((b.geo && b.geo.erro) || 'não informada').slice(0, 120) };
    const dispositivo = String(req.headers['user-agent'] || '').slice(0, 300);
    const cidade = [req.headers['x-vercel-ip-city'], req.headers['x-vercel-ip-country-region']].filter(Boolean).map(decodeURIComponent).join(' - ');
    // Código de verificação: SHA-256 do texto aceito + imagens + dados do momento da assinatura
    const hash = crypto.createHash('sha256').update([t, pedido.texto, pedido.documentoHtml || '', assinadoEm, ip, JSON.stringify(geo), dispositivo, b.selfie, b.rubrica].join('|')).digest('hex');
    const documentoHash = pedido.documentoHtml ? crypto.createHash('sha256').update(pedido.documentoHtml).digest('hex') : null;
    const resposta = { token: t, documentoHash, assinadoEm, ip, cidadeIp: cidade || null, geo, dispositivo, selfie: b.selfie, rubrica: b.rubrica, hash, texto: pedido.texto };
    await gravar(`assin:resp:${t}`, resposta);
    await gravar(`assin:req:${t}`, { ...pedido, status: 'assinado', assinadoEm });
    return res.status(200).json({ ok: true, assinadoEm, codigo: hash.slice(0, 16).toUpperCase().match(/.{4}/g).join('-') });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ erro: 'Não foi possível concluir. Tente de novo em instantes.' });
  }
};
