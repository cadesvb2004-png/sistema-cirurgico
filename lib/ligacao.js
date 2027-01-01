// Convite para a ligação, logo depois do preço, nas duas réguas e só para quem pode pagar (Dr. Cádes, 01/01/2027, 18h16 e 18h27): "Sim, pode ligar" escolhe o período,
// "Prefiro mensagem" passa para o doutor, e "Não, obrigado" encerra sem Perdido e sem mensagem automática: fica num grupo só dele no Follow-up.
// Só lógica, sem rede. Textos em /atendimento-madrugada.json (lig...; na régua anterior o convite está em pgpix, pgcartao, pgboletook, pgavalista e pgposso).
// conv.noite.liga = { p: 'hora' (falta o período), 'ok', 'msg' ou 'nao', em }. l.ligar = { quer: 'sim' | 'mensagem' | 'nao', periodo, dia, em }, que a aba Follow-up lê
const { emPartes } = require('./madrugada.js');
const H = 3600000;
// de, ate: horas de Brasília. Escolheu um período que já acabou, ou a que falta menos de 1 hora para acabar: fica para o dia seguinte
const PERIODOS = {
  manha: { botao: 'Manhã', de: 9, ate: 12 },
  almoco: { botao: 'Horário do almoço', de: 12, ate: 14 },
  tarde: { botao: 'Tarde ou noite', de: 14, ate: 20 }
};
const CONVITE = [['n|ligsim', 'Sim, pode ligar'], ['n|ligmsg', 'Prefiro mensagem'], ['n|lignao', 'Não, obrigado']];
const texto = (n, id) => n.mensagens.find(m => m.id === id).texto;
const botoes = (t, l) => ({ interativo: { texto: t, botoes: l.map(([id, t]) => ({ id, t })) } });
const comNome = (t, nome) => t.replace(/\{nome\}/g, nome ? ', ' + nome : '');
const falas = (n, id, nome) => emPartes(comNome(texto(n, id), nome)).map(t => ({ texto: t }));
const pedirHora = n => botoes(texto(n, 'lighora'), Object.entries(PERIODOS).map(([k, p]) => ['n|lig' + k, p.botao]));
// O que falta ele responder: o convite, o período ou nada (null)
const ligacaoPendente = (n, conv) => { const p = conv.noite?.liga?.p; return !p ? botoes(texto(n, 'ligconvite'), CONVITE) : p === 'hora' ? pedirHora(n) : null; };
const ligacaoAcabou = conv => !!conv?.noite?.liga && conv.noite.liga.p !== 'hora';
// { dia: 'AAAA-MM-DD', quando: 'amanhã, entre 9h e 12h' }. Dentro do período: 'hoje, até as 12h'
function diaDaLigacao(periodo, em) {
  const { de, ate } = PERIODOS[periodo], br = new Date(em - 3 * H), hora = br.getUTCHours() + br.getUTCMinutes() / 60, hoje = hora < ate - 1;
  return { dia: new Date(em - 3 * H + (hoje ? 0 : 24 * H)).toISOString().slice(0, 10), quando: hoje && hora >= de ? `hoje, até as ${ate}h` : `${hoje ? 'hoje' : 'amanhã'}, entre ${de}h e ${ate}h` };
}
// Tocou num botão daqui. null: não é com a gente (ou uma pessoa da clínica já escreveu depois). Muda conv.noite.liga e, na régua nova, para os lembretes (nova.quer)
function ligacaoReceber(n, conv, msg, em, nome) {
  const k = /^n\|lig(sim|msg|nao|manha|almoco|tarde)$/.exec(msg?.botao || '')?.[1], antes = conv.noite?.liga;
  if (!k || !conv.noite || (conv.msgs || []).some(m => m.de === 'clinica' && !m.auto && m.status !== 'failed' && m.em > (antes?.em || 0))) return null;
  const p = k === 'sim' ? 'hora' : k === 'msg' ? 'msg' : k === 'nao' ? 'nao' : 'ok';
  if (antes?.k === k && em - antes.em < 60000) return { id: 'lig' + k, partes: [], liga: true }; // tocou duas vezes
  conv.noite.liga = { p, k, em };
  if (conv.noite.nova) { if (p === 'ok' || p === 'msg') conv.noite.nova.quer = em; else delete conv.noite.nova.quer; }
  if (p === 'hora') return { id: 'lighora', partes: [pedirHora(n)], liga: true, ligar: { quer: 'sim', em } };
  if (p === 'msg') return { id: 'ligmsg', partes: falas(n, 'ligmsg', nome), liga: true, ligar: { quer: 'mensagem', em } };
  if (p === 'nao') return { id: 'lignao', partes: falas(n, 'lignao', nome), liga: true, ligar: { quer: 'nao', em } };
  const { dia, quando } = diaDaLigacao(k, em);
  const partes = falas(n, 'ligok', nome).map(x => ({ texto: x.texto.replace('{quando}', quando) }));
  return { id: 'ligok', partes, liga: true, ligar: { quer: 'sim', periodo: k, dia, em }, quando };
}
// "Maria, aqui está o seu orçamento prévio", na própria mensagem do preço
function comAbertura(n, partes, nome) {
  const i = (partes || []).findIndex(p => /R\$/.test(p.interativo?.texto || ''));
  if (i < 0) return partes;
  const t = texto(n, 'ligorc').replace(/^\{nome\}, (.)/, (x, c) => nome ? `${nome}, ${c}` : c.toUpperCase());
  return partes.map((p, j) => j === i ? { interativo: { ...p.interativo, texto: `${t}\n\n${p.interativo.texto}` } } : p);
}
module.exports = { PERIODOS, ligacaoPendente, ligacaoAcabou, ligacaoReceber, diaDaLigacao, comAbertura };
