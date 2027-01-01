// Sinais de lead quente (Dr. Cádes, 28/12/2026), do melhor para o menos quente: já tem exame (disse ou enviou), solicitou exame e agendou (quis agendar e
// escolheu a data). l.temExame, l.pediuExame e l.agendou são as etiquetas; l.sinais guarda a primeira vez de cada um, em ms: { exame, enviou, pediu, agendou, quis, prazo }; prazo = quando respondeu em quanto tempo quer fazer (l.perfil.prazo: logo, ummes ou pesquisa).
// Chamar primeiro (l.primeiro): já tem exame e quer fazer o quanto antes (Dr. Cádes, 28/12/2026). Fora daqui quem tem nome sujo, não tem avalista e não pode pagar no Pix
// ou no cartão: se já estava marcado, sai sozinho. l.sinais.mao.primeiro: a clínica marcou à mão, então o sistema não tira.
// quis: tocou em Quero agendar, com ou sem data (não é etiqueta).
// l.sinais.fora: quando a clínica tirou a etiqueta à mão; ela só volta se acontecer de novo depois disso. Nada daqui é enviado à Meta.
const { temExameDe } = require('./tem-exame.js');
const Fases = require('../fases.js');
const { podePagarDe, semComoPagar } = require('./restricao.js');
const PEDIU = ['pedir', 'pandados', 'semplano', 'complano', 'panpedido', 'dadosplano', 'tomopedido']; // nossas respostas a quem aceitou o pedido do exame
const ms = x => typeof x === 'number' ? x : Date.parse(x || '') || 0;
function sinaisDe(conv, l) {
  const msgs = (conv?.msgs || []).filter(m => m.tipo !== 'reaction' && m.status !== 'failed'), quando = { exame: [], enviou: [], pediu: [], agendou: [], quis: [], prazo: [], primeiro: [] };
  msgs.forEach((m, i) => {
    if (m.de === 'paciente') {
      if (m.exame === 'exame') quando.enviou.push(m.em);
      if (['n|pedir', 'n|querpedido'].includes(m.botao)) quando.pediu.push(m.em);
      if (['n|comecar', 'n|diaok'].includes(m.botao)) quando.quis.push(m.em);
      if (['n|diaok', 'convite|sim'].includes(m.botao)) quando.agendou.push(m.em);
      // Escreveu que a data serve, em vez de tocar no botão
      const nossas = msgs.slice(0, i).filter(x => x.de === 'clinica'), depois = msgs[i + 1];
      if (m.tipo === 'text' && !m.botao && depois?.de === 'clinica' && nossas.length && (nossas[nossas.length - 1].noite === 'agendaoutro' && ['comecar', 'agendarpedido', 'tenho', 'naotenho'].includes(depois.noite) || nossas[nossas.length - 1].passo === 'convite' && /^Combinado/.test(depois.texto || ''))) quando.agendou.push(m.em);
    } else if (PEDIU.includes(m.noite)) quando.pediu.push(m.em);
  });
  if (l?.pan?.enviadoEm) quando.pediu.push(ms(l.pan.enviadoEm));
  if (l?.marcos?.agendou) quando.agendou.push(ms(l.marcos.agendou));
  if (temExameDe(conv, l)) {
    const i = msgs.findIndex((m, k) => m.de === 'paciente' && temExameDe({ msgs: msgs.slice(0, k + 1) }, { pan: l?.pan }));
    quando.exame.push(i >= 0 ? msgs[i].em : ms(l?.criadoEmMs) || Date.now());
  }
  if (l?.perfil?.prazo) quando.prazo.push(l.sinais?.prazo || Date.now());
  if (l?.temExame && l.perfil?.prazo === 'logo' && !semComoPagar(l) && Fases.novaPaga(l) !== false) quando.primeiro.push(l.sinais?.prazo || Date.now()); // tem exame e quer fazer o quanto antes: os primeiros para a clínica chamar
  return quando;
}
const CAMPO = { pediu: ['pediuExame', 'solicitou exame'], agendou: ['agendou', 'agendou'], primeiro: ['primeiro', 'chamar primeiro'] };
// Anota na ficha o que é novo. Devolve as linhas do histórico
function marcarSinais(l, conv) {
  const pode = l.nomeSujo === true ? podePagarDe(conv) : null;
  if (pode === null) delete l.podePagar; else l.podePagar = pode;
  const s = sinaisDe(conv, l), feito = [], guardado = { ...(l.sinais || {}) };
  for (const k of ['exame', 'enviou', 'pediu', 'agendou', 'quis', 'prazo', 'primeiro']) if (s[k].length && !guardado[k]) guardado[k] = Math.min(...s[k].filter(Boolean));
  for (const [k, [campo, txt]] of Object.entries(CAMPO)) {
    if (!s[k].length || l[campo] || l[campo] === false && Math.max(...s[k]) <= (guardado.fora?.[campo] || 0)) continue;
    l[campo] = true;
    feito.push('Etiqueta: ' + txt);
  }
  if (l.primeiro && guardado.primeiro && !guardado.mao?.primeiro && semComoPagar(l)) { delete l.primeiro; feito.push('Saiu a etiqueta chamar primeiro: nome sujo, sem avalista e sem Pix ou cartão'); }
  if (l.primeiro && !guardado.mao?.primeiro && l.roteiro === 'nova' && l.perfil?.entrada === 'entnao' && Fases.novaPaga(l) === false) { delete l.primeiro; feito.push('Saiu a etiqueta chamar primeiro: não tem a entrada mínima'); }
  if (Object.keys(guardado).length) l.sinais = guardado;
  return feito;
}
module.exports = { sinaisDe, marcarSinais };
