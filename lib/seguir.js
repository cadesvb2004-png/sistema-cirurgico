// Follow-up por etapa e os dois avisos do dia (proposta aprovada pelo Dr. Cádes em 28/12/2026). Só lógica, sem rede; textos em /seguir-leads.json.
// Cada mensagem sai uma vez só (l.modelos[id]), só no dia dela, das 8h às 20h, e nunca paga: até 24 h da última mensagem dele vai como mensagem
// comum; depois, só com modelo aprovado e dentro do prazo grátis do anúncio (conv.gratisAte, que vem da Meta).
const Fases = require('../fases.js');
const { noiteAssumida, soCoroa } = require('./madrugada.js');
const PASSOS = require('../seguir-leads.json');
const H = 3600000, DIA = 24 * H;
const passo = id => PASSOS.find(p => p.id === id);
// { passo }, { perdido: motivo } ou null. encerrar: o modelo do 6º dia que já existe ("vou encerrar seu atendimento")
// op.todos: a do 6º dia e o Perdido do 7º valem também para quem não recebeu a do 3º. op.manual: a régua vale também para o quente e para a conversa em que a clínica
// escreveu, contada da última mensagem da clínica
function seguirDecidir(l, conv, agora, encerrar, op = {}) {
  if (!l || !conv || l.optout) return null;
  const msgs = (conv.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction' && !m.apagada), ult = msgs[msgs.length - 1];
  if (!ult || ult.de !== 'clinica') return null; // escreveu por último: a vez é nossa
  const dele = msgs.filter(m => m.de === 'paciente').pop(), deleEm = dele?.em || 0, foi = id => !!l.modelos?.[id];
  const naoAgora = dele?.botao === 'seguir|nao', fase = Fases.faseDe(l, conv), entre = (t, de, ate) => t >= de && t < ate;
  const manda = p => p && !foi(p.id) && !naoAgora && agora - ult.em >= 12 * H ? { passo: p } : null;
  if (fase === 'faltou') {
    const t = agora - (l.etapaEm || agora);
    if (deleEm > l.etapaEm) return null; // voltou a falar
    if (t >= 7 * DIA) return { perdido: 'Faltou e não remarcou' };
    return entre(t, H, DIA) && !foi('f1') && agora - ult.em >= H ? { passo: passo('f1') } : null;
  }
  if (fase === 'compareceu') {
    const t = agora - (l.etapaEm || agora);
    if (entre(t, DIA, 2 * DIA)) return manda(passo('c1'));
    return entre(t, 6 * DIA, 7 * DIA) && (l.orcEnviadoEm || l.orcAvulso?.enviado) && agora - deleEm > 3 * DIA ? manda(passo('c6')) : null;
  }
  if (!['conversando', 'valor'].includes(fase) || l.retorno && !l.retorno.avisado) return null;
  if (l.orcEnviadoEm) { // orçamento feito pela clínica: nunca vai sozinho para Perdido
    const t = agora - l.orcEnviadoEm;
    if (deleEm > l.orcEnviadoEm) return null;
    return entre(t, 20 * H, 2 * DIA) ? manda(passo('o1')) : entre(t, 6 * DIA, 7 * DIA) ? manda(passo('o6')) : null;
  }
  if (l.pid || !['novo', 'sem_resposta', 'conversa', ...(op.manual ? ['manual', 'contatar', 'atendente'] : [])].includes(l.etapa) || conv.filtro || !op.manual && noiteAssumida(conv) || soCoroa(conv)) return null;
  const primeira = msgs.find(m => m.de === 'clinica');
  if (!(deleEm > primeira.em)) return null; // nunca respondeu: é da régua de sempre
  const idade = agora - Math.max(conv.ultimaRecebidaEm || deleEm, ...msgs.filter(m => m.passo === 'tarefa' || op.manual && m.de === 'clinica' && !m.auto).map(m => m.em));
  const quente = !op.manual && Fases.calorDe(l, conv).cor === 'quente' && !((l.vezEm || 0) > deleEm), segue = op.todos || !!l.perde7 || foi('s3') || foi('v3');
  if (idade >= 7 * DIA) return segue && !quente ? { perdido: 'Não respondeu mais' } : null; // o quente espera o doutor em Sua vez
  if (idade >= 6 * DIA) return segue && !quente ? manda(encerrar) : null;
  return entre(idade, 3 * DIA, 4 * DIA) && !quente ? manda(passo(fase === 'valor' ? 'v3' : 's3')) : null;
}
// Como sai, sem pagar: 'livre', 'modelo' ou null
const seguirVia = (conv, agora) => agora - (conv.ultimaRecebidaEm || 0) < DIA - 5 * 60000 ? 'livre' : conv.gratisAte > agora + H ? 'modelo' : null;
// O aviso das 9h (resumo) e o das 17h (só se sobrou alguém quente esperando). lista: [{ l, conv }]. null: nada a avisar
function seguirAviso(lista, hora, agora) {
  const vez = lista.map(x => ({ ...x, v: Fases.vezDe(x.l, x.conv, agora) })).filter(x => x.v), n = (q, um, varios) => q ? `${q} ${q === 1 ? um : varios}` : '';
  const quente = x => Fases.calorDe(x.l, x.conv).cor === 'quente';
  if (hora < 12) {
    const dias = vez.filter(x => x.v.ordem === 5).length, chamar = vez.length - dias;
    const vence = lista.filter(({ l, conv }) => l.orcEnviadoEm && agora - l.orcEnviadoEm >= 6 * DIA && agora - l.orcEnviadoEm < 7 * DIA && ['conversando', 'valor'].includes(Fases.faseDe(l, conv))).length;
    const partes = [n(chamar, 'para chamar', 'para chamar'), n(dias, 'dia combinado', 'dias combinados'), n(vence, 'orçamento vencendo', 'orçamentos vencendo')].filter(Boolean), q = vez.filter(quente).length;
    return partes.length ? { titulo: 'Sua vez', texto: `Hoje: ${partes.join(', ')}${q ? `. ${n(q, 'é quente', 'são quentes')}` : ''}` } : null;
  }
  const faltam = vez.filter(x => x.v.ordem <= 4 && quente(x)), nomes = faltam.slice(0, 3).map(x => String(x.l.nome || x.conv.nome || x.l.fone || '').trim().split(/\s+/).slice(0, 2).join(' '));
  return faltam.length ? { titulo: `🔥 ${n(faltam.length, 'quente ainda espera você', 'quentes ainda esperam você')}`, texto: nomes.join(', ') + (faltam.length > 3 ? ` e mais ${faltam.length - 3}` : '') } : null;
}
module.exports = { PASSOS, seguirDecidir, seguirVia, seguirAviso };
