// Levantamento de onde os leads param de responder. Cada conversa vira só a sequência de passos (qual pergunta saiu, que tipo de
// resposta veio), sem nome, telefone, texto, data nem horário; sequências iguais são somadas.
const { nascimentoDe } = require('./dados-paciente.js');
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const RECEIO = /\b(pra que|para que|por ?que|pq|golpe|desconfi\w*|seguranca|dados? pessoa\w+|nao (vou|quero|gosto|passo|posso) \w*|nao informo|precisa (disso|mesmo)|necessario)\b/;
function daClinica(m) {
  const t = norm(m.texto), nasc = /nascimento|quando (voce )?nasceu/.test(t), nome = /nome completo/.test(t);
  const marca = /sao so para (conseguir|gerar)/.test(t) ? 'explica' : nasc && nome ? 'NOMENASC' : nasc || m.noite === 'pfnascdenovo' ? 'NASC' : nome ? 'NOME' : /preciso da data completa/.test(t) ? 'NASC2'
    : /cidade ou bairro voce mora/.test(t) ? 'CIDADE' : /ja tem algum exame|ja tem raio x da boca toda/.test(t) ? 'EXAME' : /quantos implantes (voce )?precisa/.test(t) ? 'QUANTOS' : /r\$/.test(t) ? 'PRECO:' + (m.noite || (m.auto ? m.passo || 'auto' : 'pessoa')) : '';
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
// Depois do preço: de que assunto o lead falou (só o tipo do assunto, nunca o que ele escreveu)
const ASSUNTOS = [['caro', /\b(caro|cara|puxado|salgado|alto|mais barato|barato)\b/], ['desconto', /\bdesconto|abaixa|melhorar o (valor|preco)|menos\b/], ['semdinheiro', /sem (dinheiro|condic\w+)|nao (tenho|posso|consigo) (dinheiro|condic\w+|pagar)|desempregad|aposentad|salario|\b13\b|decimo|fgts/],
  ['parcelar', /parcel|cartao|boleto|entrada|vezes|credito|prestac|carne\b/], ['pensar', /pensar|analisar|vou ver|ver com|marido|esposa|filh|familia|conversar com|dou retorno|te (aviso|chamo|falo|retorno)|retorno/], ['depois', /mes que vem|ano que vem|janeiro|fevereiro|depois|proxim|feriad|natal|ano novo|viaj|amanha|segunda/],
  ['propaganda', /anuncio|propaganda|700|enganos/], ['oqueinclui', /inclu|coroa|provisori|protese|completo|porcelana|zirconia|material|marca|garantia/], ['onde', /onde|endereco|local|cidade|longe|taguatinga|ceilandia|atende em|unidade/], ['exame', /exame|raio|panoram|tomografia|\brx\b/], ['agendar', /agendar|marcar|horario|consulta|avaliacao|\bquando\b/],
  ['saude', /osso|enxerto|diabet|pressao|remedio|dor\b|doi|medo|anestes|idade/], ['convenio', /convenio|plano de saude|\bsus\b/], ['quantos', /\b(dentes?|implantes?|arcada|boca|protocolo|dentadura)\b/], ['obrigado', /obrigad|valeu|grat[oa]/], ['ok', /^(ok|sim|certo|ta|ta bom|entendi|beleza|blz|bom|nao|legal)\b/]];
const minutos = ms => { const m = ms / 60000; return m < 5 ? '<5min' : m < 60 ? '<1h' : m < 240 ? '<4h' : m < 1440 ? '<1dia' : '1dia+'; };
function depoisDoPreco(convs, leads, agora) {
  const porId = new Map(leads.map(l => [l.id, l])), soma = {};
  for (const c of convs) {
    const msgs = (c.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction' && !m.apagada), i = msgs.findIndex(m => m.de === 'clinica' && !m.lembrete && /r\$/.test(norm(m.texto)));
    if (i < 0) continue;
    const l = porId.get(c.leadId), p = l?.perfil || {}, preco = msgs[i], passos = [];
    for (const m of msgs.slice(i + 1)) {
      const t = norm(m.texto), a = ASSUNTOS.filter(x => x[1].test(t)).map(x => x[0]);
      const x = m.de === 'clinica' ? daClinica(m) : m.botao ? '<[' + String(m.botao).split('|').slice(0, 2).join(':').replace(/[^a-z:]/gi, '') + ']' : m.tipo !== 'text' ? '<' + m.tipo : '<' + (a.slice(0, 3).join('/') || 'outro') + (t.includes('?') ? '?' : '');
      if (passos[passos.length - 1] !== x) passos.push(x);
    }
    const resp = msgs.slice(i + 1).find(m => m.de === 'paciente'), ult = msgs[msgs.length - 1];
    const k = [new Date(msgs[0].em - 3 * 3600000).toISOString().slice(8, 10), l ? (l.pid ? 'paciente' : l.etapa) : 'semlead', preco.noite || (preco.auto ? 'auto' : 'pessoa'), (p.implante || '-') + (p.quantos || ''), p.exame || '-', resp ? 'voltou ' + minutos(resp.em - preco.em) : 'nada', ult.de === 'clinica' ? (ult.status === 'read' ? 'leu' : 'naoleu') : 'falou', minutos(agora - ult.em), passos.join(' ')].join('|');
    soma[k] = (soma[k] || 0) + 1;
  }
  return soma;
}
// Ritmo das conversas desde uma hora: segundos entre uma mensagem e outra, tipo, assunto e botão. Sem nome, telefone nem o que foi escrito
function ritmo(convs, desde) {
  const { noiteEntender } = require('./madrugada.js'), saida = [];
  for (const c of convs) {
    const msgs = (c.msgs || []).filter(m => m.em >= desde && !m.apagada);
    if (!msgs.some(m => m.de === 'paciente')) continue;
    const novo = (c.msgs || [])[0].em >= desde, ids = new Map(msgs.map((m, i) => [m.id, i]));
    let antes = 0;
    const falas = msgs.map((m, i) => {
      const seg = antes ? Math.round((m.em - antes) / 1000) : 0, t = norm(m.texto), cita = m.resp?.id && ids.has(m.resp.id) ? '^' + ids.get(m.resp.id) : '';
      antes = m.em;
      if (m.de === 'clinica') return `${i} +${seg} ${m.auto ? 'R' : 'PESSOA'}${m.lembrete ? '*' : ''}:${m.noite || m.passo || m.tipo}${m.ids ? '[' + m.ids.length + (m.lista ? 'L' : '') + ']' : ''}${cita}${m.status === 'failed' ? ' falhou' : ''}`;
      const a = ASSUNTOS.filter(x => x[1].test(t)).map(x => x[0]).slice(0, 3).join('/');
      return `${i} +${seg} L:${m.botao ? '[' + String(m.botao).replace(/[^a-z|]/gi, '') + ']' : m.tipo !== 'text' ? m.tipo : `${t.split(/\s+/).length}p ${noiteEntender(m.texto) || '-'} ${a}${t.includes('?') ? '?' : ''}`}${cita}`;
    });
    saida.push({ h: new Date(msgs[0].em - 3 * 3600000).toISOString().slice(11, 16), novo, manual: !!c.noite?.manual, falas });
  }
  return saida.sort((a, b) => a.h < b.h ? -1 : 1);
}
module.exports = { levantar, depoisDoPreco, ritmo };
