// Quem já conversou (ou tocou nos botões) e parou de responder: lembretes conforme o último assunto. Só lógica, sem rede.
// Textos em /regua-auto.json, a.sumiu = { passos: [{ min, manha? }], textos: { assunto: [{ texto, botoes }] } }.
// Assunto sem texto não manda nada. A contagem começa a cada mensagem da clínica e acaba quando o paciente responde.
// conv.sumiu = { assunto: quantos lembretes dele já saíram }: se ele voltar e sumir no mesmo assunto, segue do próximo.
const { noiteEntender } = require('./madrugada.js');
const { voltaId } = require('./volta.js');

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const DO_ROBO = { valor: 'valor', provisorio: 'provisorio', coroa: 'coroa', pagamento: 'pagamento', local: 'local', como: 'como',
  longe: 'exame', comecar: 'exame', tenho: 'exame', naotenho: 'exame', duvida: 'geral', naoentendi: 'geral', audio: 'geral', inicio: 'geral',
  arquivo: null, dados: null }; // mandou exame ou dados: quem deve a resposta é a clínica
const SEM_LEMBRETE = ['volta0', 'recusa']; // já tem hora marcada para voltar, ou disse que não quer

function daClinica(texto) {
  const t = norm(texto);
  if (/\borcamento\b.{0,40}\b(segue|anexo|enviei|mandei|pdf)\b|\b(segue|enviei|mandei)\b.{0,40}\borcamento\b/.test(t)) return 'orcamento';
  if (/liberty mall|df plaza|asa norte|google\.com\/maps|maps\.|goo\.gl/.test(t)) return 'local';
  if (/\b(panoramica|raio.?x|tomografia)\b/.test(t)) return /\b(cirurgia|repouso|etapa|passo)\b/.test(t) ? 'como' : 'exame';
  if (/\bprovisorio\b/.test(t) && !/\bcoroa\b/.test(t)) return 'provisorio';
  if (/\b(boleto|parcel\w*|cartao|avalista|entrada)\b/.test(t)) return 'pagamento';
  if (/\b(700|valor do implante)\b/.test(t)) return 'valor';
  if (/\bcoroa\b/.test(t)) return 'coroa';
  return null;
}
// Assunto da conversa agora, ou null quando não cabe lembrete
function sumiuAssunto(conv) {
  const msgs = (conv.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction');
  const ult = msgs[msgs.length - 1], prim = msgs.findIndex(m => m.de === 'clinica');
  if (!ult || ult.de !== 'clinica' || conv.filtro?.st === 'andamento' || SEM_LEMBRETE.includes(ult.passo)) return null;
  let i = msgs.length; while (i && msgs[i - 1].de === 'clinica') i--;
  if (i - 1 <= prim) return null; // nunca respondeu: é da outra régua
  const pac = msgs[i - 1], nossas = msgs.slice(i).filter(m => !m.lembrete);
  if (!nossas.length) return null;
  const u = nossas[nossas.length - 1];
  if (u.noite) return u.noite in DO_ROBO ? DO_ROBO[u.noite] : 'geral';
  if (nossas.some(m => m.midia?.tipo === 'document')) return /orcamento/.test(norm(nossas.map(m => m.midia?.nome).join(' '))) ? 'orcamento' : 'exame';
  return (pac.tipo === 'text' && noiteEntender(pac.texto)) || daClinica(nossas.map(m => m.texto).join('\n')) || 'geral';
}
const lista = (a, assunto) => a.sumiu?.textos?.[assunto] || [];
const sumiuTem = a => Object.values(a.sumiu?.textos || {}).some(l => l.length);

// { fim }, { espera } ou { passo, texto, botoes }. na(t) diz se está no horário de envio; hora(t), a hora de Brasília
function sumiuDecidir(st, conv, a, agora, na, hora) {
  if (!conv) return { fim: true };
  const msgs = (conv.msgs || []).filter(m => m.status !== 'failed'), ult = msgs.filter(m => m.de === 'clinica').pop();
  if (!ult || msgs.some(m => m.de === 'paciente' && m.tipo !== 'reaction' && m.em > ult.em)) return { fim: true };
  const passo = conv.sumiu?.[st.assunto] || 0, tempo = a.sumiu?.passos?.[st.dados || 0], t = lista(a, st.assunto)[passo];
  if (!tempo || !t?.texto) return { fim: true };
  if (agora - conv.ultimaRecebidaEm > 24 * 3600000 - 5 * 60000) return { fim: true };
  if (agora < Math.max(ult.em, st.tentou || 0) + tempo.min * 60000 || !na(agora) || (tempo.manha && hora(agora) < tempo.manha)) return { espera: true };
  return { passo, texto: t.texto, botoes: t.botoes || [] };
}
// "local" vira o botão do atendimento automático; "Tarde" e "Não tenho interesse", os da outra régua
const sumiuBotoes = (botoes, nomes) => botoes.slice(0, 3).map(b => b.id ? b : nomes[b] ? { id: 'n|' + b, t: nomes[b] } : { id: voltaId(b) || b, t: b });

// A régua dele terminou (a última mensagem é um lembrete) e passaram a.sumiu.desistir dias sem resposta
function sumiuDesistiu(conv, a, agora) {
  const msgs = (conv.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction'), dias = a.sumiu?.desistir || 0;
  return !!(dias && msgs.length && msgs[msgs.length - 1].lembrete && agora - (conv.ultimaRecebidaEm || 0) >= dias * 24 * 3600000);
}
module.exports = { sumiuDesistiu, sumiuAssunto, sumiuDecidir, sumiuBotoes, sumiuTem, sumiuLista: lista };
