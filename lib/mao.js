// Mensagem escrita à mão: o lead não respondeu a última mensagem da clínica (Dr. Cádes, 29/12/2026, 21h54).
// Só com o automático ligado de novo depois da mensagem: com ele desligado, nenhum lembrete (Dr. Cádes, 31/12/2026). Escrever à mão já desliga.
// 30 minutos depois sai um lembrete, e mais 30 minutos depois, outro. No dia seguinte começa a régua (lib/seguir.js). O automático continua como estava.
// Ele respondeu: para. A clínica escreveu de novo: a conta recomeça. Não sai depois de despedida, dia combinado ou recusa, nem fora das 24 h grátis. Só lógica, sem rede.
// Textos e tempos em /regua-auto.json (a.sumiu.mao). Horário: das 8h à meia-noite; de madrugada só com quem também escreveu nela (o mesmo dos outros lembretes do dia).
const { combinado, doDoutor } = require('./retorno.js');
const { soGentil } = require('./volta.js');
const { daMadrugada } = require('./sumiu.js');
const H = 3600000, MIN = 60000;
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9?]+/g, ' ').replace(/\s+/g, ' ').trim();
const TCHAU = /\b(boas festas|feliz (natal|ano novo)|boa viagem|bom descanso|ate (mais|logo|breve|amanha)|tchau|nos procure|combinado)\b/; // encerra, mesmo que antes tenha havido pergunta
const FICO = /\b(disposicao|aguardo|aguardamos|aguardando|por nada|de nada|obrigad[oa]|qualquer duvida|so chamar|so me chamar)\b/; // sem pergunta, não espera resposta
const FORA = ['perdido', 'fora_perfil', 'fechou', 'agendado', 'confirmado'];
// 'pergunta', 'mensagem' ou null: o que a clínica escreveu à mão e está esperando resposta
function maoEspera(conv, l, agora) {
  if (!conv || !l || l.optout || l.pid || l.voltou || FORA.includes(l.etapa) || doDoutor(conv, l)) return null;
  if (l.retorno && !l.retorno.avisado) return null;
  const msgs = (conv.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction' && !m.apagada), i = msgs.map(m => m.de).lastIndexOf('paciente');
  const minhas = msgs.slice(i + 1).filter(m => !/^h\d$/.test(m.lembrete || '')), ult = minhas[minhas.length - 1];
  if (i < 0 || !ult || ult.auto) return null;
  const ac = combinado(conv);
  if (ac?.recusou || ac?.ate > agora) return null;
  const mao = minhas.filter(m => !m.auto), t = norm(ult.texto), perguntou = mao.some(m => /\?/.test(m.texto || ''));
  // Mandou o orçamento: espera resposta, mesmo que termine com "qualquer dúvida, estou à disposição" ou que ele tenha dito só "ok, aguardo" antes (Dr. Cádes, 30/12/2026)
  const temValor = m => m.tipo === 'document' && (!m.anexo || /or[cç]amento/i.test(m.midia?.nome || '')) || /R\$ ?\d|\b\d{1,2} ?x (de )?(R\$ ?)?\d/i.test(m.texto || '');
  if (TCHAU.test(t) && !temValor(ult)) return null;
  if (perguntou) return 'pergunta';
  if (mao.some(temValor)) return 'mensagem';
  return FICO.test(t) || soGentil(ult) || soGentil(msgs[i]) || ult.tipo === 'reaction' || ult.tipo === 'sticker' ? null : 'mensagem';
}
// { fim }, { espera } ou { vez, texto }
function maoDecidir(conv, l, a, agora, hora) {
  const c = a.sumiu?.mao, o = a.sumiu?.ligado && c ? maoEspera(conv, l, agora) : null;
  if (!o) return { fim: true };
  const msgs = conv.msgs.filter(m => m.status !== 'failed'), minha = msgs.filter(m => m.de === 'clinica' && !m.auto).pop().em;
  const ja = msgs.filter(m => /^h\d$/.test(m.lembrete || '')), vez = ja.filter(m => m.em > minha).length;
  if (vez >= c.min.length || ja.filter(m => agora - m.em < 24 * H).length >= c.maximoPorDia) return { fim: true };
  if (agora - (conv.ultimaRecebidaEm || 0) > 24 * H - 5 * MIN) return { fim: true };
  if (agora < Math.max(minha, conv.noite?.livre || 0, ...ja.map(m => m.em)) + c.min[vez] * MIN) return { espera: true };
  if (hora(agora) < (a.sumiu.manha || 8) && !daMadrugada(conv, agora, hora)) return { espera: true };
  return { vez, texto: vez ? c.textos.segundo : c.textos[o] };
}
module.exports = { maoEspera, maoDecidir };
