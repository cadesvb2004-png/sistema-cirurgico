// Fotos de um trabalho para o laboratório ver pelo link enviado no WhatsApp (gestão de próteses).
// Só entrega o que está no link: código aleatório de 48 caracteres, com data para vencer. O nome do paciente não sai daqui.
const URL_ = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = process.env.SUPABASE_SERVICE_KEY || '';

async function ler(key) {
  const r = await fetch(`${URL_}/rest/v1/images?select=data&key=eq.${encodeURIComponent(key)}&limit=1`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
  if (!r.ok) throw new Error(`Supabase ${r.status}`);
  return (await r.json())?.[0]?.data ?? null;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') return res.status(405).json({ erro: 'Método não permitido' });
  if (!URL_ || !KEY) return res.status(500).json({ erro: 'Fotos ainda não configuradas na Vercel.' });
  try {
    const { t, i } = req.query;
    const bruto = typeof t === 'string' && /^[a-f0-9]{48}$/.test(t) ? await ler(`protlink:${t}`) : null;
    if (!bruto) return res.status(404).json({ erro: 'Link inválido ou cancelado.' });
    const link = JSON.parse(bruto);
    if (!(link.expira > Date.now())) return res.status(410).json({ erro: 'Este link venceu. Peça um novo ao consultório.' });
    if (i === undefined) return res.status(200).json({ os: link.os, trabalho: link.trabalho, expira: link.expira, quantas: link.fotos.length });
    const chave = /^\d{1,2}$/.test(i) ? link.fotos[Number(i)] : null;
    const m = chave?.startsWith('protfoto:') && /^data:(image\/jpeg);base64,(.+)$/.exec(await ler(chave) || '');
    if (!m) return res.status(404).json({ erro: 'Foto não encontrada.' });
    res.setHeader('Content-Type', m[1]);
    res.setHeader('Content-Disposition', `${req.query.baixar ? 'attachment' : 'inline'}; filename="OS-${link.os}-foto-${Number(i) + 1}.jpg"`);
    return res.status(200).send(Buffer.from(m[2], 'base64'));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ erro: 'Não foi possível abrir agora. Tente de novo em instantes.' });
  }
};
