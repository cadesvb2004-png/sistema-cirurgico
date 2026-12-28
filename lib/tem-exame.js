// Etiqueta "Já tem exame" (Dr. Cádes, 28/12/2026): o lead disse que já tem a panorâmica ou a tomografia. É um lead mais decidido.
const { LER } = require('./perfil.js');
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[!.,;]+/g, ' ').replace(/\s+/g, ' ').trim();
const TEM = ['p|pan', 'p|tomo', 'n|tenho'], NAO = ['p|sem', 'n|naotenho'];
const EXAME = '(?:raios? ?-?x|rx|panoramic[oa]|radiografia|tomografia|tomo)';
// Dito a qualquer momento da conversa, sem a nossa pergunta: só vale a frase clara
const SEM = new RegExp(`\\b(?:nao|nunca|nem|sem|ainda|preciso|precisa|quero|queria|gostaria|vou|fazer|se eu|quando)\\b.{0,30}\\b${EXAME}\\b|\\b${EXAME}\\b.{0,15}\\bnao\\b`);
const CLARO = new RegExp(`\\b(?:ja )?(?:tenho|fiz|tirei|estou com|to com)\\b(?: \\w+){0,4} ${EXAME}\\b`);
const PERGUNTA = new RegExp(`\\b(?:tem|possui|ja fez|tirou)\\b.{0,60}\\b(?:${EXAME}|exames?)\\b`);
// true: tem; false: disse que não tem; null: não falou disso. Depois de a gente mandar o pedido da panorâmica, só conta se ele enviar o exame (Dr. Cádes, 28/12/2026)
function temExameDe(conv, l) {
  const ate = Date.parse(l?.pan?.enviadoEm || '') || Infinity;
  let r = null, nossa = false;
  for (const m of conv?.msgs || []) {
    if (m.em >= ate) { if (m.de === 'paciente' && !m.naoExame && (m.exame === 'exame' || m.tipo === 'document')) r = true; continue; }
    if (m.de === 'clinica') {
      if (m.status !== 'failed') nossa = m.noite === 'pfexame' || PERGUNTA.test(norm(m.texto)) && /\?/.test(m.texto || '');
      continue;
    }
    if (m.tipo === 'reaction') continue;
    if (TEM.includes(m.botao)) { r = true; continue; }
    if (NAO.includes(m.botao)) { r = false; continue; }
    if (m.exame === 'exame') { r = true; continue; } // mandou a imagem e ela parece mesmo o exame
    if (m.botao || !m.texto || /\?/.test(m.texto) && !nossa) continue;
    const t = norm(m.texto);
    if (nossa) { const x = LER.pfexame(t); if (['pan', 'tomo'].includes(x)) r = true; else if (x === 'sem') r = false; if (x) continue; }
    if (t.length <= 160 && CLARO.test(t) && !SEM.test(t)) r = true;
  }
  if (r === null && ate === Infinity) { const e = l?.perfil?.exame || conv?.noite?.perfil?.exame; if (['pan', 'tomo'].includes(e)) return true; if (e === 'sem') return false; }
  return r;
}
// Tirada à mão (false), só volta se ele disser de novo. msg: a mensagem que acabou de chegar
function marcarTemExame(l, conv, msg) {
  const agora = temExameDe(conv, l), antes = msg ? temExameDe({ msgs: conv.msgs.filter(m => m !== msg) }, { pan: l.pan }) : null;
  if (agora === null || agora === !!l.temExame || !(msg && agora !== antes || l.temExame === undefined && agora)) return '';
  l.temExame = agora;
  return agora ? 'Etiqueta: já tem exame' : 'Saiu a etiqueta "Já tem exame": disse que não tem';
}
module.exports = { temExameDe, marcarTemExame };
