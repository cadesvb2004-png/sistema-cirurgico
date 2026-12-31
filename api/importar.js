// Grava no sistema um cadastro que o Dr. Cádes mandou pronto (ex.: laboratório com a tabela em PDF), sem expor os preços no código aberto.
// O arquivo /importar/<id>.bin vai CIFRADO (AES-256-GCM). Só quem tem a chave consegue gravar, e só o que está dentro dele: nunca troca nem apaga o que já existe.
// Uma linha { key, ob } só preenche a observação da tabela de um laboratório já cadastrado, e só se ela ainda estiver vazia.
// Uma linha { key, de, n } troca o nome do laboratório de "de" para "n", e só se ele ainda se chamar "de".
const { createDecipheriv, createHash } = require('crypto');
const URL_ = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = process.env.SUPABASE_SERVICE_KEY || '';
const SITE = process.env.IMPORTAR_SITE || 'https://project-7ewt0.vercel.app';
const PODE = /^(prot:lab|protpdf):[\w:-]+$/;
const cab = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
const sha = s => createHash('sha256').update(s).digest('hex');

async function banco(caminho, op = {}) {
  const r = await fetch(`${URL_}/rest/v1/images${caminho}`, { ...op, headers: { ...cab, ...op.headers } });
  if (!r.ok && r.status !== 409) throw new Error(`Supabase ${r.status}`);
  return r;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido' });
  if (!URL_ || !KEY) return res.status(500).json({ erro: 'Não configurado.' });
  const { id, chave } = req.body || {};
  if (!/^[a-z0-9-]{3,40}$/.test(id || '') || !/^[a-f0-9]{64}$/.test(chave || '')) return res.status(404).json({ erro: 'Não encontrado.' });
  let linhas;
  try {
    const r = await fetch(`${SITE}/importar/${id}.bin`);
    if (!r.ok) throw new Error('sem arquivo');
    const b = Buffer.from(await r.arrayBuffer()), d = createDecipheriv('aes-256-gcm', Buffer.from(chave, 'hex'), b.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(b.subarray(12, 28));
    linhas = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
  } catch { return res.status(404).json({ erro: 'Não encontrado.' }); }
  try {
    if (!linhas.every(l => PODE.test(l.key) && (typeof l.data === 'string' || (l.key.startsWith('prot:lab:') && (typeof l.ob === 'string' || (l.de && typeof l.n === 'string' && l.n)))))) return res.status(400).json({ erro: 'Conteúdo não permitido.' });
    const labs = await (await banco('?select=key,data&key=like.prot:lab:*')).json();
    for (const l of linhas.filter(l => l.data && l.key.startsWith('prot:lab:'))) {
      const n = norm(JSON.parse(l.data).n);
      if (labs.some(x => x.key !== l.key && norm(JSON.parse(x.data).n) === n)) return res.status(409).json({ erro: 'Já existe um laboratório com esse nome.' });
    }
    const saida = [];
    for (const l of linhas) {
      if (l.data === undefined) {
        const q = `key=eq.${encodeURIComponent(l.key)}`, a = (await (await banco(`?select=data,xmin&${q}&limit=1`)).json())[0], x = a && JSON.parse(a.data);
        const pode = x && (l.n ? x.n === l.de : !x.ob), novo = { ...x, ...(l.n ? { n: l.n } : { ob: l.ob }) };
        if (pode) await banco(`?${q}&xmin=eq.${a.xmin}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ data: JSON.stringify(novo) }) });
        const g = (await (await banco(`?select=data&${q}&limit=1`)).json())[0]?.data;
        saida.push({ key: l.key, situacao: !x ? 'não existe' : pode ? 'gravado' : 'já tinha sido mudado', confere: !!g && g === JSON.stringify(novo) });
        continue;
      }
      const r = await banco('', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ key: l.key, data: l.data, created_at: Date.now() }) });
      const g = (await (await banco(`?select=data&key=eq.${encodeURIComponent(l.key)}&limit=1`)).json())[0]?.data;
      saida.push({ key: l.key, situacao: r.status === 409 ? 'já existia' : 'gravado', confere: !!g && sha(g) === sha(l.data) });
    }
    return res.status(200).json({ saida });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ erro: e.message });
  }
};
