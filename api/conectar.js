// Guarda o "código de conexão" deste aparelho num cookie HttpOnly de longa duração,
// para o Safari do iPhone não pedir as chaves de novo (o Safari apaga o localStorage
// de sites sem uso e trata cookies criados por script com prazo curto).
// O cookie só é enviado para /api/conectar (Path) e não é gravado em nenhum lugar no servidor.
const NOME = 'cv_conexao';
const MAX_AGE = 400 * 24 * 3600; // limite máximo aceito pelos navegadores

function lerCookie(req) {
  const c = req.headers.cookie || '';
  const m = c.split(/;\s*/).find(x => x.startsWith(NOME + '='));
  return m ? decodeURIComponent(m.slice(NOME.length + 1)) : '';
}
function cookie(valor, maxAge) {
  return `${NOME}=${encodeURIComponent(valor)}; Path=/api/conectar; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
}
async function corpo(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (_) { return {}; } }
  const partes = [];
  for await (const p of req) partes.push(p);
  try { return JSON.parse(Buffer.concat(partes).toString('utf8') || '{}'); } catch (_) { return {}; }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  // Só aceita chamadas do próprio site
  const origem = req.headers.origin;
  if (origem && origem !== `https://${req.headers.host}`) return res.status(403).json({ erro: 'origem' });
  if (req.method === 'GET') {
    const v = lerCookie(req);
    return res.status(200).json({ codigo: v.startsWith('CV1.') ? v : '' });
  }
  if (req.method === 'POST') {
    const b = await corpo(req);
    const v = String(b.codigo || '');
    if (!v.startsWith('CV1.') || v.length > 3800) return res.status(400).json({ erro: 'codigo' });
    res.setHeader('Set-Cookie', cookie(v, MAX_AGE));
    return res.status(200).json({ ok: true });
  }
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', cookie('', 0));
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ erro: 'método' });
};
