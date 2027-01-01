// As 4 réguas de quem parou de responder (aprovadas pelo Dr. Cádes em 29/12/2026, 21h20, no documento "Régua nova dos leads: 4 réguas") e os dois avisos do dia.
// Só lógica, sem rede; textos em /seguir-leads.json. 1: não viu o preço; 2: viu o preço automático; 3: recebeu o orçamento da clínica; 4: recebeu o pedido do exame.
// Valem do 2º dia em diante, das 9h às 20h, uma por dia, e terminam em Perdido. O 1º dia do lead novo está em regua-auto.json, e o de quem respondeu, em lib/sumiu.js.
// Nunca é paga: até 24 h da última mensagem dele vai como mensagem comum; depois, só com modelo aprovado e dentro do prazo grátis do anúncio (conv.gratisAte, que vem da Meta).
const Fases = require('../fases.js'), Follow = require('../follow.js');
const { soCoroa, noiteAssumida } = require('./madrugada.js');
const { combinado, doDoutor } = require('./retorno.js');
const PASSOS = require('../seguir-leads.json');
const H = 3600000, DIA = 24 * H, INI = 9, FIM = 20;
const passo = id => PASSOS.find(p => p.id === id);
const ms = x => typeof x === 'number' ? x : Date.parse(x || '') || 0;
const diaNum = t => Math.floor((t - 3 * H) / DIA); // dia do calendário em Brasília (UTC-3, sem horário de verão)
const PERDE = { 1: 3, 2: 6, 3: 6, 4: 7 }; // dias de calendário parados até o Perdido, quando não dá para mandar a mensagem de encerramento de graça
const PRIMEIRO_DIA = ['a1', 'a2h', 'a3', 'a3b'];
const ENCERROU = ['n|fim', 'n|fimja', 'n|semint', 'n|encerraratend', 'n|desistir', 'caro|encerrar', 'seguir|fim'];
// Quando saiu o pedido do exame que ainda está valendo, ou 0: já fez, ou o exame já chegou
function pedidoExame(l, msgs) {
  const em = ms(l.pan?.enviadoEm) || (l.etapa === 'pan_solicitada' ? l.etapaEm || 0 : 0);
  if (!em || ms(l.pan?.feito) > em || msgs.some(m => m.de === 'paciente' && m.em > em && (m.exame === 'exame' || ['image', 'document'].includes(m.tipo) && !m.naoExame))) return 0;
  return em;
}
// Em qual régua ele está: { regua, em }. em: quando começou o que pôs nela (0: conta só da última conversa)
function reguaDe(l, conv, msgs) {
  const pedido = pedidoExame(l, msgs), orc = Math.max(ms(l.orcEnviadoEm), ms(l.orcAvulso?.enviado && l.orcAvulso.em));
  if (pedido) return { regua: 4, em: pedido };
  if (orc) return { regua: 3, em: orc };
  return { regua: Fases.viuValor(l, conv) || soCoroa(conv) || l.retorno?.avisado ? 2 : 1, em: 0 };
}
// 'caropesquisar': a mensagem de pesquisar os materiais, que não sai mais, tinha os mesmos botões
const comparouECalou = (l, conv, ult) => ult.de === 'clinica' && ['caro', 'caropesquisar'].includes(ult.noite) && (ult.botoes || []).includes('Encerrar') && conv.noite?.caro?.p === ult.noite && !!conv.noite.caro.cmp
  && !noiteAssumida(conv) && !l.pid && !(l.retorno && !l.retorno.avisado) && !['agendado', 'confirmado', 'compareceu', 'faltou', 'fechou', 'perdido', 'fora_perfil', 'proposta', 'atendente'].includes(l.etapa);
// { passo }, { perdido: motivo } ou null. Contada da última mensagem dele ou da última da clínica escrita à mão: respondeu, a régua para; parou de novo, recomeça.
// Fora: quem espera uma resposta nossa (Sua vez, ordem 1 a 3), quem combinou um dia que ainda não chegou, quem agendou e quem já é paciente
function seguirDecidir(l, conv, agora) {
  if (!l || !conv || l.optout || l.voltou) return null; // voltou: continua Perdido, sem nenhum lembrete (Dr. Cádes, 31/12/2026)
  const msgs = (conv.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction' && !m.apagada), ult = msgs[msgs.length - 1], nossa = msgs.filter(m => m.de === 'clinica').pop();
  if (!ult || !nossa) return null;
  const dele = msgs.filter(m => m.de === 'paciente').pop(), deleEm = dele?.em || 0, acordo = combinado(conv), fase = Fases.faseDe(l, conv), entre = (t, de, ate) => t >= de && t < ate;
  if (l.ligar?.quer) return null; // respondeu ao convite da ligação (lib/ligacao.js): o doutor fala com ele pelo Follow-up. Nem mensagem nem Perdido, também para quem disse não
  if (Follow.acaoDe(l, conv)) return null; // tem uma próxima ação marcada no Follow-up: quem fala com ele é o doutor (Dr. Cádes, 01/01/2027)
  // Achou caro, recebeu a comparação com [Encerrar | Falar com atendente] e não respondeu: é como se tivesse tocado em Encerrar. No dia seguinte vai para Perdido,
  // sem mensagem, mesmo quem escreveu "vou verificar" (Dr. Cádes, 29/12/2026). Fora: quem disse um dia certo e a conversa que a clínica assumiu
  if (comparouECalou(l, conv, ult) && !(acordo?.ate > agora && !acordo.vago)) return agora - ult.em >= 8 * H && diaNum(agora) > diaNum(ult.em) ? { perdido: 'Preço', porque: 'achou caro e não respondeu depois da comparação' } : null;
  if (l.retorno?.em > agora && !l.retorno.avisado || acordo?.ate > agora) return null; // combinou um dia, ou disse que volta: ninguém escreve antes
  if (fase === 'faltou' || fase === 'compareceu') {
    if (ult.de !== 'clinica') return null; // escreveu por último: a vez é nossa
    const t = agora - (l.etapaEm || agora), foi = id => ms(l.modelos?.[id]) > deleEm, naoAgora = ['seguir|nao', 'seguir|fim'].includes(dele?.botao);
    const comDoutor = doDoutor(conv, l) && (conv.noite?.manual || msgs.some(m => m.de === 'clinica' && !m.auto && m.em > (l.etapaEm || 0))); // ele desligou, ou já escreveu depois da consulta
    const manda = id => !comDoutor && !foi(id) && !naoAgora && agora - ult.em >= 12 * H ? { passo: passo(id) } : null;
    if (fase === 'compareceu') return entre(t, DIA, 2 * DIA) ? manda('c1') : entre(t, 6 * DIA, 7 * DIA) && (l.orcEnviadoEm || l.orcAvulso?.enviado) && agora - deleEm > 3 * DIA ? manda('c6') : null;
    if (deleEm > l.etapaEm) return null; // voltou a falar
    if (t >= 7 * DIA) return { perdido: 'Faltou e não remarcou' };
    return !comDoutor && entre(t, H, DIA) && !foi('f1') && !naoAgora && agora - ult.em >= H ? { passo: passo('f1') } : null;
  }
  if (!['semresposta', 'novo', 'conversando', 'raiox'].includes(fase) || l.pid || l.retorno && !l.retorno.avisado || Fases.vezDe(l, conv, agora)?.ordem <= 3) return null;
  const { regua, em } = reguaDe(l, conv, msgs), hoje = diaNum(agora);
  const mao = Math.max(0, ...msgs.filter(m => m.de === 'clinica' && (!m.auto || m.passo === 'tarefa')).map(m => m.em)); // o que a clínica escreveu
  const ref = Math.max(conv.ultimaRecebidaEm || 0, deleEm, mao, em, ms(l.retorno?.avisado), acordo?.ate || 0);
  // O 1º dia pode passar da meia-noite: a conta começa quando ele acaba
  let base = diaNum(Math.max(ref, ...msgs.filter(m => m.de === 'clinica' && m.em > ref && (m.lembrete || PRIMEIRO_DIA.includes(m.passo))).map(m => m.em)));
  const combinou = regua === 4 && (l.panDia ? diaNum(Date.parse(l.panDia + 'T12:00:00-03:00')) - 1 : l.panVolta ? diaNum(Date.parse(l.panVolta + 'T12:00:00-03:00')) - 2 : 0); // disse o dia do exame: a pergunta volta no dia seguinte a ele
  if (combinou) base = Math.max(base, combinou);
  const dias = hoje - base, passou = agora - nossa.em >= 8 * H && hoje > diaNum(nossa.em); // nunca duas no mesmo dia
  if (ENCERROU.includes(dele?.botao)) return dias >= 2 && passou ? { perdido: 'Não tem interesse', regua } : null; // já se despediu: nenhuma mensagem a mais
  const perde = { perdido: 'Sem resposta', regua };
  if (dias < 1 || !passou) return null;
  if (dele?.botao === 'seguir|nao' || acordo?.recusou) return dias >= PERDE[regua] ? perde : null; // "Agora não": nada mais, só o Perdido no dia dele
  const nunca = !msgs.some(m => m.de === 'paciente' && m.em > msgs.find(x => x.de === 'clinica').em);
  const passos = PASSOS.filter(p => p.regua === regua && p.id !== (nunca ? 's2' : 'i2'));
  const saiu = p => Math.max(...[p.id, ...(p.ja || [])].map(id => ms(l.modelos?.[id])).map(t => t > ref ? t : 0));
  const fim = passos.find(p => p.fim), ultima = passos.map(saiu).reduce((i, t, k) => t ? k : i, -1);
  if (saiu(fim)) return hoje > diaNum(saiu(fim)) ? perde : null; // no dia seguinte à despedida
  if (doDoutor(conv, l)) return dias >= PERDE[regua] ? perde : null; // a conversa está com o doutor: nenhuma mensagem, só o Perdido no dia dele
  if (!seguirVia(conv, agora)) return dias >= PERDE[regua] ? perde : null; // o prazo grátis acabou: vai para Perdido no dia dele, sem mensagem
  if (combinou && dias < 2) return null;
  const vale = p => ({ passo: p, regua, tarde: dias >= PERDE[regua] });
  if (ultimoDia(conv, agora)) return vale(fim); // amanhã já não é de graça: a despedida é adiantada para hoje
  if (ultima >= 0) return hoje - diaNum(saiu(passos[ultima])) >= passos[ultima + 1].dia - passos[ultima].dia ? vale(passos[ultima + 1]) : null;
  const p = passos.filter(x => x.dia <= dias).pop(); // quem já estava parado entra no passo do dia dele
  return p ? vale(p) : null;
}
// Hoje é o último dia (das 9h às 20h) em que ainda dá para mandar de graça: amanhã às 9h o prazo já acabou
function ultimoDia(conv, agora) {
  const ate = Math.max((conv.ultimaRecebidaEm || 0) + DIA - 5 * 60000, conv.gratisAte || 0);
  return ate > agora && ate <= (diaNum(agora) + 1) * DIA + (3 + INI + 1) * H; // até 10h: o modelo precisa de 1 hora de folga
}
// Como sai, sem pagar: 'livre', 'modelo' ou null
const seguirVia = (conv, agora) => agora - (conv.ultimaRecebidaEm || 0) < DIA - 5 * 60000 ? 'livre' : conv.gratisAte > agora + H ? 'modelo' : null;
// O texto que sai: na conversa aberta, o novo; por modelo, o primeiro que a Meta já aprovou (o novo ou, enquanto ela analisa, um dos antigos). null: nenhum
function seguirTexto(p, via, l, status) {
  if (via === 'livre') return { ...p, texto: p.curto || p.texto, botoes: p.curtos || p.botoes };
  return [p, ...(p.antigos || [])].find(m => status[m.nome]?.st === 'APPROVED' && !(m.so === 'pan' && l.pan?.tomo)) || null;
}
// O aviso das 9h (resumo) e o das 17h (só se sobrou alguém quente esperando). lista: [{ l, conv }]. null: nada a avisar
function seguirAviso(lista, hora, agora) {
  const vez = lista.map(x => ({ ...x, v: Fases.vezDe(x.l, x.conv, agora) })).filter(x => x.v && !(x.v.ordem > 3 && Follow.acaoDe(x.l, x.conv)) && !['sim', 'nao'].includes(Follow.ligarDe(x.l, x.conv)?.quer)), n = (q, um, varios) => q ? `${q} ${q === 1 ? um : varios}` : '';
  const quente = x => Fases.calorDe(x.l, x.conv).cor === 'quente';
  if (hora < 12) {
    const acoes = lista.filter(({ l, conv }) => { const a = Follow.acaoDe(l, conv); return a && Follow.dia(Follow.acaoDia(a)) <= Follow.dia(agora); }).length;
    const ligar = lista.filter(({ l, conv }) => Follow.followDe(l, conv, agora)?.grupo === 'lig').length;
    const dias = vez.filter(x => x.v.ordem === 5).length, chamar = vez.length - dias;
    const vence = lista.filter(({ l, conv }) => l.orcEnviadoEm && agora - l.orcEnviadoEm >= 6 * DIA && agora - l.orcEnviadoEm < 7 * DIA && ['novo', 'conversando'].includes(Fases.faseDe(l, conv))).length;
    const partes = [n(ligar, 'ligação aceita', 'ligações aceitas'), n(acoes, 'ação marcada', 'ações marcadas'), n(chamar, 'para chamar', 'para chamar'), n(dias, 'dia combinado', 'dias combinados'), n(vence, 'orçamento vencendo', 'orçamentos vencendo')].filter(Boolean), q = vez.filter(quente).length;
    return partes.length ? { titulo: 'Follow-up', texto: `Hoje: ${partes.join(', ')}${q ? `. ${n(q, 'é quente', 'são quentes')}` : ''}` } : null;
  }
  const faltam = vez.filter(x => x.v.ordem <= 4 && quente(x)), nomes = faltam.slice(0, 3).map(x => String(x.l.nome || x.conv.nome || x.l.fone || '').trim().split(/\s+/).slice(0, 2).join(' '));
  return faltam.length ? { titulo: `🔥 ${n(faltam.length, 'quente ainda espera você', 'quentes ainda esperam você')}`, texto: nomes.join(', ') + (faltam.length > 3 ? ` e mais ${faltam.length - 3}` : '') } : null;
}
module.exports = { PASSOS, INI, FIM, reguaDe, seguirDecidir, seguirVia, seguirTexto, seguirAviso, ultimoDia };
