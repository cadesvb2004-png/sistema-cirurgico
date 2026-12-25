// Levantamento de onde os leads param de responder. Cada conversa vira só a sequência de passos (qual pergunta saiu, que tipo de
// resposta veio), sem nome, telefone, texto, data nem horário; sequências iguais são somadas.
const { nascimentoDe } = require('./dados-paciente.js');
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const RECEIO = /\b(pra que|para que|por ?que|pq|golpe|desconfi\w*|seguranca|dados? pessoa\w+|nao (vou|quero|gosto|passo|posso) \w*|nao informo|precisa (disso|mesmo)|necessario)\b/;
function daClinica(m) {
  const t = norm(m.texto), nasc = /nascimento|quando (voce )?nasceu/.test(t), nome = /nome completo/.test(t);
  const marca = /sao so para (conseguir|gerar)/.test(t) ? 'explica' : nasc && nome ? 'NOMENASC' : nasc || m.noite === 'pfnascdenovo' ? 'NASC' : nome ? 'NOME' : /preciso da data completa/.test(t) ? 'NASC2'
    : /cidade ou bairro voce mora/.test(t) ? 'CIDADE' : /ja tem algum exame/.test(t) ? 'EXAME' : /quantos implantes precisa/.test(t) ? 'QUANTOS' : /r\$/.test(t) ? 'PRECO:' + (m.noite || (m.auto ? m.passo || 'auto' : 'pessoa')) : '';
  return (m.lembrete ? '*' : '') + (marca || m.noite || m.passo || (m.auto ? 'auto' : 'pessoa'));
}
function doPaciente(m) {
  if (m.botao) return '<toque';
  if (m.tipo !== 'text') return '<' + (m.tipo || 'outro');
  const t = norm(m.texto);
  return nascimentoDe(m.texto) ? '<data' : RECEIO.test(t) ? '<receio' : t.includes('?') ? '<pergunta' : /^\D{0,12}\d{1,2}\D{0,8}$/.test(t) ? '<numero' : '<texto';
}
function levantar(convs, leads, agora) {
  const porId = new Map(leads.map(l => [l.id, l])), soma = {};
  for (const c of convs) {
    const msgs = (c.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction' && !m.apagada), l = porId.get(c.leadId);
    if (!msgs.length) continue;
    const passos = [];
    for (const m of msgs) { const x = m.de === 'clinica' ? daClinica(m) : doPaciente(m); if (passos[passos.length - 1] !== x) passos.push(x); }
    const ult = msgs[msgs.length - 1], h = (agora - ult.em) / 3600000, dia = new Date(msgs[0].em - 3 * 3600000).toISOString().slice(8, 10);
    const k = [dia, l ? (l.pid ? 'paciente' : l.etapa) : 'semlead', ult.de === 'clinica' ? (ult.status === 'read' ? 'leu' : 'naoleu') : 'falou', h < 1 ? '<1h' : h < 12 ? '<12h' : '12h+', passos.join(' ')].join('|');
    soma[k] = (soma[k] || 0) + 1;
  }
  return soma;
}
module.exports = { levantar };
