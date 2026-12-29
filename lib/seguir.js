// Follow-up por etapa e os dois avisos do dia (proposta aprovada pelo Dr. Cádes em 28/12/2026). Só lógica, sem rede; textos em /seguir-leads.json.
// Cada mensagem sai uma vez só (l.modelos[id]), só no dia dela, das 8h às 20h, e nunca paga: até 24 h da última mensagem dele vai como mensagem
// comum; depois, só com modelo aprovado e dentro do prazo grátis do anúncio (conv.gratisAte, que vem da Meta).
const Fases = require('../fases.js');
const { soCoroa } = require('./madrugada.js');
const PASSOS = require('../seguir-leads.json');
const H = 3600000, DIA = 24 * H;
const passo = id => PASSOS.find(p => p.id === id);
// { passo }, { perdido: motivo } ou null. modelos: os de regua-auto.json (m3: quem nunca respondeu, 3º dia; m6: "vou encerrar seu atendimento", no último dia grátis)
// Dias 3, 5 e o último antes do fim do prazo grátis da Meta, perto do 7º; depois, Perdido (Dr. Cádes, 29/12/2026, 20h56)
// Vale para todos que pararam de responder: também o quente e a conversa em que a clínica escreveu à mão, contada da última mensagem dela (Dr. Cádes, 29/12/2026).
// Ficam de fora: quem espera uma resposta nossa (Sua vez, ordem 1 a 3), quem combinou um dia, quem está no raio-X, quem só quer a coroa e quem já tem cadastro
function seguirDecidir(l, conv, agora, modelos = []) {
  if (!l || !conv || l.optout) return null;
  const msgs = (conv.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction' && !m.apagada), ult = msgs[msgs.length - 1];
  if (!ult || ult.de !== 'clinica') return null; // escreveu por último: a vez é nossa
  const dele = msgs.filter(m => m.de === 'paciente').pop(), deleEm = dele?.em || 0, foi = id => Date.parse(l.modelos?.[id] || '') > deleEm; // uma vez a cada silêncio
  const naoAgora = ['seguir|nao', 'seguir|fim'].includes(dele?.botao), fase = Fases.faseDe(l, conv), entre = (t, de, ate) => t >= de && t < ate;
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
  if (!['novo', 'conversando', 'valor'].includes(fase) || l.retorno && !l.retorno.avisado) return null;
  if (l.pid || conv.filtro || Fases.vezDe(l, conv, agora)?.ordem <= 3) return null;
  const nossaEm = Math.max(0, ...msgs.filter(m => m.passo === 'tarefa' || m.de === 'clinica' && !m.auto).map(m => m.em)), idade = agora - Math.max(conv.ultimaRecebidaEm || deleEm, nossaEm);
  const fim = ultimoDia(conv, agora), acabou = idade >= 7 * DIA && agora - ult.em >= 12 * H ? { perdido: 'Não respondeu mais' } : null; // dá pelo menos 12 horas para responder à última
  if (l.orcEnviadoEm && deleEm <= l.orcEnviadoEm) { // orçamento feito pela clínica, sem resposta: no dia seguinte e depois dia sim, dia não, até o fim do prazo grátis (29/12, 20h57)
    const comecou = ['p1', 'p2', 'p3'].some(foi);
    if (acabou || agora - Math.max(l.orcEnviadoEm, ult.em) < (comecou ? 44 : 20) * H || foi('pf')) return acabou;
    return manda(comecou && ultimoDia(conv, agora, 2) ? passo('pf') : ['p1', 'p2', 'p3'].map(passo).find(p => !foi(p.id))); // a última é a que não teria outra depois
  }
  if (!['novo', 'sem_resposta', 'conversa', 'manual', 'contatar', 'negociacao'].includes(l.etapa) || soCoroa(conv)) return null;
  const primeira = msgs.find(m => m.de === 'clinica'), nunca = !(deleEm > primeira.em); // nunca respondeu: o Perdido dele é o de sempre (silencioDecidir)
  if (acabou) return nunca ? null : acabou;
  if (fim && idade >= 2 * DIA && !entre(idade, 3 * DIA, 4 * DIA)) return manda(modelos.find(m => m.id === 'm6'));
  if (entre(idade, 5 * DIA, 6 * DIA)) return manda(passo('d5'));
  return entre(idade, 3 * DIA, 4 * DIA) ? manda(nunca ? modelos.find(m => m.id === 'm3') : passo(fase === 'valor' ? 'v3' : 's3')) : null;
}
// Hoje é o último dia (das 8h às 20h) em que ainda dá para mandar de graça: amanhã às 9h o prazo do anúncio já acabou
function ultimoDia(conv, agora, dias = 1) { // dias: 2 = nem depois de amanhã
  const amanha9 = Math.floor((agora - 3 * H) / DIA) * DIA + dias * DIA + 12 * H; // Brasília: UTC-3, sem horário de verão
  return conv.gratisAte > agora + H && conv.gratisAte <= amanha9 + H;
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
module.exports = { PASSOS, seguirDecidir, seguirVia, seguirAviso, ultimoDia };
