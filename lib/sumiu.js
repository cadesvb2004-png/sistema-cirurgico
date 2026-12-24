// Atendimento automático: o lead tocou nos botões e parou. Lembretes conforme o último assunto. Só lógica, sem rede.
// Textos em /regua-auto.json, a.sumiu = { min: [10, 60, 180], madrugada, manha, desistir, assuntos: { assunto: [ids] }, mensagens: { id: { texto, botoes } } }.
// A contagem começa a cada mensagem automática e acaba quando o paciente responde ou uma pessoa da clínica escreve.
// min: espera antes de cada lembrete; se ele responder e parar de novo, volta ao primeiro tempo.
// madrugada: quantos lembretes saem também de madrugada (ele acabou de escrever, está acordado); os outros esperam as a.sumiu.manha.
// Um texto nunca se repete para o mesmo lead: se ele voltar e sumir de novo, segue do próximo que ainda não viu.
const { noiteAssumida } = require('./madrugada.js');
const { voltaId } = require('./volta.js');

// Última resposta do atendimento automático -> assunto. Fora da lista (quer só a coroa, dúvida, exame ou dados recebidos), a vez é da clínica
const DO_ROBO = { valor: 'valor', total: 'valor', regiao: 'geral', ia: 'geral', pagamento: 'pagamento', parcelar: 'pagamento', parcelado: 'pagamento', parceladovarios: 'pagamento', totalvarios: 'valor',
  semcartao: 'boleto', restricao: 'boleto', comrestricao: 'boleto', avalista: 'boleto', semavalista: 'boleto', boleto: 'pagamento', boletovarios: 'pagamento', jurosboleto: 'pagamento', entradamaior: 'boleto', entradamenor: 'boleto', local: 'local', como: 'como',
  comecar: 'agendar', longe: 'agendar', precisa: 'agendar', naotenho: 'pedido', tenho: 'exame' };
const validas = conv => (conv?.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction');

// Assunto em que ele parou, ou null quando não cabe lembrete. Os lembretes não mudam o assunto
function sumiuAssunto(conv) {
  if (!conv || noiteAssumida(conv)) return null;
  const ult = validas(conv).filter(m => !m.lembrete).pop();
  return ult && ult.de === 'clinica' && ult.noite ? DO_ROBO[ult.noite] || null : null;
}
function sumiuProxima(conv, a) {
  const s = a.sumiu, ja = new Set(validas(conv).filter(m => m.lembrete).map(m => m.lembrete));
  return (s?.assuntos?.[sumiuAssunto(conv)] || []).find(id => s.mensagens[id]?.texto && !ja.has(id)) || null;
}
// { fim }, { espera } ou { id, texto, botoes }. na(t) diz se está no horário de envio; hora(t), a hora de Brasília
function sumiuDecidir(st, conv, a, agora, na, hora) {
  const id = conv && sumiuProxima(conv, a), s = a.sumiu;
  if (!id || agora - conv.ultimaRecebidaEm > 24 * 3600000 - 5 * 60000) return { fim: true };
  const msgs = validas(conv), ult = msgs[msgs.length - 1];
  const vez = new Set(msgs.slice(msgs.map(m => m.de).lastIndexOf('paciente') + 1).filter(m => m.lembrete).map(m => m.lembrete)).size;
  if (vez >= s.min.length) return { fim: true };
  if (agora < Math.max(ult.em, st.tentou || 0) + s.min[vez] * 60000) return { espera: true };
  if (vez >= (s.madrugada || 0) && (!na(agora) || hora(agora) < (s.manha || 0))) return { espera: true };
  return { id, texto: s.mensagens[id].texto, botoes: s.mensagens[id].botoes || [] };
}
// "total-1" é o preço no Pix sem mudar de assunto: "n|total" (Saber valor total) tira a conversa de "só a cirurgia" (noiteModo).
// "duvida" vira o botão do atendimento automático; { t, id } leva um título próprio para uma resposta dele;
// "Não tenho interesse" é o da outra régua. A Meta não aceita id repetido na mesma mensagem: o segundo ganha "-1"
function sumiuBotoes(botoes, nomes) {
  return botoes.slice(0, 3).map((b, i, l) => {
    if (typeof b === 'string') return nomes[b] ? { id: 'n|' + b, t: nomes[b] } : { id: voltaId(b) || b, t: b };
    return { t: b.t, id: `n|${b.id}${l.findIndex(x => x.id === b.id) < i ? '-' + i : ''}` };
  });
}
// A régua dele terminou (a última mensagem é um lembrete) e passaram a.sumiu.desistir dias sem resposta
function sumiuDesistiu(conv, a, agora) {
  const ult = validas(conv).pop(), dias = a.sumiu?.desistir || 0;
  return !!(dias && ult?.lembrete && agora - (conv.ultimaRecebidaEm || 0) >= dias * 24 * 3600000);
}
module.exports = { sumiuProxima, sumiuDecidir, sumiuBotoes, sumiuDesistiu };
